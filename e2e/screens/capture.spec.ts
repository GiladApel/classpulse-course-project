import { expect, type Page, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { apiAs, checkIn, lecturerPage, makeClass, openTab, phone, publishHomework, qrToken } from '../support';

// Screenshots of the main screens, before and after a UI change (docs/assets/screens/<SCREENS_SET>/).
// The class is set up through the API, not the UI, so the same script runs against any version of the screens.
// axe.json counts the accessibility violations (WCAG 2.x A/AA) found on each screen; ui.json counts what each screen
// shows at once: visible controls and primary actions in <main>, tabs, and whether the tab row overflows (scrolls sideways).
const dir = join(process.env.SCREENS_DIR!, process.env.SCREENS_SET ?? 'current');
mkdirSync(dir, { recursive: true });
const axe: Record<string, Record<string, number>> = {};
const ui: Record<string, { controls: number; primary: number; tabs: number; tabsOverflow: boolean }> = {};
const shot = async (page: Page, name: string) => {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(dir, `${name}.png`) });
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  axe[name] = Object.fromEntries(violations.map((v) => [`${v.impact}: ${v.id}`, v.nodes.length]));
  ui[name] = await page.evaluate(() => {
    // The page behind an open dialog is inert, so the dialog is the screen.
    const root = document.querySelector('dialog[open]') ?? document.querySelector('main') ?? document.body;
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    };
    const controls = [...root.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary')].filter(visible);
    const list = root.querySelector('[role=tablist]');
    return {
      controls: controls.length,
      primary: [...root.querySelectorAll('[data-variant=primary]:not(:disabled):not([role=radio])')].filter(visible).length,
      tabs: list ? list.querySelectorAll('[role=tab]').length : 0,
      tabsOverflow: list ? list.scrollWidth > list.clientWidth + 1 : false,
    };
  });
};

let klass: Awaited<ReturnType<typeof makeClass>>;
test.beforeAll(async () => {
  klass = await makeClass('screens', ['דנה כהן', 'אבי לוי', 'נועה מזרחי']);
});
test.afterAll(async () => {
  writeFileSync(join(dir, 'axe.json'), JSON.stringify(axe, null, 2));
  writeFileSync(join(dir, 'ui.json'), JSON.stringify(ui, null, 2));
  await klass?.cleanup();
});

test('capture the main screens', async ({ browser }) => {
  test.setTimeout(8 * 60_000);
  const lp = await lecturerPage(browser, klass.lecturer);
  await lp.goto('/dash');
  await shot(lp, '01-lecturer-home');

  const started = await apiAs(lp, 'POST', '/sessions', {
    courseId: klass.courseId,
    title: 'הרצאה 3 · תבניות עיצוב',
  });
  const sessionId: string = started.body.id;

  const phones = [];
  for (const [i, s] of klass.students.entries()) {
    const p = await phone(browser, s, i);
    await checkIn(p, await qrToken(lp, sessionId));
    phones.push(p);
  }
  const [dana, avi] = phones;

  await dana.goto('/');
  await shot(dana, '02-student-home');

  await apiAs(dana, 'POST', `/sessions/${sessionId}/posts`, { text: 'אפשר עוד דוגמה ל-Observer?', anonymous: true });
  const post = await apiAs(avi, 'POST', `/sessions/${sessionId}/posts`, { text: 'מה ההבדל בין Strategy ל-State?', anonymous: false });
  await apiAs(dana, 'POST', `/posts/${post.body.id}/votes`);
  await apiAs(avi, 'POST', `/sessions/${sessionId}/lost`);

  await dana.goto(`/lesson/${sessionId}`);
  await shot(dana, '03-student-live');
  // Before M17 the student's attendance had its own tab; after it, the status sits on the "שיעור" tab.
  const attendanceTab = dana.getByRole('tab', { name: 'נוכחות' });
  if (await attendanceTab.count()) await attendanceTab.click();
  else await openTab(dana, 'שיעור');
  await shot(dana, '04-student-checked-in');

  await lp.goto(`/lesson/${sessionId}`);
  await expect(lp.getByText('אבי לוי').first()).toBeVisible({ timeout: 15_000 });
  await shot(lp, '05-lecturer-attendance');
  await openTab(lp, 'שאלות וסקרים');
  await shot(lp, '06-lecturer-questions');

  await lp.goto(`/projector/${sessionId}`);
  await shot(lp, '07-projector-qr');

  const poll = await apiAs(lp, 'POST', `/sessions/${sessionId}/polls`, {
    question: 'איזו תבנית מפרידה בין יצירת אובייקט לשימוש בו?',
    options: ['Factory', 'Observer', 'Adapter', 'Singleton'],
    correctIndex: 0,
    open: true,
    durationSec: 120,
  });
  await apiAs(dana, 'POST', `/polls/${poll.body.id}/votes`, { optionIndex: 0 });
  await apiAs(phones[2], 'POST', `/polls/${poll.body.id}/votes`, { optionIndex: 0 });
  await avi.goto(`/lesson/${sessionId}`);
  await shot(avi, '08-student-poll');
  await shot(lp, '09-projector-poll');

  await lp.goto(`/course/${klass.courseId}`);
  await shot(lp, '10-course-hub');

  // The lecturer on a phone: starting and running a lesson from the room.
  const lm = await phone(browser, klass.lecturer, 0);
  await lm.goto('/dash');
  await shot(lm, '11-lecturer-home-phone');
  await lm.goto(`/lesson/${sessionId}`);
  await expect(lm.getByText('אבי לוי').first()).toBeVisible({ timeout: 15_000 });
  await shot(lm, '12-lecturer-attendance-phone');
  await openTab(lm, 'שאלות');
  await shot(lm, '13-lecturer-questions-phone');
  await lm.goto(`/course/${klass.courseId}`);
  await shot(lm, '14-course-hub-phone');

  // Homework: the lesson's list and one assignment's page, on the phone and the laptop.
  const homeworkId = await publishHomework(lp, klass.courseId, 'תרגיל 2 · Strategy', sessionId);
  await lm.goto(`/lesson/${sessionId}?tab=homework`);
  await expect(lm.getByRole('link', { name: /תרגיל 2/ })).toBeVisible({ timeout: 15_000 });
  await shot(lm, '15-lecturer-homework-tab-phone');
  await lm.goto(`/dash/assignment/${homeworkId}`);
  await expect(lm.getByRole('heading', { name: 'תרגיל 2 · Strategy' })).toBeVisible({ timeout: 15_000 });
  await shot(lm, '16-lecturer-homework-phone');
  await lp.goto(`/dash/assignment/${homeworkId}`);
  await expect(lp.getByRole('heading', { name: 'תרגיל 2 · Strategy' })).toBeVisible({ timeout: 15_000 });
  await shot(lp, '17-lecturer-homework');

  // The rest of the screens, for the full UX review.
  await dana.goto(`/a/${homeworkId}`);
  await expect(dana.getByRole('heading', { name: 'תרגיל 2 · Strategy' })).toBeVisible({ timeout: 15_000 });
  await shot(dana, '18-student-homework-phone');
  await dana.goto(`/course/${klass.courseId}`);
  await shot(dana, '19-student-course-phone');
  await lp.goto(`/lesson/${sessionId}?tab=materials`);
  await shot(lp, '20-lecturer-materials');
  const addMaterial = lp.getByRole('button', { name: 'הוספת חומר' });
  if (await addMaterial.count()) {
    await addMaterial.click();
    await shot(lp, '20b-dialog-add-material');
    await lp.goto(`/lesson/${sessionId}?tab=forum`);
    await lp.getByRole('button', { name: 'סקר חדש' }).click();
    await shot(lp, '20c-dialog-new-poll');
  }
  await lp.goto(`/course/${klass.courseId}`);
  await openTab(lp, 'פורום הקורס');
  await shot(lp, '21-course-forum');
  await openTab(lp, 'ניהול');
  await shot(lp, '22-course-manage');
  const addStudents = lp.getByRole('button', { name: 'הוספת סטודנטים' });
  if (await addStudents.count()) {
    await addStudents.click();
    await shot(lp, '22b-dialog-add-students');
  }
  await apiAs(lp, 'POST', `/sessions/${sessionId}/end`);
  await lp.goto(`/lesson/${sessionId}`);
  await shot(lp, '23-lecturer-lesson-ended');
  await dana.goto(`/lesson/${sessionId}`);
  await shot(dana, '24-student-lesson-ended-phone');
  await dana.goto(`/course/${klass.courseId}`);
  const askMaterial = dana.getByRole('button', { name: 'שאלו את החומר' });
  if (await askMaterial.count()) {
    await askMaterial.click();
    await shot(dana, '24b-student-copilot-phone');
  }
  const guest = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await guest.goto('/login?demo=1');
  await shot(guest, '25-login');
});
