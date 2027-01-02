import { lazy, Suspense } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { AssignmentForStudent, CourseRedirect, LessonRedirect, RequireLecturer, RequireSignedIn, RequireStaff, RequireStudent } from './components/guards';
import { Screen, Spinner } from './components/ui';
import CheckInPage from './pages/CheckInPage';
import CourseHubPage from './pages/CourseHubPage';
import HomePage from './pages/HomePage';
import LessonPage from './pages/LessonPage';
import LoginPage from './pages/LoginPage';
import OnboardingPage from './pages/OnboardingPage';

// Lecturer and admin screens load on first use, so a student's phone downloads only the student app.
const AdminPage = lazy(() => import('./pages/AdminPage'));
const DepartmentPage = lazy(() => import('./pages/DepartmentPage'));
const AssignmentAdminPage = lazy(() => import('./pages/AssignmentAdminPage'));
const MyDataPage = lazy(() => import('./pages/MyDataPage'));
const LecturerHomePage = lazy(() => import('./pages/LecturerHomePage'));
const ProjectorPage = lazy(() => import('./pages/ProjectorPage'));
const SubmissionPage = lazy(() => import('./pages/SubmissionPage'));

const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/onboarding', element: <OnboardingPage /> },
  { path: '/my-data', element: <RequireSignedIn><MyDataPage /></RequireSignedIn> },
  { path: '/c/:token', element: <RequireStudent><CheckInPage /></RequireStudent> },
  { path: '/course/:id', element: <RequireSignedIn><CourseHubPage /></RequireSignedIn> },
  { path: '/a/:id', element: <AssignmentForStudent /> },
  { path: '/lesson/:id', element: <RequireSignedIn><LessonPage /></RequireSignedIn> },
  { path: '/lecture/:id', element: <LessonRedirect /> },
  { path: '/admin', element: <AdminPage /> },
  { path: '/dash', element: <RequireLecturer><LecturerHomePage /></RequireLecturer> },
  { path: '/dash/course/:id', element: <CourseRedirect /> },
  { path: '/dash/assignment/:id', element: <RequireStaff><AssignmentAdminPage /></RequireStaff> },
  { path: '/department', element: <RequireSignedIn><DepartmentPage /></RequireSignedIn> },
  { path: '/hw/:id', element: <RequireStaff><SubmissionPage /></RequireStaff> },
  { path: '/dash/:id', element: <LessonRedirect /> },
  { path: '/projector/:id', element: <RequireStaff><ProjectorPage /></RequireStaff> },
]);

export default function App() {
  return (
    <Suspense
      fallback={
        <Screen>
          <Spinner className="self-center" />
        </Screen>
      }
    >
      <RouterProvider router={router} />
    </Suspense>
  );
}
