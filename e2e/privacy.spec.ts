import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { lecturerPage, makeClass, openTab, phone } from './support';

let klass: Awaited<ReturnType<typeof makeClass>>;
let lesson: string;
test.beforeAll(async () => {
  klass = await makeClass('priv', ['דנה כהן', 'אבי לוי'], { admin: true });
  const { api, lecturer, students, courseId } = klass;
  lesson = (await api(lecturer, 'POST', '/sessions', { courseId, title: 'שיעור ראשון' })).id;
  for (const s of students) await api(lecturer, 'POST', `/sessions/${lesson}/attendance`, { studentNumber: s.student_id, studentName: s.name });
});
test.afterAll(async () => klass?.cleanup());

test('18 · My data: a student sees what is stored and takes a copy, and an admin deletes all of it', async ({ browser }) => {
  const [dana, avi] = klass.students;
  const sp = await phone(browser, dana, 0);
  await sp.getByRole('button', { name: 'דנה' }).click();
  await sp.getByRole('menuitem', { name: 'המידע שלי' }).click();
  await expect(sp.getByRole('heading', { name: 'המידע שלי' })).toBeVisible();
  await expect(sp.getByText('צוות הקורס רואה את שמכם')).toBeVisible();
  const { violations } = await new AxeBuilder({ page: sp }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
  if (process.env.E2E_SHOTS) await sp.screenshot({ path: `${process.env.E2E_SHOTS}/my-data-phone.png`, fullPage: true });
  const download = sp.waitForEvent('download');
  await sp.getByRole('button', { name: 'הורדת המידע שלי' }).click();
  const file = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  expect(file.attendance_records).toMatchObject([{ lesson: 'שיעור ראשון', student_name: dana.name }]);
  expect(JSON.stringify(file)).not.toContain(avi.name);

  const admin = await lecturerPage(browser, klass.lecturer);
  await admin.goto('/my-data');
  await expect(admin.getByRole('heading', { name: 'המידע שלי' })).toBeVisible();
  if (process.env.E2E_SHOTS) await admin.screenshot({ path: `${process.env.E2E_SHOTS}/my-data-desktop.png`, fullPage: true });
  await admin.goto('/admin');
  await admin.getByLabel('חיפוש משתמש').fill(dana.email);
  await expect(admin.getByRole('listitem')).toHaveCount(1);
  await admin.getByRole('button', { name: `עוד: ${dana.name}` }).click();
  await admin.getByRole('menuitem', { name: 'מחיקת המשתמש' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click();
  await expect(admin.getByRole('dialog')).toContainText('רשומת נוכחות אחת');
  if (process.env.E2E_SHOTS) await admin.screenshot({ path: `${process.env.E2E_SHOTS}/my-data-delete.png` });
  await admin.getByRole('dialog').getByRole('button', { name: 'מחיקת הכול' }).click();
  await expect(admin.getByText('לא נמצאו משתמשים')).toBeVisible();

  await admin.goto(`/lesson/${lesson}`);
  await openTab(admin, 'נוכחות');
  await expect(admin.getByRole('cell', { name: avi.name, exact: true })).toBeVisible();
  await expect(admin.getByRole('cell', { name: dana.name, exact: true })).toHaveCount(0);
});
