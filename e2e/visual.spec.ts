import { expect, type Locator, type Page, test } from '@playwright/test';
import { apiAs, checkIn, lecturerPage, makeClass, openTab, phone, publishHomework, qrToken } from './support';

// NFR-16: the screens stay as approved. Each one is compared with its picture in e2e/baselines/, made by CI's Chromium,
// so a changed screen is a changed picture in the pull request. Text is drawn differently on every system, so elsewhere
// it runs only on request: VISUAL=1 compares with pictures of this computer, in .local/baselines/.
test.skip(({ browserName }) => (process.env.CI ? browserName !== 'chromium' : !process.env.VISUAL), 'compared on one browser only');

let klass: Awaited<ReturnType<typeof makeClass>>;
test.beforeAll(async () => {
  klass = await makeClass('visual', ['דנה כהן', 'אבי לוי', 'נועה מזרחי']);
});
test.afterAll(async () => klass?.cleanup());

/** What differs from run to run keeps its place and its length, so only the design is compared. */
async function freeze(page: Page) {
  await page.evaluate(() => {
    const same: [RegExp, string][] = [
      [/\b\d{1,2}:\d{2}(:\d{2})?\b/g, '10:15'],
      [/\b\d{1,2}[./]\d{1,2}([./]\d{2,4})?\b/g, '3.3.2027'],
      [/\d{1,2} ב[א-ת]+ \d{4}/g, '3 במרץ 2027'],
      [/\b6\d{8}\b/g, '600000000'],
      [/\S+@classpulse\.test/g, 'student@classpulse.test'],
      [/(יום )(ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)/g, '$1רביעי'],
    ];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = same.reduce((t, [from, to]) => t.replace(from, to), n.textContent ?? '');
      if (text !== n.textContent) n.textContent = text;
    }
  });
}

async function expectSame(page: Page, name: string, ready: Locator, mask: Locator[] = []) {
  await expect(ready).toBeVisible({ timeout: 15_000 });
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await freeze(page);
  await expect.soft(page).toHaveScreenshot(`${name}.png`, { mask, maxDiffPixelRatio: 0.002 });
}

test('the main screens look as approved, on a phone and on a computer', async ({ browser }) => {
  const [dana, avi, noa] = klass.students;
  const lp = await lecturerPage(browser, klass.lecturer);
  const { id: sessionId } = (await apiAs(lp, 'POST', '/sessions', { courseId: klass.courseId, title: 'הרצאה 3 · תבניות עיצוב' })).body;
  const phones: Page[] = [];
  for (const who of [dana, avi, noa]) {
    const p = await phone(browser, who, 0);
    await checkIn(p, await qrToken(lp, sessionId));
    phones.push(p);
  }
  const [sp, ap] = phones;
  await apiAs(sp, 'POST', `/sessions/${sessionId}/posts`, { text: 'אפשר עוד דוגמה ל-Observer?', anonymous: true });
  const post = (await apiAs(ap, 'POST', `/sessions/${sessionId}/posts`, { text: 'מה ההבדל בין Strategy ל-State?', anonymous: false })).body;
  await apiAs(sp, 'POST', `/posts/${post.id}/votes`);
  const homeworkId = await publishHomework(lp, klass.courseId, 'תרגיל 2 · Strategy', sessionId);
  const lm = await phone(browser, klass.lecturer, 0);
  const guest = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();

  await test.step('signed out', async () => {
    await guest.goto('/login');
    await expectSame(guest, 'login', guest.getByText('כניסת מרצה עם סיסמה'));
    await guest.context().close();
  });

  await test.step('student', async () => {
    await sp.goto('/');
    await expectSame(sp, 'student-home-phone', sp.getByText('הרצאה 3 · תבניות עיצוב').first());
    await sp.goto(`/lesson/${sessionId}`);
    await expectSame(sp, 'student-lesson-phone', sp.getByText('מה ההבדל בין Strategy ל-State?'));
    await sp.goto(`/a/${homeworkId}`);
    await expectSame(sp, 'student-homework-phone', sp.getByRole('heading', { name: 'תרגיל 2 · Strategy' }));
    await sp.goto(`/course/${klass.courseId}`);
    await expectSame(sp, 'student-course-phone', sp.getByText('הרצאה 3 · תבניות עיצוב').first());
    await sp.getByRole('button', { name: 'שאלו את החומר' }).click();
    await expectSame(sp, 'student-copilot-phone', sp.getByRole('dialog').getByLabel('השאלה שלך'));
  });

  for (const [page, size] of [[lp, 'computer'], [lm, 'phone']] as const) {
    await test.step(`lecturer on a ${size}`, async () => {
      await page.goto('/dash');
      await expectSame(page, `lecturer-home-${size}`, page.getByRole('button', { name: 'קורס חדש' }));
      await page.goto(`/lesson/${sessionId}`);
      await expect(page.getByText(noa.name).first()).toBeVisible({ timeout: 15_000 });
      await expectSame(page, `lecturer-attendance-${size}`, page.getByText(dana.name).first());
      await openTab(page, 'שאלות');
      await expectSame(page, `lecturer-questions-${size}`, page.getByText('אפשר עוד דוגמה ל-Observer?'));
      await page.goto(`/course/${klass.courseId}`);
      await expectSame(page, `lecturer-course-${size}`, page.getByText('הרצאה 3 · תבניות עיצוב').first());
      await page.goto(`/dash/assignment/${homeworkId}`);
      await expectSame(page, `lecturer-homework-${size}`, page.getByRole('heading', { name: 'תרגיל 2 · Strategy' }));
    });
  }

  await test.step('projector', async () => {
    await lp.goto(`/projector/${sessionId}`);
    const qr = lp.getByLabel('קוד QR לסימון נוכחות');
    await expectSame(lp, 'projector', qr, [qr]);
  });
});
