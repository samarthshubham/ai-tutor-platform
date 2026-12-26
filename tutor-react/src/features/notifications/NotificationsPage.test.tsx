import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { NotificationPreferences, Role } from '../../api/models';
import { notification, pageOf } from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { NotificationBell } from './NotificationBell';
import { NotificationsPage } from './NotificationsPage';

function serve({
  items = [
    notification(),
    notification({
      id: 'n-2',
      type: 'SESSION_GRADED',
      title: 'Practice graded',
      readAt: '2026-12-19T10:00:00Z',
      link: null,
    }),
  ],
  preferences = {
    emailEnabled: true,
    mutedTypes: ['QUESTIONS_GENERATED'],
  } as NotificationPreferences,
} = {}) {
  let unread = items.filter(({ readAt }) => readAt === null).length;
  const saved: unknown[] = [];
  let readAll = 0;
  server.use(
    http.get('*/api/notifications/unread-count', () =>
      HttpResponse.json({ count: unread }),
    ),
    http.get('*/api/notifications', () => HttpResponse.json(pageOf(items))),
    http.post('*/api/notifications/read-all', () => {
      readAll += 1;
      unread = 0;
      items = items.map((item) => ({
        ...item,
        readAt: '2026-12-21T10:00:00Z',
      }));
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(
      '*/api/notifications/:id/read',
      () => new HttpResponse(null, { status: 204 }),
    ),
    http.get('*/api/notification-preferences', () =>
      HttpResponse.json(preferences),
    ),
    http.put('*/api/notification-preferences', async ({ request }) => {
      const body = (await request.json()) as NotificationPreferences;
      saved.push(body);
      return HttpResponse.json(body);
    }),
  );
  return { saved, readAllCalls: () => readAll };
}

function renderPage(role: Role = 'STUDENT') {
  return renderRoutes(
    [
      {
        path: '/notifications',
        element: (
          <>
            <NotificationBell />
            <NotificationsPage />
          </>
        ),
      },
      { path: '/practice/:id', element: <h1>Practice</h1> },
    ],
    { user: demoUser(role), initialEntries: ['/notifications'] },
  );
}

describe('NotificationsPage', () => {
  it('lists the inbox and marks all read, updating the bell', async () => {
    const api = serve();
    renderPage();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Notifications' }),
    ).toBeInTheDocument();
    const inbox = await screen.findByRole('list', { name: 'Inbox' });
    const first = within(inbox).getByRole('button', {
      name: 'New practice assigned , unread',
    });
    expect(first).toHaveAccessibleDescription(
      /Your tutor assigned Photosynthesis practice\. Practice assigned ·/,
    );
    expect(await screen.findByText('1 unread')).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Notifications, 1 unread' }),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: 'Mark all read' }),
    );

    expect(
      await screen.findByRole('button', { name: 'Notifications, 0 unread' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('1 unread')).toBeNull());
    expect(
      within(inbox).getByRole('button', { name: 'New practice assigned' }),
    ).toBeInTheDocument();
    expect(api.readAllCalls()).toBe(1);
  });

  it('opens a notification from the inbox', async () => {
    serve();
    const { router } = renderPage();
    await userEvent.click(
      await screen.findByRole('button', { name: /New practice assigned/ }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/practice/s-1'),
    );
  });

  it('saves preferences for the role and keeps types of other roles', async () => {
    const api = serve();
    renderPage();

    const email = await screen.findByRole('switch', {
      name: 'Email notifications',
    });
    expect(email).toHaveAccessibleDescription('Also send these to your email');
    expect(email).toBeChecked();
    const group = screen.getByRole('group', {
      name: 'Mute notification types',
    });
    expect(
      within(group)
        .getAllByRole('checkbox')
        .map(
          (box) =>
            box.getAttribute('name') ?? box.closest('label')?.textContent,
        ),
    ).toEqual([
      'Lesson published',
      'Practice assigned',
      'Answer grade updated',
      'Practice graded',
    ]);

    await userEvent.click(email);
    await userEvent.click(
      within(group).getByRole('checkbox', { name: 'Practice graded' }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Save preferences' }),
    );

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Preferences saved.',
    );
    expect(api.saved).toEqual([
      {
        emailEnabled: false,
        mutedTypes: ['QUESTIONS_GENERATED', 'SESSION_GRADED'],
      },
    ]);
    await userEvent.click(
      within(group).getByRole('checkbox', { name: 'Practice graded' }),
    );
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows only the switch for an admin', async () => {
    serve();
    renderPage('ADMIN');
    expect(
      await screen.findByRole('switch', { name: 'Email notifications' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('group', { name: 'Mute notification types' }),
    ).toBeNull();
  });

  it('shows the empty inbox without inbox actions', async () => {
    serve({ items: [] });
    renderPage();
    expect(await screen.findByText('No notifications')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark all read' })).toBeNull();
  });

  it('shows load and save errors with retry', async () => {
    serve();
    let saves = 0;
    server.use(
      http.get('*/api/notifications', () =>
        HttpResponse.json(
          { code: 'ERROR', message: 'Inbox is down.' },
          { status: 500 },
        ),
      ),
      http.put('*/api/notification-preferences', async ({ request }) => {
        saves += 1;
        return saves === 1
          ? HttpResponse.json(
              { code: 'ERROR', message: 'Could not save.' },
              { status: 500 },
            )
          : HttpResponse.json(await request.json());
      }),
    );
    renderPage();

    expect(await screen.findByText('Inbox is down.')).toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Save preferences' }),
    );
    expect(await screen.findByText('Could not save.')).toBeInTheDocument();
    const preferences = screen.getByRole('region', { name: 'Preferences' });
    await userEvent.click(
      within(preferences).getByRole('button', { name: 'Retry' }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Preferences saved.',
    );
  });

  it('shows a preferences load error with retry', async () => {
    serve();
    let calls = 0;
    server.use(
      http.get('*/api/notification-preferences', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'ERROR', message: 'Preferences are down.' },
              { status: 500 },
            )
          : HttpResponse.json({ emailEnabled: true, mutedTypes: [] });
      }),
    );
    renderPage();
    expect(
      await screen.findByText('Preferences are down.'),
    ).toBeInTheDocument();
    await userEvent.click(
      within(screen.getByRole('region', { name: 'Preferences' })).getByRole(
        'button',
        { name: 'Retry' },
      ),
    );
    expect(
      await screen.findByRole('switch', { name: 'Email notifications' }),
    ).toBeInTheDocument();
  });
});
