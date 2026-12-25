import { call, recordRequests } from '../test/api';
import { notificationApi } from './notification-api';

describe('notificationApi', () => {
  it('calls the inbox and preference endpoints', async () => {
    const recorded = recordRequests();
    const preferences = {
      emailEnabled: false,
      mutedTypes: ['SESSION_GRADED' as const],
    };

    await notificationApi.list({ unread: true, page: 0 });
    await notificationApi.unreadCount();
    await notificationApi.markRead('n1');
    await notificationApi.markAllRead();
    await notificationApi.preferences();
    await notificationApi.savePreferences(preferences);

    expect(call(recorded, 0)).toMatchObject({
      path: '/api/notifications',
      query: { unread: 'true', page: '0' },
    });
    expect(call(recorded, 1)).toMatchObject({
      path: '/api/notifications/unread-count',
    });
    expect(call(recorded, 2)).toMatchObject({
      method: 'POST',
      path: '/api/notifications/n1/read',
    });
    expect(call(recorded, 3)).toMatchObject({
      method: 'POST',
      path: '/api/notifications/read-all',
    });
    expect(call(recorded, 4)).toMatchObject({
      method: 'GET',
      path: '/api/notification-preferences',
    });
    expect(call(recorded, 5)).toMatchObject({
      method: 'PUT',
      body: preferences,
    });
  });
});
