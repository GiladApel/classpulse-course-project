import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { lecturerPage, makeClass, phone } from './support';

let klass: Awaited<ReturnType<typeof makeClass>>;

/** A lesson that taught one concept and had one poll; Avi missed it. */
test.beforeAll(async () => {
  klass = await makeClass('practice', ['דנה כהן', 'אבי לוי']);
  const { lecturer, students, courseId, api, pb } = klass;
  const [dana, avi] = students;
  const lessons = [await api(lecturer, 'POST', '/sessions', { courseId, title: 'אלגוריתמים חמדניים' })];
  const { id } = lessons[0];
  await api(lecturer, 'POST', `/sessions/${id}/attendance`, { studentNumber: dana.student_id, studentName: dana.name });
  const poll = await api(lecturer, 'POST', `/sessions/${id}/polls`, { question: 'מתי בחירה חמדנית נותנת פתרון אופטימלי?', options: ['תמיד', 'כשיש תכונת בחירה חמדנית', 'אף פעם', 'רק בגרפים'], correctIndex: 1, open: true });
  await api(lecturer, 'POST', `/polls/${poll.id}/close`);
  const concepts = [{ term: 'בחירה חמדנית', explanation: 'בכל צעד בוחרים את האפשרות הטובה ביותר באותו רגע, בלי לחזור אחורה.' }];
  const recording = await pb.collection('recordings').create({ session: id, kind: 'transcript', filename: 'a.vtt', mime_type: 'text/vtt', size_bytes: 1, status: 'done', created_at: new Date().toISOString(), summary: { tldr: 'אלגוריתמים חמדניים בוחרים בכל צעד את הטוב ביותר', chapters: [], questions: [], concepts } });
  await api(lecturer, 'POST', `/recordings/${recording.id}/publish`, { published: true });
  await api(lecturer, 'POST', `/sessions/${id}/end`);
  // Avi joins at the next lesson.
  const next = await api(lecturer, 'POST', '/sessions', { courseId, title: 'תכנון דינמי' });
  await api(lecturer, 'POST', `/sessions/${next.id}/attendance`, { studentNumber: avi.student_id, studentName: avi.name });
  await api(lecturer, 'POST', `/sessions/${next.id}/end`);
});
test.afterAll(async () => klass?.cleanup());

const shot = async (page: Page, name: string) => {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png` });
};
const violations = async (page: Page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`);
const primary = (page: Page) => page.locator('dialog[open] [data-variant=primary]').count();

test('14 · Daily practice: the lecturer publishes AI questions, and a student practises them on a phone', async ({ browser }) => {
  const lp = await lecturerPage(browser, klass.lecturer);
  await lp.goto(`/course/${klass.courseId}?tab=manage`);
  await lp.getByRole('button', { name: 'רשימת המושגים' }).click({ timeout: 30_000 });
  await lp.getByRole('button', { name: 'אישור הכול' }).click();
  await expect(lp.getByRole('button', { name: 'אישור הכול' })).toHaveCount(0);
  await lp.getByRole('button', { name: 'עוד: בחירה חמדנית' }).click();
  await lp.getByRole('menuitem', { name: 'שאלות לתרגול היומי' }).click();
  const dialog = lp.getByRole('dialog', { name: /שאלות לתרגול/ });
  await dialog.getByRole('button', { name: 'הצעות מה-AI' }).click();
  await expect(dialog.getByRole('checkbox')).toHaveCount(4, { timeout: 30_000 });
  await dialog.getByRole('checkbox').nth(0).check();
  await dialog.getByRole('checkbox').nth(1).check();
  expect(await violations(lp), 'drafts').toEqual([]);
  expect(await primary(lp)).toBe(1);
  await shot(lp, 'quiz-drafts');
  await dialog.getByRole('button', { name: 'פרסום 2 שאלות' }).click();
  await expect(dialog.getByRole('button', { name: /מחיקת השאלה/ })).toHaveCount(2, { timeout: 30_000 });
  await expect(dialog.getByRole('checkbox')).toHaveCount(0);
  await shot(lp, 'quiz-published');

  // Avi missed the lesson with the poll: the poll waits for him together with the two new questions.
  const ap = await phone(browser, klass.students[1], 0);
  await ap.goto(`/course/${klass.courseId}`);
  await expect(ap.getByText('שאלות קצרות')).toHaveText('3 שאלות קצרות', { timeout: 30_000 });
  expect(await ap.locator('main [data-variant=primary]').count()).toBe(1);
  expect(await violations(ap), 'course page').toEqual([]);
  await shot(ap, 'practice-card');
  await ap.getByRole('button', { name: 'התחלה' }).click();
  const practice = ap.getByRole('dialog', { name: 'התרגול של היום' });
  for (let n = 1; n <= 3; n++) {
    await expect(practice.getByText(`שאלה ${n} מתוך 3`)).toBeVisible();
    if (n === 1) await shot(ap, 'practice-question');
    // The options sit in the order the drafter shuffled, so this is right for some questions and wrong for others.
    await practice.getByRole('listitem').getByRole('button').nth(0).click();
    await expect(practice.getByLabel('התשובה הנכונה')).toBeVisible({ timeout: 15_000 });
    if (n === 1) {
      expect(await violations(ap), 'a marked question').toEqual([]);
      await shot(ap, 'practice-marked');
    }
    await practice.getByRole('button', { name: n === 3 ? 'סיום' : 'השאלה הבאה' }).click();
  }
  await expect(practice.getByText('סיימת להיום.')).toBeVisible();
  expect(await violations(ap), 'finished').toEqual([]);
  await shot(ap, 'practice-finished');
  await practice.getByRole('button', { name: 'סגירה' }).last().click();
  await ap.reload();
  await expect(ap.getByText(/^סיימת להיום/)).toBeVisible({ timeout: 30_000 });
  await expect(ap.getByRole('button', { name: 'התחלה' })).toHaveCount(0);
  // Three answers about the concept: the student's own map now says something.
  await expect(ap.getByRole('heading', { name: 'מה כבר יושב לי' })).toBeVisible({ timeout: 30_000 });
  await shot(ap, 'practice-done');
});
