import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { lecturerPage, makeClass, openTab, phone } from './support';

let klass: Awaited<ReturnType<typeof makeClass>>;
let other: Awaited<ReturnType<typeof makeClass>>;
const DEPARTMENT = `מדעי המחשב ${Date.now().toString(36)}`;

/** Two lessons (five came, then three), and homework that two of five handed in, one of them graded. */
test.beforeAll(async () => {
  klass = await makeClass('inst', ['דנה כהן', 'אבי לוי', 'נועה בר', 'יואב דן', 'מיה גל'], { admin: true });
  other = await makeClass('head', []);
  const { api, lecturer, students, courseId, pb } = klass;
  await pb.collection('courses').update(courseId, { name: 'אלגוריתמים', code: 'ALG' });
  for (const s of students) await api(lecturer, 'POST', `/courses/${courseId}/enrollments`, { studentNumber: s.student_id, name: s.name });
  for (const present of [students, students.slice(0, 3)]) {
    const { id } = await api(lecturer, 'POST', '/sessions', { courseId, title: '' });
    for (const s of present) await api(lecturer, 'POST', `/sessions/${id}/attendance`, { studentNumber: s.student_id, studentName: s.name });
    await api(lecturer, 'POST', `/sessions/${id}/end`);
  }
  const now = Date.now();
  // Handed in and due after the students joined, a moment ago.
  const homework = await pb.collection('assignments').create({ course: courseId, title: 'תרגיל 1', guide_status: 'ready', created_at: new Date(now).toISOString(), due_at: new Date(now + 1000).toISOString() });
  for (const [i, s] of students.slice(0, 2).entries())
    await pb.collection('submissions').create({ assignment: homework.id, student: s.id, student_number: s.student_id, student_name: s.name, status: 'done', total: -1, submitted_at: new Date(now).toISOString(), handed_in_at: new Date(now).toISOString(), final_status: i ? 'processing' : 'done', final_total: i ? 0 : 88 });
  await api(lecturer, 'PUT', `/courses/${courseId}/timetable`, { slots: [{ weekday: 2, starts: '10:00', ends: '12:00', room: '101' }] });
});
test.afterAll(async () => {
  await klass?.cleanup();
  await other?.cleanup();
});

const shot = async (page: Page, name: string) => {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png` });
};
const violations = async (page: Page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`);

test('16 · Department: an admin appoints a head, a lecturer shares a course, and the head sees numbers only', async ({ browser }) => {
  const head = other.lecturer;
  const lp = await lecturerPage(browser, klass.lecturer); // also an admin
  await lp.goto('/admin');
  await lp.getByLabel('חיפוש משתמש').fill(head.email);
  await lp.getByRole('button', { name: `עוד: ${head.name}` }).click({ timeout: 30_000 });
  await lp.getByRole('menuitem', { name: 'ראש/ת מחלקה…' }).click();
  await lp.getByRole('dialog').getByRole('textbox').fill(DEPARTMENT);
  await lp.getByRole('dialog').getByRole('button', { name: 'שמירה' }).click();
  await expect(lp.getByText(`ראש/ת ${DEPARTMENT}`)).toBeVisible();
  expect(await violations(lp), 'admin').toEqual([]);
  await shot(lp, 'department-admin');

  await lp.goto(`/course/${klass.courseId}?tab=manage`);
  await lp.getByRole('button', { name: 'עריכת פרטים' }).click({ timeout: 30_000 });
  const details = lp.getByRole('dialog', { name: 'פרטי הקורס' });
  await details.getByLabel(/מחלקה/).selectOption(DEPARTMENT);
  expect(await violations(lp), 'course details').toEqual([]);
  await shot(lp, 'department-course');
  await details.getByRole('button', { name: 'שמירה' }).click();
  await expect(details).toHaveCount(0);
  await expect(lp.getByText(DEPARTMENT)).toBeVisible();

  for (const [name, hp] of [['desktop', await lecturerPage(browser, head)], ['phone', await phone(browser, head, 0)]] as const) {
    await hp.goto('/');
    await hp.getByRole('button', { name: head.name.split(' ')[0] }).click();
    await hp.getByRole('menuitem', { name: 'המחלקה שלי' }).click({ timeout: 30_000 });
    await hp.waitForURL(/\/department$/);
    const row = hp.getByRole('row').filter({ hasText: 'אלגוריתמים' });
    // 8 of 10 came; no poll; 2 of 5 handed in.
    await expect(row.getByRole('cell').filter({ hasText: /%|—/ })).toHaveText(['80%', '—', '40%'], { timeout: 30_000 });
    for (const s of klass.students) await expect(hp.getByText(s.name)).toHaveCount(0);
    expect(await hp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} width`).toBe(true);
    expect(await violations(hp), name).toEqual([]);
    await shot(hp, `department-${name}`);
  }
});

test('17 · The grades download for Moodle, and the course in a calendar app', async ({ browser, request, baseURL }) => {
  const lp = await lecturerPage(browser, klass.lecturer);
  await lp.goto(`/course/${klass.courseId}?tab=homework`);
  await lp.getByRole('button', { name: 'עוד: שיעורי הבית' }).click({ timeout: 30_000 });
  await lp.getByRole('menuitem', { name: 'ציונים ל-Moodle (CSV)' }).click();
  await expect(lp.getByRole('dialog').getByText(/הצעה של ה-AI/)).toBeVisible();
  await shot(lp, 'moodle');
  const downloading = lp.waitForEvent('download');
  await lp.getByRole('button', { name: 'הורדת הקובץ' }).click();
  const csv = (await readFile(await (await downloading).path(), 'utf8')).replace('﻿', '').split('\r\n');
  expect(csv[0]).toBe('Email address,ID number,תרגיל 1');
  const [dana, avi] = klass.students;
  expect(csv).toContain(`${dana.email},${dana.student_id},88`);
  expect(csv).toContain(`${avi.email},${avi.student_id},`);

  const sp = await phone(browser, dana, 0);
  await sp.goto(`/course/${klass.courseId}`);
  await sp.getByRole('button', { name: 'עוד על הקורס' }).click({ timeout: 30_000 });
  await sp.getByRole('menuitem', { name: 'הוספה ליומן' }).click();
  const address = sp.getByLabel('או הדביקו את הכתובת באפליקציית היומן');
  await expect(address).toHaveValue(/\/api\/calendar\/[\w-]{32}\.ics$/, { timeout: 30_000 });
  await expect(sp.getByRole('link', { name: 'הוספה ל-Google Calendar' })).toHaveAttribute('href', /cid=webcal%3A/);
  expect(await sp.locator('dialog[open] [data-variant=primary]').count()).toBe(1);
  expect(await violations(sp), 'calendar').toEqual([]);
  await shot(sp, 'calendar');
  const feed = await request.get(new URL(new URL(await address.inputValue()).pathname, baseURL).href); // no sign-in
  expect(feed.status()).toBe(200);
  expect(await feed.text()).toContain('RRULE:FREQ=WEEKLY');
  await sp.getByRole('button', { name: 'סגירה' }).click();
  await openTab(sp, 'שיעורי בית');
  await expect(sp.getByRole('button', { name: 'עוד: שיעורי הבית' })).toHaveCount(0);
});
