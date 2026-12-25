import { screen } from '@testing-library/react';
import { renderWithTheme } from '../test/render';
import { renderRoutes } from '../test/session';
import { AppErrorBoundary } from './AppErrorBoundary';
import { routes } from './routes';

function Broken(): never {
  throw new Error('render failed');
}

describe('error boundaries', () => {
  beforeEach(() =>
    vi.spyOn(console, 'error').mockImplementation(() => undefined),
  );
  afterEach(() => vi.restoreAllMocks());

  it('shows a page error inside the shell, keeping the menu', async () => {
    const [root] = routes;
    const shell = root?.children?.[1];
    const pages = shell?.children?.[0];
    pages?.children?.push({ path: 'broken', element: <Broken /> });

    renderRoutes(routes, { initialEntries: ['/broken'] });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This page could not be shown',
    );
    expect(
      screen.getByRole('navigation', { name: 'Main navigation' }),
    ).toBeInTheDocument();
    pages?.children?.pop();
  });

  it('catches errors outside the router', () => {
    renderWithTheme(
      <AppErrorBoundary>
        <Broken />
      </AppErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again.',
    );
  });
});
