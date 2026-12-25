import { Navigate, Outlet } from 'react-router';
import type { Role } from '../api/models';
import { useSession } from './session-context';

export function RequireRole({ roles }: { roles: readonly Role[] }) {
  const { user } = useSession();
  return roles.includes(user.role) ? (
    <Outlet />
  ) : (
    <Navigate to="/forbidden" replace />
  );
}
