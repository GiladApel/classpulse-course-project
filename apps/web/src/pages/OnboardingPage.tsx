import { Navigate, useSearchParams } from 'react-router';
import { RequireSignedIn } from '../components/guards';

/** Where the check-in sends a student without a key: the guard gives them one and links their courses, and they go on. */
export default function OnboardingPage() {
  const [params] = useSearchParams();
  const next = params.get('next') ?? '/';
  return (
    <RequireSignedIn>
      <Navigate to={next.startsWith('/') && !next.startsWith('//') ? next : '/'} replace />
    </RequireSignedIn>
  );
}
