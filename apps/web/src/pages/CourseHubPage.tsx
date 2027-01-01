import { lazy, Suspense, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import AppShell from '../components/AppShell';
import CourseLessons from '../components/CourseLessons';
import Copilot from '../components/Copilot';
import { Feed, FeedBoard } from '../components/Feed';
import StudentAssignments from '../components/StudentAssignments';
import { ErrorText, Menu, PageHeader, Skeleton, type TabItem, TabPanel, Tabs } from '../components/ui';
import { CalendarPlus, EllipsisVertical } from '../lib/icons';
import { pb, useUser } from '../lib/pb';
import { type CourseRecord, isStaff } from '../lib/timetable';
import { errorMessage } from '../lib/useAction';
import { useTab } from '../lib/useTab';

// For the course's staff only, so students never download them.
const AssignmentManager = lazy(() => import('../components/AssignmentManager'));
const CourseAssistants = lazy(() => import('../components/CourseAssistants'));
const CourseDetails = lazy(() => import('../components/CourseSettings'));
const DeleteCourse = lazy(() => import('../components/CourseSettings').then((m) => ({ default: m.DeleteCourse })));
const ClassInsights = lazy(() => import('../components/ClassInsights'));
const ConceptSettings = lazy(() => import('../components/ConceptSettings'));
const CoachingTrend = lazy(() => import('../components/CoachingTrend'));
const RosterPanel = lazy(() => import('../components/RosterPanel'));
const TimetableEditor = lazy(() => import('../components/TimetableEditor'));

const CalendarDialog = lazy(() => import('../components/CalendarDialog'));
const MyConcepts = lazy(() => import('../components/MyConcepts'));
const DailyPractice = lazy(() => import('../components/DailyPractice'));

const TABS = ['lessons', 'forum', 'homework', 'manage'] as const;
type Tab = (typeof TABS)[number];

/**
 * One page per course, for its staff and the students: its lessons, the course forum and homework; the staff also get
 * "ניהול" (the roster, the weekly timetable, the assistants, the course's details), so a phone still shows four tabs.
 * Here and in the components `lecturer` means the course's staff; only its lecturer deletes it or chooses assistants.
 */
export default function CourseHubPage() {
  const { id = '' } = useParams();
  const user = useUser()!;
  const [course, setCourse] = useState<CourseRecord | null>(null);
  const [error, setError] = useState('');
  /** Grows after practice, which moves the student's concept map. */
  const [practised, setPractised] = useState(0);
  const [calendar, setCalendar] = useState(false);
  const [tab, setTab] = useTab<Tab>(TABS, 'lessons');
  const lecturer = !!course && isStaff(course, user.id);

  useEffect(() => {
    pb.collection('courses')
      .getOne<CourseRecord>(id)
      .then(setCourse, (e) => setError(e?.status === 404 ? 'הקורס לא נמצא' : errorMessage(e)));
  }, [id]);

  const tabs: TabItem<Tab>[] = [
    { id: 'lessons', label: 'שיעורים' },
    { id: 'forum', label: 'פורום הקורס' },
    { id: 'homework', label: 'שיעורי בית' },
    ...(lecturer ? [{ id: 'manage' as const, label: 'ניהול' }] : []),
  ];

  return (
    <AppShell back="/">
      {course ? <PageHeader title={course.name} status={<bdi dir="ltr" className="text-base text-zinc-600">{course.code}</bdi>} actions={<Menu icon={EllipsisVertical} iconLabel="עוד על הקורס" variant="ghost" items={[{ label: 'הוספה ליומן', icon: CalendarPlus, onSelect: () => setCalendar(true) }]} />} /> : !error && <Skeleton lines={2} className="py-2" />}
      <ErrorText>{error}</ErrorText>
      {course && (
        <>
          <Tabs tabs={tabs} value={tab} onChange={setTab} label="חלקי הקורס" />
          <TabPanel id={tab} className="flex flex-col gap-4">
            <Suspense fallback={<Skeleton className="py-4" />}>
            {tab === 'lessons' && lecturer && <ClassInsights courseId={id} />}
            {tab === 'lessons' && !lecturer && <DailyPractice courseId={id} onDone={() => setPractised((n) => n + 1)} />}
            {tab === 'lessons' && <CourseLessons course={course} lecturer={lecturer} />}
            {tab === 'lessons' && lecturer && <CoachingTrend courseId={id} />}
            {tab === 'lessons' && !lecturer && <MyConcepts key={practised} courseId={id} />}
            {tab === 'forum' && (lecturer ? <FeedBoard scope={{ courseId: id }} /> : <Feed scope={{ courseId: id }} canPost />)}
            {tab === 'homework' && (lecturer ? <AssignmentManager courseId={id} /> : <StudentAssignments courseId={id} />)}
            {tab === 'manage' && lecturer && (
              <>
                <RosterPanel courseId={id} />
                <TimetableEditor course={course} />
                <ConceptSettings courseId={id} />
                <CourseAssistants courseId={id} owner={course.lecturer === user.id} />
                <CourseDetails course={course} owner={course.lecturer === user.id} onSaved={setCourse} />
                {course.lecturer === user.id && <DeleteCourse course={course} />}
              </>
            )}
            </Suspense>
          </TabPanel>
          {calendar && (
            <Suspense fallback={null}>
              <CalendarDialog courseId={id} open onClose={() => setCalendar(false)} />
            </Suspense>
          )}
          <Copilot courseId={id} lecturer={lecturer} />
        </>
      )}
    </AppShell>
  );
}
