import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Notification, NotificationApi, Page } from '@tutor-web/api';
import { of, Subject, throwError } from 'rxjs';
import { NotificationInbox } from './notification-inbox';

const notice: Notification = {
  id: 'light-refraction-review',
  type: 'PRACTICE_ASSIGNED',
  title: 'Practice assigned',
  body: 'Your tutor assigned practice.',
  link: null,
  readAt: null,
  createdAt: '2026-09-07T00:00:00Z',
};

const page: Page<Notification> = {
  content: [notice],
  totalElements: 21,
  totalPages: 2,
  page: 0,
  size: 20,
};

describe('NotificationInbox', () => {
  const list = vi.fn();
  const unreadCount = vi.fn(() => of({ count: 3 }));
  const markRead = vi.fn(() => of(undefined));
  const markAllRead = vi.fn(() => of(undefined));

  beforeEach(() => {
    list.mockReset();
    markRead.mockClear();
    markAllRead.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: NotificationApi,
          useValue: { list, markAllRead, markRead, unreadCount },
        },
      ],
    });
  });

  function render() {
    const fixture = TestBed.createComponent(NotificationInbox);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows loading then the empty state', () => {
    const result = new Subject<Page<Notification>>();
    list.mockReturnValue(result);
    const { fixture, el } = render();
    expect(el.querySelector('tp-loading')).not.toBeNull();
    result.next({ ...page, content: [], totalElements: 0, totalPages: 0 });
    fixture.detectChanges();
    expect(el.querySelector('tp-empty-state')?.textContent).toContain(
      'No notifications',
    );
  });

  it('shows an API error and retries the same page', () => {
    list
      .mockReturnValueOnce(throwError(() => ({ message: 'Inbox unavailable' })))
      .mockReturnValueOnce(of(page));
    const { fixture, el } = render();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Inbox unavailable',
    );
    el.querySelector<HTMLButtonElement>('tp-error-banner button')?.click();
    fixture.detectChanges();
    expect(el.querySelector('li.unread')?.textContent).toContain(notice.title);
    expect(list).toHaveBeenNthCalledWith(2, { page: 0, size: 20 });
    expect(el.querySelector('tp-status-chip')?.textContent).toContain(
      '3 unread',
    );
    expect(el.querySelector('li mat-icon')?.textContent?.trim()).toBe('edit');
    expect(el.querySelector('li .unread-dot')).not.toBeNull();
  });

  it('paginates and reloads the current page after marking all read', () => {
    const next = { ...page, page: 1 };
    list
      .mockReturnValueOnce(of(page))
      .mockReturnValueOnce(of(next))
      .mockReturnValueOnce(
        of({ ...next, content: [{ ...notice, readAt: notice.createdAt }] }),
      );
    const { fixture, el } = render();
    el.querySelector<HTMLButtonElement>(
      '.mat-mdc-paginator-navigation-next',
    )?.click();
    fixture.detectChanges();
    expect(list).toHaveBeenLastCalledWith({ page: 1, size: 20 });
    el.querySelector<HTMLButtonElement>('.actions button')?.click();
    fixture.detectChanges();
    expect(markAllRead).toHaveBeenCalledOnce();
    expect(list).toHaveBeenCalledTimes(3);
    expect(list).toHaveBeenLastCalledWith({ page: 1, size: 20 });
    expect(el.querySelector('li .unread-dot')).toBeNull();
  });

  it('marks a notification with no link read and stays on the inbox', () => {
    list.mockReturnValue(of(page));
    const { el } = render();
    el.querySelector<HTMLButtonElement>('li button')?.click();
    expect(markRead).toHaveBeenCalledWith(notice.id);
    expect(list).toHaveBeenCalledTimes(2);
  });
});
