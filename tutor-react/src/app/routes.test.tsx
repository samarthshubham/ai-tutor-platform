import { screen } from '@testing-library/react';
import { demoUser, renderRoutes } from '../test/session';
import { routes } from './routes';

describe('routes', () => {
  it('loads the home page lazily with its title', async () => {
    renderRoutes(routes, { initialEntries: ['/home'] });

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Welcome, Tara Teacher',
      }),
    ).toBeInTheDocument();
  });

  it('sends a role away from a page that is not theirs', async () => {
    const { router } = renderRoutes(routes, {
      user: demoUser('TEACHER'),
      initialEntries: ['/admin/users'],
    });

    expect(
      await screen.findByRole('heading', { name: "You don't have access" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/forbidden');
  });

  it('shows a placeholder for a page that is not built yet', async () => {
    renderRoutes(routes, {
      user: demoUser('STUDENT'),
      initialEntries: ['/chat/k1'],
    });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Tutor chat' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Coming soon' }),
    ).toBeInTheDocument();
  });

  it('sends unknown paths to the home redirect', async () => {
    const { router } = renderRoutes(routes, {
      user: demoUser('PARENT'),
      initialEntries: ['/nowhere'],
    });

    await screen.findByRole('heading', { name: 'Students' });
    expect(router.state.location.pathname).toBe('/students');
  });
});
