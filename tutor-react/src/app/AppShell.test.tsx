import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { demoUser, renderRoutes } from '../test/session';
import { AppShell } from './AppShell';

function renderShell(
  path: string,
  options: Parameters<typeof renderRoutes>[1] = {},
) {
  return renderRoutes(
    [
      {
        element: <AppShell />,
        children: [
          {
            path: '/courses',
            handle: { title: 'Courses' },
            element: <h1>Course list</h1>,
          },
          {
            path: '/courses/:id',
            handle: { title: 'Course' },
            element: <h1>Course detail</h1>,
          },
          {
            path: '/notifications',
            handle: { title: 'Notifications' },
            element: <h1>Inbox</h1>,
          },
        ],
      },
    ],
    { initialEntries: [path], ...options },
  );
}

function setPhoneWidth(phone: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: phone && query.includes('768'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

describe('AppShell', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lists the role menu and marks the current page', () => {
    renderShell('/courses');

    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Courses',
      'Question bank',
      'Class progress',
    ]);
    expect(within(nav).getByRole('link', { name: 'Courses' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('shows the menu label or the route title in the breadcrumb and tab title', async () => {
    renderShell('/courses/c1');

    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(
      within(breadcrumb).getByRole('link', { name: 'Home' }),
    ).toHaveAttribute('href', '/home');
    expect(within(breadcrumb).getByText('Course')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await waitFor(() => expect(document.title).toBe('Course · AI Tutor'));
  });

  it('shows the user and role in the account menu and signs out', async () => {
    const signOut = vi.fn();
    renderShell('/courses', { user: demoUser('TEACHER'), signOut });

    const trigger = screen.getByTestId('user-menu');
    expect(trigger).toHaveAccessibleName('Tara Teacher, Teacher');
    await userEvent.click(trigger);
    expect(screen.getByRole('menu', { name: 'Account' })).toBeInTheDocument();
    expect(screen.getByTestId('user-role')).toHaveTextContent('Teacher');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('opens notification settings from the account menu', async () => {
    renderShell('/courses');

    await userEvent.click(screen.getByTestId('user-menu'));
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'Notification settings' }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Inbox' }),
    ).toBeInTheDocument();
  });

  it('opens and closes the phone menu from the menu button', async () => {
    setPhoneWidth(true);
    renderShell('/courses', { user: demoUser('STUDENT') });

    const toggle = screen.getByRole('button', { name: 'Toggle navigation' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('navigation', { name: 'Main navigation' }),
    ).not.toBeInTheDocument();

    await userEvent.click(toggle);
    const nav = await screen.findByRole('navigation', {
      name: 'Main navigation',
    });
    expect(
      within(nav).getByRole('link', { name: 'Tutor chat' }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Close navigation' }),
    );

    await waitFor(() =>
      expect(toggle).toHaveAttribute('aria-expanded', 'false'),
    );
  });

  it('closes the phone menu after choosing a page and offers sign out in it', async () => {
    setPhoneWidth(true);
    const signOut = vi.fn();
    renderShell('/notifications', { user: demoUser('STUDENT'), signOut });

    await userEvent.click(
      screen.getByRole('button', { name: 'Toggle navigation' }),
    );
    await userEvent.click(
      await screen.findByRole('link', { name: 'My courses' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Course list' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Toggle navigation' }),
      ).toHaveAttribute('aria-expanded', 'false'),
    );

    await userEvent.click(
      screen.getByRole('button', { name: 'Toggle navigation' }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Sign out' }),
    );
    expect(signOut).toHaveBeenCalledOnce();
  });
});
