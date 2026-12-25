import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  createMemoryRouter,
  RouterProvider,
  type RouteObject,
} from 'react-router';
import type { Role, User } from '../api/models';
import { SessionContext } from '../auth/session-context';
import { ConfirmProvider } from '../ui/ConfirmProvider';
import { renderWithTheme } from './render';

export function demoUser(role: Role = 'TEACHER'): User {
  return {
    id: 'u-1',
    username: `${role.toLowerCase()}1`,
    displayName: 'Tara Teacher',
    email: null,
    role,
    schoolId: 's-1',
  };
}

export function testQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

interface SessionRenderOptions {
  user?: User;
  signOut?: () => void;
  initialEntries?: string[];
  queryClient?: QueryClient;
}

export function SessionProviders({
  children,
  user = demoUser(),
  signOut = () => undefined,
  queryClient = testQueryClient(),
}: SessionRenderOptions & { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionContext value={{ user, signOut }}>
        <ConfirmProvider>{children}</ConfirmProvider>
      </SessionContext>
    </QueryClientProvider>
  );
}

export function renderRoutes(
  routes: RouteObject[],
  options: SessionRenderOptions = {},
) {
  const router = createMemoryRouter(routes, {
    initialEntries: options.initialEntries ?? ['/'],
  });
  const view = renderWithTheme(
    <SessionProviders {...options}>
      <RouterProvider router={router} />
    </SessionProviders>,
  );
  return { ...view, router };
}
