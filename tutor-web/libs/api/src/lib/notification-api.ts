import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  Notification,
  NotificationPreferences,
  NotificationQuery,
} from './notification';
import { Page } from './page';
import { toHttpParams } from './query-params';

const inbox = '/api/notifications';
const preferences = '/api/notification-preferences';

@Injectable({ providedIn: 'root' })
export class NotificationApi {
  private readonly http = inject(HttpClient);

  list(query: NotificationQuery = {}) {
    return this.http.get<Page<Notification>>(inbox, {
      params: toHttpParams(query),
    });
  }

  unreadCount() {
    return this.http.get<{ count: number }>(`${inbox}/unread-count`);
  }

  markRead(id: string) {
    return this.http.post<void>(`${inbox}/${id}/read`, null);
  }

  markAllRead() {
    return this.http.post<void>(`${inbox}/read-all`, null);
  }

  preferences() {
    return this.http.get<NotificationPreferences>(preferences);
  }

  savePreferences(value: NotificationPreferences) {
    return this.http.put<NotificationPreferences>(preferences, value);
  }
}
