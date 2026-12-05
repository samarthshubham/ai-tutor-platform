import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { Notification, NotificationApi } from '@tutor-web/api';
import { of, Subject, throwError } from 'rxjs';
import { assert } from 'vitest';
import { NotificationActions } from './notification-actions';
import { NotificationBell } from './notification-bell';

describe('NotificationBell', () => {
  let fixture: ComponentFixture<NotificationBell>;
  let hidden: boolean;
  let count: number;
  const unreadCount = vi.fn(() => of({ count }));
  const list = vi.fn();
  const markRead = vi.fn(() => of(undefined));
  const routeEvents = new Subject<NavigationEnd>();
  const notice: Notification = {
    id: 'notice-1',
    type: 'LESSON_PUBLISHED',
    title: 'A new optics lesson',
    body: 'The lesson is now available.',
    link: '/lessons/lesson-1',
    readAt: null,
    createdAt: '2026-09-07T00:00:00Z',
  };

  beforeEach(() => {
    count = 0;
    hidden = false;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    unreadCount.mockClear();
    list.mockReset();
    markRead.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: NotificationApi, useValue: { list, unreadCount, markRead } },
      ],
    });
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'events', 'get').mockReturnValue(routeEvents);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function render() {
    fixture = TestBed.createComponent(NotificationBell);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('button') as HTMLButtonElement;
  }

  it('hides a zero badge, caps a visible badge and keeps the exact accessible count', () => {
    vi.useFakeTimers();
    const bell = render();
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(bell.getAttribute('aria-label')).toBe('Notifications, 0 unread');
    expect(bell.querySelector('.mat-badge-hidden')).not.toBeNull();

    count = 12;
    routeEvents.next(new NavigationEnd(1, '/', '/practice'));
    fixture.detectChanges();
    expect(bell.getAttribute('aria-label')).toBe('Notifications, 12 unread');
    expect(bell.querySelector('.mat-badge-content')?.textContent?.trim()).toBe(
      '9+',
    );
  });

  it('refreshes at 60 seconds, pauses while hidden and resumes immediately', () => {
    vi.useFakeTimers();
    render();
    vi.advanceTimersByTime(1);
    expect(unreadCount).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(unreadCount).toHaveBeenCalledTimes(2);
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(120_000);
    expect(unreadCount).toHaveBeenCalledTimes(2);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(1);
    expect(unreadCount).toHaveBeenCalledTimes(3);
    fixture.destroy();
    vi.advanceTimersByTime(60_000);
    expect(unreadCount).toHaveBeenCalledTimes(3);
  });

  it('opens the five newest notifications and marks a selection read before navigating', async () => {
    list.mockReturnValue(of({ content: [notice] }));
    count = 1;
    const bell = render();
    bell.click();
    await fixture.whenStable();
    expect(list).toHaveBeenCalledWith({ size: 5 });
    const menu = document.querySelector('[role="menu"]');
    expect(menu).not.toBeNull();
    expect(
      menu?.querySelector<HTMLAnchorElement>('a')?.getAttribute('href'),
    ).toBe('/notifications');
    expect(menu?.querySelector('button')?.textContent).toContain(notice.title);
    count = 0;
    menu?.querySelector<HTMLButtonElement>('button')?.click();
    await fixture.whenStable();
    expect(markRead).toHaveBeenCalledWith(notice.id);
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith(
      notice.link,
    );
    expect(bell.getAttribute('aria-label')).toBe('Notifications, 0 unread');
  });

  it('shows a menu error and retries the five-item request', async () => {
    list
      .mockReturnValueOnce(throwError(() => ({ message: 'Inbox unavailable' })))
      .mockReturnValueOnce(of({ content: [] }));
    render().click();
    await fixture.whenStable();
    const menu = document.querySelector('[role="menu"]');
    expect(menu).not.toBeNull();
    expect(menu?.querySelector('[role="alert"]')?.textContent).toContain(
      'Inbox unavailable',
    );
    menu?.querySelector<HTMLButtonElement>('button')?.click();
    await fixture.whenStable();
    expect(menu?.textContent).toContain('No notifications');
  });

  it('shows a dismissible error when a notification cannot be opened', async () => {
    const message = "Couldn't open that notification.";
    list.mockReturnValue(of({ content: [notice] }));
    markRead.mockReturnValueOnce(throwError(() => ({ message })));
    render().click();
    await fixture.whenStable();
    document.querySelector<HTMLButtonElement>('[role="menu"] button')?.click();
    await fixture.whenStable();

    const snackbar = document.querySelector('tp-notification-error');
    expect(snackbar?.textContent).toContain(message);
    const dismiss = snackbar?.querySelector('button');
    expect(dismiss?.textContent?.trim()).toBe('Dismiss');
    dismiss?.click();

    await vi.waitFor(() =>
      expect(document.querySelector('tp-notification-error')).toBeNull(),
    );
    expect(TestBed.inject(Router).navigateByUrl).not.toHaveBeenCalled();
  });

  it('returns focus to the bell on Escape', async () => {
    list.mockReturnValue(of({ content: [] }));
    const bell = render();
    bell.click();
    await fixture.whenStable();
    const item = document.querySelector<HTMLElement>('[role="menuitem"]');
    assert(item);
    item.focus();
    item.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        keyCode: 27,
        bubbles: true,
      }),
    );
    await vi.waitFor(() => {
      expect(document.querySelector('[role="menu"]')).toBeNull();
      expect(document.activeElement).toBe(bell);
    });
  });

  it('opens a previously read notification without making another write', () => {
    const actions = TestBed.inject(NotificationActions);
    actions.open({ ...notice, readAt: notice.createdAt }).subscribe();
    expect(markRead).not.toHaveBeenCalled();
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith(
      notice.link,
    );
  });
});
