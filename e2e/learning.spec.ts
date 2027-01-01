import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { lecturerPage, makeClass, phone } from './support';

let klass: Awaited<ReturnType<typeof makeClass>>;
const CONCEPTS = [
  { term: 'בחירה חמדנית', explanation: 'בכל צעד בוחרים את האפשרות הטובה ביותר באותו רגע, בלי לחזור אחורה.' },
  { term: 'תכנון דינמי', explanation: 'פותרים כל תת-בעיה פעם אחת ושומרים את התוצאה.' },
  { term: 'הוכחת נכונות', explanation: 'מראים שהאלגוריתם תמיד מחזיר פתרון אופטימלי.' },
];

/** Four weekly lessons, the first with polls on two concepts. Avi answers wrong and then stops coming. */
test.beforeAll(async () => {
  klass = await makeClass('learning', ['דנה כהן', 'אבי לוי', 'נועה ברק']);
  const { lecturer, students, courseId, api, pb } = klass;
  const [dana, avi, noa] = students;
  for (let week = 0; week < 4; week++) {
    const { id } = await api(lecturer, 'POST', '/sessions', { courseId, title: `הרצאה ${week + 1}` });
    for (const s of week === 0 ? students : [dana, noa]) await api(lecturer, 'POST', `/sessions/${id}/attendance`, { studentNumber: s.student_id, studentName: s.name });
    if (week === 0) {
      for (const question of ['מתי בחירה חמדנית עובדת?', 'איזו בחירה חמדנית נכונה כאן?', 'מה שומרים בתכנון דינמי?', 'מתי עדיף תכנון דינמי?']) {
        const poll = await api(lecturer, 'POST', `/sessions/${id}/polls`, { question, options: ['א', 'ב', 'ג', 'ד'], correctIndex: 0, open: true });
        await Promise.all([api(dana, 'POST', `/polls/${poll.id}/votes`, { optionIndex: 0 }), api(noa, 'POST', `/polls/${poll.id}/votes`, { optionIndex: question.includes('חמדנית') ? 1 : 0 }), api(avi, 'POST', `/polls/${poll.id}/votes`, { optionIndex: 2 })]);
        await api(lecturer, 'POST', `/polls/${poll.id}/close`);
      }
      const recording = await pb.collection('recordings').create({ session: id, kind: 'transcript', filename: 'a.vtt', mime_type: 'text/vtt', size_bytes: 1, status: 'done', created_at: new Date().toISOString(), summary: { tldr: 'אלגוריתמים חמדניים', chapters: [], questions: [], concepts: CONCEPTS } });
      await api(lecturer, 'POST', `/recordings/${recording.id}/publish`, { published: true });
    }
    await api(lecturer, 'POST', `/sessions/${id}/end`);
    await pb.collection('sessions').update(id, { started_at: new Date(Date.now() - (5 - week) * 7 * 24 * 3600_000).toISOString() });
  }
});
test.afterAll(async () => klass?.cleanup());

/** For the screenshots given to the developer: E2E_SHOTS names a folder. */
const shot = async (page: Page, name: string) => {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png` });
};
const violations = async (page: Page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`);
const primary = (page: Page) => page.locator('dialog[open] [data-variant=primary]').count();

test('13 · Early warning: the lecturer approves the concepts, sees who needs attention and why; a student sees only their own map', async ({ browser }) => {
  const [dana, avi] = klass.students;
  const lp = await lecturerPage(browser, klass.lecturer);

  // The concepts of the published summary wait for the lecturer.
  await lp.goto(`/course/${klass.courseId}`);
  await lp.getByRole('link', { name: '3 מושגים חדשים מחכים לאישור' }).click({ timeout: 30_000 });
  await lp.getByRole('button', { name: 'רשימת המושגים' }).click();
  const dialog = lp.getByRole('dialog');
  await expect(dialog.getByText('הוכחת נכונות', { exact: true })).toBeVisible();
  expect(await violations(lp), 'concept list').toEqual([]);
  expect(await primary(lp)).toBe(1);
  await shot(lp, 'concepts-proposed');
  await dialog.getByRole('button', { name: 'אישור הכול' }).click();
  await expect(dialog.getByRole('button', { name: 'אישור הכול' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'עוד: הוכחת נכונות' }).click();
  await lp.getByRole('menuitem', { name: 'הסרה' }).click();
  await lp.getByRole('dialog', { name: /להסיר את/ }).getByRole('button', { name: 'הסרה' }).click();
  await expect(dialog.getByText('הוכחת נכונות', { exact: true })).toHaveCount(0);
  await lp.getByRole('dialog', { name: 'מושגי הקורס' }).getByRole('button', { name: 'סגירה' }).click();
  await shot(lp, 'manage');

  // The questions were matched to the concepts, and the lecturer can correct it.
  await expect(async () => {
    await lp.keyboard.press('Escape');
    await lp.getByRole('button', { name: 'שיוך שאלות' }).click();
    await expect(lp.getByRole('dialog').getByText('בחירה חמדנית', { exact: true }).first()).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 60_000 });
  await lp.getByRole('button', { name: /שינוי המושגים: מתי עדיף/ }).click();
  expect(await violations(lp), 'questions and concepts').toEqual([]);
  await shot(lp, 'questions');
  await lp.getByRole('dialog').getByRole('button', { name: 'שמירה' }).click();
  await expect(lp.getByRole('dialog').getByRole('button', { name: 'שמירה' })).toHaveCount(0);

  // One line on the home page leads to the names and the reasons.
  await lp.goto('/dash');
  const line = lp.getByRole('link', { name: 'סטודנט אחד צריך תשומת לב' });
  await expect(line).toBeVisible({ timeout: 30_000 });
  expect(await violations(lp), 'lecturer home').toEqual([]);
  await shot(lp, 'home');
  await line.click();
  const details = lp.getByRole('dialog', { name: 'איך הכיתה' });
  await expect(details.getByText(avi.name)).toBeVisible({ timeout: 15_000 });
  await expect(details.getByText('החסיר/ה 3 מ-4 השיעורים האחרונים')).toBeVisible();
  await expect(details.getByText(/שליטה נמוכה ב/).first()).toBeVisible();
  await expect(details.getByText(dana.name)).toHaveCount(0);
  expect(await violations(lp), 'insights dialog').toEqual([]);
  expect(await primary(lp)).toBe(0);
  await shot(lp, 'insights');
  await lp.keyboard.press('Escape');
  await expect(details).toHaveCount(0);
  await shot(lp, 'course');

  // The student sees their own map in words, and nothing says they were flagged.
  const ap = await phone(browser, avi, 0);
  await ap.goto(`/course/${klass.courseId}`);
  const card = ap.getByRole('heading', { name: 'מה כבר יושב לי' });
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(ap.getByText('כדאי לחזור').first()).toBeVisible();
  await expect(ap.getByText(/תשומת לב|החסיר/)).toHaveCount(0);
  expect(await violations(ap), 'student course page').toEqual([]);
  await card.scrollIntoViewIfNeeded();
  await shot(ap, 'student-phone');

  const lphone = await phone(browser, klass.lecturer, 1);
  await lphone.goto(`/course/${klass.courseId}?attention=1`);
  await expect(lphone.getByText(avi.name)).toBeVisible({ timeout: 30_000 });
  await shot(lphone, 'insights-phone');
});
