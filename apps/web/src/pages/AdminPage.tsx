import { useEffect, useState } from 'react';
import { Navigate } from 'react-router';
import AppShell from '../components/AppShell';
import { Badge, Button, EmptyState, ErrorText, inputClass, Menu, PageHeader, Section, Skeleton, useConfirm, usePrompt } from '../components/ui';
import { api, ApiError, type Schemas, shownStudentId } from '../lib/api';
import { EllipsisVertical, Search, ShieldCheck } from '../lib/icons';
import { useUser } from '../lib/pb';
import { errorMessage, useAction } from '../lib/useAction';

type AdminUser = Schemas['User'];

/**
 * Admin: find a registered user and make them a lecturer (or back). Lecturers then create their own courses.
 * They can also make a user the head of a department, who then sees its courses in numbers.
 * An account can be deleted. One that left something behind is deleted with all of it, after a second question that says what.
 * Who is an admin is decided by the server (ADMIN_EMAILS); anyone else gets 403 here.
 */
export default function AdminPage() {
  const user = useUser();
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const { run, error } = useAction();
  const confirm = useConfirm();
  const prompt = usePrompt();

  useEffect(() => {
    if (!user) return;
    const t = setTimeout(() => {
      api.get('/admin/users', { query: { q } }).then(
        (r) => {
          setLoadError('');
          setUsers(r.users);
        },
        (e) => setLoadError(e instanceof ApiError && e.status === 403 ? 'הדף הזה למנהלים בלבד.' : errorMessage(e)),
      );
    }, 250);
    return () => clearTimeout(t);
  }, [q, user]);

  if (!user) return <Navigate to="/login?next=/admin" replace />;

  const setRole = (u: AdminUser, role: AdminUser['role']) =>
    run(async () => {
      const updated = await api.post('/admin/users/{id}/role', { path: { id: u.id }, body: { role } });
      setUsers((list) => list?.map((x) => (x.id === u.id ? updated : x)) ?? null);
    });

  const setDepartment = async (u: AdminUser) => {
    const department = await prompt({ title: `ראש/ת מחלקה: ${u.name || u.email}`, label: 'שם המחלקה. ריק: בלי מחלקה', defaultValue: u.department, confirmLabel: 'שמירה' });
    if (department === null) return;
    await run(async () => {
      await api.put('/admin/users/{id}/department', { path: { id: u.id }, body: { department } });
      setUsers((list) => list?.map((x) => (x.id === u.id ? { ...x, department } : x)) ?? null);
    });
  };

  const remove = async (u: AdminUser) => {
    const who = u.name || u.email;
    if (!(await confirm({ title: `למחוק את ${who}?`, body: 'החשבון יימחק. אם יש לו פעילות במערכת, נשאל עוד פעם.', confirmLabel: 'מחיקה', danger: true })))
      return;
    await run(async () => {
      try {
        await api.del('/admin/users/{id}', { path: { id: u.id } });
      } catch (e) {
        if (!(e instanceof ApiError && e.code === 'USER_HAS_DATA')) throw e;
        const all = await confirm({ title: `למחוק את כל המידע של ${who}?`, body: `${e.message} מחיקה מלאה מוחקת את החשבון ואת כל הפעילות הזאת, בכל הקורסים, ואי אפשר לבטל אותה.`, confirmLabel: 'מחיקת הכול', danger: true });
        if (!all) return;
        await api.del('/admin/users/{id}/data', { path: { id: u.id } });
      }
      setUsers((list) => list?.filter((x) => x.id !== u.id) ?? null);
    });
  };

  return (
    <AppShell back="/">
      <PageHeader title="ניהול משתמשים" meta="כל מי שנרשם מופיע כאן. הופכים משתמש למרצה, והוא יוצר לעצמו את הקורסים שלו." />
      <Section title="משתמשים">
        <div className="flex flex-col gap-3">
          <label className="relative">
            <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש לפי שם, מייל או מספר סטודנט" aria-label="חיפוש משתמש" className={`${inputClass} ps-9`} />
          </label>
          <ErrorText>{loadError || error}</ErrorText>
          {!users && !loadError && <Skeleton />}
          {users && users.length === 0 && <EmptyState icon={Search} title="לא נמצאו משתמשים" />}
          <ul className="divide-y divide-zinc-100">
            {users?.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-medium">
                    {u.name || '—'}
                    <Badge tone={u.role === 'lecturer' ? 'dark' : 'neutral'} icon={u.role === 'lecturer' ? ShieldCheck : undefined}>
                      {u.role === 'lecturer' ? 'מרצה' : 'סטודנט'}
                    </Badge>
                    {u.department && <span className="text-sm font-normal text-zinc-600">ראש/ת {u.department}</span>}
                  </div>
                  <div className="truncate text-sm text-zinc-600" dir="ltr">
                    {u.email}
                    {shownStudentId(u.studentNumber) && ` · ${u.studentNumber}`}
                  </div>
                </div>
                {u.id !== user.id && (
                  <div className="flex items-center gap-1">
                    {u.role === 'lecturer' ? (
                      <Button variant="secondary" size="sm" onClick={() => setRole(u, 'student')}>
                        החזרה לסטודנט
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => setRole(u, 'lecturer')}>
                        הפיכה למרצה
                      </Button>
                    )}
                    <Menu icon={EllipsisVertical} iconLabel={`עוד: ${u.name || u.email}`} variant="ghost" items={[{ label: 'ראש/ת מחלקה…', onSelect: () => void setDepartment(u) }, { label: 'מחיקת המשתמש', danger: true, onSelect: () => void remove(u) }]} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      </Section>
    </AppShell>
  );
}
