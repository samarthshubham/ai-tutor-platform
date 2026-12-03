import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NotificationApi } from './notification-api';
import { NotificationPreferences } from './notification';

describe('NotificationApi', () => {
  let api: NotificationApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(NotificationApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('includes a false unread filter and zero page index', () => {
    api.list({ unread: false, page: 0, size: 5 }).subscribe();
    http
      .expectOne({
        method: 'GET',
        url: '/api/notifications?unread=false&page=0&size=5',
      })
      .flush({
        content: [],
        page: 0,
        size: 5,
        totalElements: 0,
        totalPages: 0,
      });
  });

  it('requests the unread count and marks one or all notifications read', () => {
    api.unreadCount().subscribe(({ count }) => expect(count).toBe(3));
    http
      .expectOne({ method: 'GET', url: '/api/notifications/unread-count' })
      .flush({ count: 3 });
    api.markRead('notice-1').subscribe();
    http
      .expectOne({ method: 'POST', url: '/api/notifications/notice-1/read' })
      .flush(null);
    api.markAllRead().subscribe();
    http
      .expectOne({ method: 'POST', url: '/api/notifications/read-all' })
      .flush(null);
  });

  it('reads and saves the current account’s preferences', () => {
    const value: NotificationPreferences = {
      emailEnabled: false,
      mutedTypes: ['SESSION_GRADED'],
    };
    api
      .preferences()
      .subscribe((preferences) => expect(preferences).toEqual(value));
    http
      .expectOne({ method: 'GET', url: '/api/notification-preferences' })
      .flush(value);
    api.savePreferences(value).subscribe();
    const update = http.expectOne({
      method: 'PUT',
      url: '/api/notification-preferences',
    });
    expect(update.request.body).toEqual(value);
    update.flush(value);
  });
});
