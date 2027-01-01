import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { apiAs, checkIn, lecturerPage, makeClass, phone, qrToken } from './support';

let klass: Awaited<ReturnType<typeof makeClass>>;
test.beforeAll(async () => {
  klass = await makeClass('copilot', ['דנה כהן', 'אבי לוי']);
});
test.afterAll(async () => klass?.cleanup());

const ask = async (page: Page, question: string) => {
  await page.getByRole('dialog').getByLabel('השאלה שלך').fill(question);
  await page.getByRole('dialog').getByRole('button', { name: 'שליחה' }).click();
};
/** For the screenshots given to the developer: E2E_SHOTS names a folder. */
const shot = async (page: Page, name: string) => {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png` });
};
const violations = async (page: Page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`);

test('11 · Course Copilot: a student asks about the material, follows the source, and is told when it is not covered; the lecturer sees the topics', async ({ browser }) => {
  const lp = await lecturerPage(browser, klass.lecturer);
  const { id: sessionId } = (await apiAs(lp, 'POST', '/sessions', { courseId: klass.courseId, title: 'הרצאה 3 · תבניות עיצוב' })).body;
  const dana = await phone(browser, klass.students[0], 0);
  await checkIn(dana, await qrToken(lp, sessionId));

  // During the lesson the phone is for the lesson: no Copilot button next to "I'm lost" and the polls.
  await dana.goto(`/lesson/${sessionId}`);
  await expect(dana.getByRole('button', { name: 'הלכתי לאיבוד' })).toBeVisible();
  await expect(dana.getByRole('button', { name: 'שאלו את החומר' })).toHaveCount(0);

  // Nothing is published yet, so it says so instead of answering from general knowledge.
  await dana.goto(`/course/${klass.courseId}`);
  await shot(dana, 'student-course-phone');
  await dana.getByRole('button', { name: 'שאלו את החומר' }).click();
  await ask(dana, 'מתי כדאי להשתמש ב-Strategy?');
  await expect(dana.getByText('לא מצאתי את זה בחומר שפורסם בקורס.')).toBeVisible({ timeout: 20_000 });
  await expect(dana.getByRole('dialog').getByRole('link', { name: 'לשאול בפורום' })).toBeVisible();

  // Once the lecturer publishes, the same conversation finds it, with its source.
  await apiAs(lp, 'POST', `/sessions/${sessionId}/practice`, { question: 'Strategy עדיף על if/else כשהאלגוריתם מתחלף בזמן ריצה. תנו דוגמה מהפרויקט שלכם.' });
  await expect(async () => {
    await ask(dana, 'ומתי Strategy עדיף על if/else?');
    await expect(dana.getByText('כשהאלגוריתם מתחלף בזמן ריצה')).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
  const source = dana.getByRole('list', { name: 'מקורות' }).getByRole('link', { name: /הרצאה 3 · תבניות עיצוב/ }).first();
  await expect(source).toBeVisible();
  expect(await violations(dana), 'Copilot panel on a phone').toEqual([]);
  expect(await dana.locator('dialog[open]').evaluate((d) => [d.scrollWidth <= d.clientWidth, d.getBoundingClientRect().width === innerWidth, d.getBoundingClientRect().height === innerHeight])).toEqual([true, true, true]);
  await shot(dana, 'student-answer-phone');

  // Closing keeps the conversation; the source leads to the lesson's material.
  await dana.getByRole('button', { name: 'סגירה' }).click();
  await expect(dana.getByRole('dialog')).toHaveCount(0);
  await dana.getByRole('button', { name: 'שאלו את החומר' }).click();
  await source.click();
  await expect(dana).toHaveURL(new RegExp(`/lesson/${sessionId}\\?tab=materials`));

  // The lecturer sees how many asked and about what, and no names.
  await lp.goto(`/course/${klass.courseId}`);
  await expect(lp.getByRole('button', { name: 'שאלו את החומר' })).toBeVisible({ timeout: 15_000 });
  await shot(lp, 'lecturer-course');
  await lp.getByRole('button', { name: 'שאלו את החומר' }).click();
  await expect(lp.getByRole('heading', { name: 'מה הסטודנטים שאלו השבוע' })).toBeVisible({ timeout: 15_000 });
  await expect(lp.getByRole('dialog')).not.toContainText(klass.students[0].name);
  expect(await violations(lp), 'Copilot panel for the lecturer').toEqual([]);
  await shot(lp, 'lecturer-panel');
  await lp.keyboard.press('Escape');
  await expect(lp.getByRole('dialog')).toHaveCount(0);
});
