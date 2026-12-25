import { apiGet, apiPost, apiPut } from './http';
import type {
  Notification,
  NotificationPreferences,
  NotificationQuery,
  Page,
} from './models';

const inbox = '/api/notifications';
const preferences = '/api/notification-preferences';

export const notificationApi = {
  list: (query: NotificationQuery = {}) =>
    apiGet<Page<Notification>>(inbox, { query: { ...query } }),
  unreadCount: () => apiGet<{ count: number }>(`${inbox}/unread-count`),
  markRead: (id: string) => apiPost<undefined>(`${inbox}/${id}/read`, null),
  markAllRead: () => apiPost<undefined>(`${inbox}/read-all`, null),
  preferences: () => apiGet<NotificationPreferences>(preferences),
  savePreferences: (value: NotificationPreferences) =>
    apiPut<NotificationPreferences>(preferences, value),
};
