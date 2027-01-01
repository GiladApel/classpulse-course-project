import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { apiAs, checkIn, lecturerPage, makeClass, openTab, phone, publishHomework, qrToken } from './support';

// NFR-09: the main screens have no serious or critical WCAG 2.2 A/AA violation (axe-core), for students and the lecturer.
let klass: Awaited<ReturnType<typeof makeClass>>;
test.beforeAll(async () => {
  klass = await makeClass('a11y', ['דנה כהן', 'אבי לוי']);
});
test.afterAll(async () => klass?.cleanup());

async function expectAccessible(page: Page, screen: string) {
  await page.waitForLoadState('networkidle');
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  const blocking = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target}`);
  expect(blocking, `${screen}: serious or critical accessibility violations`).toEqual([]);
}

test('accessibility: login, home, live lesson, attendance, questions, projector and course screens', async ({ browser }) => {
  const lp = await lecturerPage(browser, klass.lecturer);
  await lp.goto('/dash');
  await expectAccessible(lp, 'lecturer home');

  const started = await apiAs(lp, 'POST', '/sessions', {
    courseId: klass.courseId,
    title: 'הרצאה נגישה',
  });
  const sessionId: string = started.body.id;

  const sp = await phone(browser, klass.students[0], 0);
  await checkIn(sp, await qrToken(lp, sessionId));
  await apiAs(sp, 'POST', `/sessions/${sessionId}/posts`, { text: 'שאלה לבדיקת נגישות', anonymous: true });
  await expectAccessible(sp, 'student live lesson');
  await sp.goto('/');
  await expectAccessible(sp, 'student home');

  await lp.goto(`/lesson/${sessionId}`);
  await expect(lp.getByRole('cell', { name: klass.students[0].name, exact: true })).toBeVisible({ timeout: 15_000 });
  await expectAccessible(lp, 'lecturer attendance');
  await openTab(lp, 'שאלות וסקרים');
  await expectAccessible(lp, 'lecturer questions and polls');

  await lp.goto(`/course/${klass.courseId}`);
  await expectAccessible(lp, 'course page');
  await lp.goto(`/projector/${sessionId}`);
  await expectAccessible(lp, 'projector');

  const anon = await (await browser.newContext()).newPage();
  await anon.goto('/login');
  await expectAccessible(anon, 'login');
  await anon.context().close();
});

// TC-080: on a 390 px phone every tab row fits without scrolling sideways and every control is at least 44 px tall.
async function expectPhoneLayout(page: Page, screen: string) {
  await page.waitForLoadState('networkidle');
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    };
    for (const list of document.querySelectorAll('[role=tablist]')) {
      if (list.scrollWidth > list.clientWidth + 1) out.push(`tabs "${list.getAttribute('aria-label')}" overflow`);
    }
    const controls = document.querySelectorAll('main button, main select, main textarea, main input:not([type=hidden])');
    for (const el of [...controls].filter(shown)) {
      // A checkbox's target is its label, and so is a visually hidden file input's (the picker is the label).
      const r = el.getBoundingClientRect();
      const viaLabel = el.matches('input[type=checkbox], input[type=radio]') || (el.matches('input') && r.height <= 1);
      const target = viaLabel ? (el.closest('label') ?? el) : el;
      const h = target.getBoundingClientRect().height;
      if (h < 43.5) out.push(`${(el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim().slice(0, 40)}: ${Math.round(h)} px`);
    }
    return out;
  });
  expect(problems, `${screen}: phone layout`).toEqual([]);
}

test('phone layout: tab rows fit a 390 px screen and controls are at least 44 px tall', async ({ browser }) => {
  const lecturerPc = await lecturerPage(browser, klass.lecturer);
  const started = await apiAs(lecturerPc, 'POST', '/sessions', {
    courseId: klass.courseId,
    title: 'הרצאה בטלפון',
  });
  const sessionId: string = started.body.id;

  const sp = await phone(browser, klass.students[1], 0);
  await checkIn(sp, await qrToken(lecturerPc, sessionId));
  await apiAs(sp, 'POST', `/sessions/${sessionId}/posts`, { text: 'שאלה מהטלפון', anonymous: true });
  await expectPhoneLayout(sp, 'student lesson');
  await sp.goto('/');
  await expectPhoneLayout(sp, 'student home');

  const lm = await phone(browser, klass.lecturer, 0);
  await lm.goto('/dash');
  await expectPhoneLayout(lm, 'lecturer home');
  // A menu opens next to its button, not at the edge of the screen.
  const more = lm.getByRole('button', { name: /^עוד עבור/ }).first();
  await more.click();
  const menu = lm.getByRole('menu').first();
  await expect(menu).toBeVisible();
  const [b, m] = [(await more.boundingBox())!, (await menu.boundingBox())!];
  expect(m.x <= b.x + b.width && m.x + m.width >= b.x && Math.abs(m.y - (b.y + b.height)) <= 8, 'menu opens under its button').toBe(true);
  await lm.keyboard.press('Escape');
  await lm.goto(`/lesson/${sessionId}`);
  await expect(lm.getByRole('cell', { name: klass.students[1].name, exact: true })).toBeVisible({ timeout: 15_000 });
  await expectPhoneLayout(lm, 'lecturer attendance');
  await openTab(lm, 'שאלות וסקרים');
  await expectPhoneLayout(lm, 'lecturer questions and polls');
  await lm.goto(`/course/${klass.courseId}`);
  await expectPhoneLayout(lm, 'lecturer course page');
  // Many Android phones are 360 px wide.
  await lm.setViewportSize({ width: 360, height: 780 });
  await lm.goto(`/lesson/${sessionId}`);
  await expect(lm.getByRole('tab').first()).toBeVisible({ timeout: 15_000 });
  await expectPhoneLayout(lm, 'lecturer lesson at 360 px');
  await sp.setViewportSize({ width: 360, height: 780 });
  await sp.goto(`/lesson/${sessionId}`);
  await expect(sp.getByRole('tab').first()).toBeVisible({ timeout: 15_000 });
  await expectPhoneLayout(sp, 'student lesson at 360 px');
  await lm.goto(`/course/${klass.courseId}?tab=manage`);
  await expect(lm.getByRole('button', { name: 'מחיקת הקורס' })).toBeVisible({ timeout: 15_000 });
  await expectPhoneLayout(lm, 'lecturer course management');

  // The projector on a small laptop (1366 × 768 at 125 % leaves about 1280 × 650): the whole screen fits, QR included.
  const laptop = await (await browser.newContext({ viewport: { width: 1280, height: 650 }, storageState: await lecturerPc.context().storageState() })).newPage();
  await laptop.goto(`/projector/${sessionId}`);
  await expect(laptop.getByLabel('קוד QR לסימון נוכחות')).toBeVisible({ timeout: 15_000 });
  await laptop.waitForTimeout(500);
  const fits = await laptop.evaluate(() => {
    const qr = document.querySelector('canvas')!.getBoundingClientRect();
    const doc = document.documentElement;
    return { qrInside: qr.bottom <= innerHeight && qr.left >= 0 && qr.right <= innerWidth, noScroll: doc.scrollHeight <= innerHeight && doc.scrollWidth <= innerWidth };
  });
  expect(fits, 'projector on a 1280 × 650 laptop').toEqual({ qrInside: true, noScroll: true });
  await laptop.context().close();

  const homeworkId = await publishHomework(lm, klass.courseId, 'תרגיל בטלפון', sessionId);
  await lm.goto(`/lesson/${sessionId}?tab=homework`);
  await expect(lm.getByRole('link', { name: /תרגיל בטלפון/ })).toBeVisible({ timeout: 15_000 });
  await expectPhoneLayout(lm, 'lecturer lesson homework');
  // The student link (/a/) opens the lecturer's own page for the homework.
  await lm.goto(`/a/${homeworkId}`);
  await lm.waitForURL(`**/dash/assignment/${homeworkId}`);
  await expect(lm.getByRole('heading', { name: 'תרגיל בטלפון' })).toBeVisible({ timeout: 15_000 });
  await expectPhoneLayout(lm, 'lecturer homework page');
});

// NFR-16, ADR-020: one primary action per screen (the black button; a dialog counts on its own) and at most four tabs.
async function expectCalm(page: Page, screen: string) {
  await page.waitForLoadState('networkidle');
  const seen = await page.evaluate(() => {
    const open = document.querySelector('dialog[open]');
    const root = open ?? document.querySelector('main') ?? document.body;
    const shown = (el: Element) => el.getClientRects().length > 0 && (open !== null || !el.closest('dialog'));
    return {
      primary: [...root.querySelectorAll('[data-variant=primary]:not(:disabled):not([role=radio])')].filter(shown).map((el) => el.textContent?.trim()),
      tabs: root.querySelectorAll('[role=tab]').length,
    };
  });
  expect(seen.primary.length, `${screen}: primary actions ${JSON.stringify(seen.primary)}`).toBeLessThanOrEqual(1);
  expect(seen.tabs, `${screen}: tabs`).toBeLessThanOrEqual(4);
}

test('calm interface: every screen has at most one primary action and four tabs', async ({ browser }) => {
  const lp = await lecturerPage(browser, klass.lecturer);
  const { id: sessionId } = (await apiAs(lp, 'POST', '/sessions', { courseId: klass.courseId, title: 'הרצאה רגועה' })).body;
  const sp = await phone(browser, klass.students[0], 0);
  await checkIn(sp, await qrToken(lp, sessionId));
  await expectCalm(sp, 'student live lesson');
  await sp.getByLabel('השאלה שלך').click();
  await expect(sp.getByRole('button', { name: 'שליחה', exact: true })).toBeVisible();
  await expectCalm(sp, 'student writing a question');

  await lp.goto('/dash');
  await expect(lp.getByRole('button', { name: 'קורס חדש' })).toBeVisible({ timeout: 15_000 });
  await expectCalm(lp, 'lecturer home');
  for (const tab of ['attendance', 'forum', 'materials', 'homework']) {
    await lp.goto(`/lesson/${sessionId}?tab=${tab}`);
    await expect(lp.getByRole('button', { name: 'מסך הקרנה' })).toBeVisible({ timeout: 15_000 });
    await expectCalm(lp, `lecturer lesson, ${tab}`);
  }
  // The forms live in dialogs, which keep the same rule and stay accessible.
  for (const [tab, button] of [['forum', 'סקר חדש'], ['materials', 'הוספת שאלה'], ['materials', 'הוספת חומר']]) {
    await lp.goto(`/lesson/${sessionId}?tab=${tab}`);
    await lp.getByRole('button', { name: button }).click();
    await expect(lp.getByRole('dialog')).toBeVisible();
    await expectCalm(lp, `dialog ${button}`);
    await expectAccessible(lp, `dialog ${button}`);
  }
  for (const tab of ['lessons', 'forum', 'homework', 'manage']) {
    await lp.goto(`/course/${klass.courseId}?tab=${tab}`);
    await expect(lp.getByRole('tab').first()).toBeVisible({ timeout: 15_000 });
    await expectCalm(lp, `course, ${tab}`);
  }
  for (const button of ['הוספת סטודנטים', 'עריכת פרטים']) {
    await lp.getByRole('button', { name: button }).click();
    await expect(lp.getByRole('dialog')).toBeVisible();
    await expectCalm(lp, `dialog ${button}`);
    await expectAccessible(lp, `dialog ${button}`);
    await lp.keyboard.press('Escape');
  }

  await apiAs(lp, 'POST', `/sessions/${sessionId}/end`);
  await sp.goto(`/lesson/${sessionId}?tab=lesson`);
  await expect(sp.getByRole('link', { name: 'לפורום הקורס' })).toBeVisible({ timeout: 15_000 });
  await expectCalm(sp, 'student after the lesson');

  // The Course Copilot is one quiet button on the page, and its panel keeps the same rule (ADR-020).
  for (const [page, who] of [[sp, 'student'], [lp, 'lecturer']] as const) {
    await page.goto(`/course/${klass.courseId}`);
    await page.getByRole('button', { name: 'שאלו את החומר' }).click();
    await expect(page.getByRole('dialog').getByLabel('השאלה שלך')).toBeVisible();
    await expectCalm(page, `Copilot panel, ${who}`);
    await expectAccessible(page, `Copilot panel, ${who}`);
  }
});
