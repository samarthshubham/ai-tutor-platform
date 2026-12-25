import { screen } from '@testing-library/react';
import { demoUser, renderRoutes } from '../test/session';
import { RequireRole } from './RequireRole';

const routes = [
  {
    path: '/admin/users',
    element: <RequireRole roles={['ADMIN']} />,
    children: [{ index: true, element: <h1>Users</h1> }],
  },
  { path: '/forbidden', element: <h1>You don't have access</h1> },
];

describe('RequireRole', () => {
  it('shows the page to an allowed role', () => {
    renderRoutes(routes, {
      user: demoUser('ADMIN'),
      initialEntries: ['/admin/users'],
    });

    expect(screen.getByRole('heading', { name: 'Users' })).toBeInTheDocument();
  });

  it('sends another role to /forbidden', () => {
    const { router } = renderRoutes(routes, {
      user: demoUser('TEACHER'),
      initialEntries: ['/admin/users'],
    });

    expect(
      screen.getByRole('heading', { name: "You don't have access" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/forbidden');
  });
});
