import { useEffect } from 'react';
import { Navigate } from 'react-router';
import { landingPath } from '../app/navigation';
import { useSession } from './session-context';
import { clearReturnUrl, readReturnUrl } from './sign-in';

export function HomeRedirect() {
  const { user } = useSession();
  const target = readReturnUrl() ?? landingPath(user.role);

  useEffect(clearReturnUrl, []);

  return <Navigate to={target} replace />;
}
