import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { notification, pageOf } from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { NotificationBell } from './NotificationBell';

function serve({
  unread = 1,
  items = [
    notification(),
    notification({
      id: 'n-2',
      title: 'Lesson published',
      readAt: '2026-12-19T10:00:00Z',
      link: null,
    }),
  ],
} = {}) {
  let count = unread;
  const read: string[] = [];
  server.use(
    http.get('*/api/notifications/unread-count', () =>
      HttpResponse.json({ count }),
    ),
    http.get('*/api/notifications', () => HttpResponse.json(pageOf(items))),
    http.post('*/api/notifications/:id/read', ({ params }) => {
      read.push(String(params['id']));
      count = 0;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { read };
}

function renderBell() {
  return renderRoutes(
    [
      { path: '/home', element: <NotificationBell /> },
      {
        path: '/practice/:id',
        element: (
          <>
            <NotificationBell />
            <h1>Practice</h1>
          </>
        ),
      },
      { path: '/notifications', element: <h1>All notifications</h1> },
    ],
    { user: demoUser('STUDENT'), initialEntries: ['/home'] },
  );
}

describe('NotificationBell', () => {
  it('shows the unread count and the newest notifications', async () => {
    serve({ unread: 12 });
    renderBell();

    const bell = await screen.findByRole('button', {
      name: 'Notifications, 12 unread',
    });
    expect(bell).toHaveTextContent('9+');
    await userEvent.click(bell);

    const menu = await screen.findByRole('menu', { name: 'Notifications' });
    expect(within(menu).getByText('9+ new')).toBeInTheDocument();
    const unread = await within(menu).findByRole('menuitem', {
      name: /New practice assigned\s*, unread/,
    });
    expect(
      within(unread).getByText(/^Dec \d+, \d+:\d\d\s[AP]M$/),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole('menuitem', { name: /^Lesson published/ }),
    ).not.toHaveTextContent('unread');
    expect(
      within(menu).getByRole('menuitem', { name: 'See all' }),
    ).toHaveAttribute('href', '/notifications');
  });

  it('marks a notification read, follows its link and updates the count', async () => {
    const api = serve();
    const { router } = renderBell();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Notifications, 1 unread' }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /New practice assigned/ }),
    );

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/practice/s-1'),
    );
    expect(api.read).toEqual(['n-1']);
    expect(
      await screen.findByRole('button', { name: 'Notifications, 0 unread' }),
    ).toBeInTheDocument();
  });

  it('opens a read notification without marking it again', async () => {
    const api = serve({
      unread: 0,
      items: [notification({ readAt: '2026-12-20T11:00:00Z' })],
    });
    const { router } = renderBell();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Notifications, 0 unread' }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /New practice assigned/ }),
    );

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/practice/s-1'),
    );
    expect(api.read).toEqual([]);
  });

  it('reports a failed open in a snackbar', async () => {
    serve();
    server.use(
      http.post('*/api/notifications/:id/read', () =>
        HttpResponse.json(
          { code: 'ERROR', message: 'Could not mark it read.' },
          { status: 500 },
        ),
      ),
    );
    renderBell();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Notifications, 1 unread' }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /New practice assigned/ }),
    );

    expect(
      await screen.findByText('Could not mark it read.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() =>
      expect(screen.queryByText('Could not mark it read.')).toBeNull(),
    );
  });

  it('shows an empty menu and a list error with retry', async () => {
    serve({ unread: 0, items: [] });
    const { unmount } = renderBell();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Notifications, 0 unread' }),
    );
    expect(await screen.findByText('No notifications')).toBeInTheDocument();
    unmount();

    let calls = 0;
    server.use(
      http.get('*/api/notifications', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'ERROR', message: 'Inbox is down.' },
              { status: 500 },
            )
          : HttpResponse.json(pageOf([notification()]));
      }),
    );
    renderBell();
    await userEvent.click(
      await screen.findByRole('button', { name: /Notifications, \d unread/ }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Inbox is down.',
    );
    await userEvent.click(screen.getByRole('menuitem', { name: 'Retry' }));
    expect(
      await screen.findByRole('menuitem', { name: /New practice assigned/ }),
    ).toBeInTheDocument();
  });
});
