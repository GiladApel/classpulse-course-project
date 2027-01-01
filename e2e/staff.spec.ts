import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { checkIn, lecturerPage, makeClass, openTab, phone, publishHomework, qrToken } from './support';

let klass: Awaited<ReturnType<typeof makeClass>>;
/** The assistant: a student at the university who is not in this class. */
let other: Awaited<ReturnType<typeof makeClass>>;

test.beforeAll(async () => {
  klass = await makeClass('staff', ['דנה כהן']);
  other = await makeClass('assist', ['נועם ברק']);
});
test.afterAll(async () => {
  await klass?.cleanup();
  await other?.cleanup();
});

const shot = async (page: Page, name: string) => {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png`, fullPage: true });
};
const violations = async (page: Page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`);

test('15 · Teaching assistant: added by email, runs the lesson and the homework, and cannot delete the course', async ({ browser }) => {
  const noam = other.students[0];
  const lp = await lecturerPage(browser, klass.lecturer);
  await lp.goto(`/course/${klass.courseId}?tab=manage`);
  await lp.getByRole('button', { name: 'הוספת מתרגל/ת' }).click({ timeout: 30_000 });
  const dialog = lp.getByRole('dialog', { name: 'הוספת מתרגל/ת' });
  await dialog.getByLabel('המייל שאיתו נכנסים לאתר').fill('nobody@classpulse.test');
  await dialog.getByRole('button', { name: 'הוספה' }).click();
  await expect(dialog.getByText(/אין באתר חשבון עם המייל הזה/)).toBeVisible();
  await dialog.getByLabel('המייל שאיתו נכנסים לאתר').fill(noam.email);
  expect(await violations(lp), 'add dialog').toEqual([]);
  await shot(lp, 'assistant-add');
  await dialog.getByRole('button', { name: 'הוספה' }).click();
  await expect(lp.getByRole('button', { name: `הסרת ${noam.name}` })).toBeVisible();
  await shot(lp, 'assistant-manage-lecturer');
  const homework = await publishHomework(lp, klass.courseId, 'תרגיל בית 1');

  // The assistant signs in as the student they are; the course is on their home page, marked.
  const ap = await phone(browser, noam, 0);
  await ap.goto('/');
  const row = ap.getByRole('listitem').filter({ hasText: 'מתרגל/ת' });
  await expect(row).toHaveCount(1, { timeout: 30_000 });
  await expect(ap.getByRole('heading', { name: 'מטלות להגשה' })).toHaveCount(0); // not homework for them to hand in
  expect(await violations(ap), 'home').toEqual([]);
  await shot(ap, 'assistant-home');
  await row.getByRole('link').click();
  await ap.getByRole('button', { name: 'התחלת שיעור עכשיו' }).click({ timeout: 30_000 });
  await ap.getByRole('button', { name: 'אישור' }).click();
  await ap.waitForURL(/\/lesson\//);
  const lesson = new URL(ap.url()).pathname.split('/').pop()!;

  const dana = await phone(browser, klass.students[0], 1);
  await checkIn(dana, await qrToken(ap, lesson));
  await expect(ap.getByText('דנה כהן').first()).toBeVisible({ timeout: 30_000 });
  await shot(ap, 'assistant-lesson');
  await ap.goto(`/projector/${lesson}`);
  await expect(ap).toHaveURL(/projector/);
  await ap.goto(`/a/${homework}`);
  await ap.waitForURL(new RegExp(`/dash/assignment/${homework}`), { timeout: 30_000 });
  await expect(ap.getByText('תרגיל בית 1').first()).toBeVisible();
  const now = new Date().toISOString();
  const handIn = await klass.pb.collection('submissions').create({ assignment: homework, student: klass.students[0].id, student_number: klass.students[0].student_id, student_name: 'דנה כהן', status: 'done', total: -1, submitted_at: now, handed_in_at: now });
  await ap.goto(`/hw/${handIn.id}`);
  await expect(ap.getByRole('heading', { name: 'דנה כהן' })).toBeVisible({ timeout: 30_000 });

  await ap.goto(`/course/${klass.courseId}`);
  await openTab(ap, 'ניהול');
  await expect(ap.getByText(noam.email)).toBeVisible({ timeout: 30_000 });
  await expect(ap.getByRole('button', { name: 'הוספת מתרגל/ת' })).toHaveCount(0);
  await expect(ap.getByRole('button', { name: 'מחיקת הקורס' })).toHaveCount(0);
  await expect(ap.getByRole('button', { name: 'עריכת פרטים' })).toBeVisible();
  expect(await violations(ap), 'manage tab').toEqual([]);
  await shot(ap, 'assistant-manage');

  // Removed: the course and its pages close.
  await lp.getByRole('button', { name: `הסרת ${noam.name}` }).click();
  await lp.getByRole('dialog').getByRole('button', { name: 'הסרה' }).click();
  await expect(lp.getByText('אין מתרגלים בקורס.')).toBeVisible();
  await ap.goto(`/dash/assignment/${homework}`);
  await ap.waitForURL((u) => u.pathname === '/', { timeout: 30_000 });
  await expect(ap.getByText('מתרגל/ת')).toHaveCount(0);

  // A plain student never gets past the guard either.
  await dana.goto(`/projector/${lesson}`);
  await dana.waitForURL((u) => u.pathname === '/', { timeout: 30_000 });
});
