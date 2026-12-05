import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatPaginator } from '@angular/material/paginator';
import { ApiError, Notification, NotificationApi, Page } from '@tutor-web/api';
import { EmptyState, ErrorBanner, Loading, StatusChip } from '@tutor-web/ui';
import {
  catchError,
  finalize,
  map,
  merge,
  of,
  startWith,
  Subject,
  switchMap,
} from 'rxjs';
import { NotificationActions } from './notification-actions';
import { notificationTypes } from './notification-types';

@Component({
  selector: 'tp-notification-inbox',
  imports: [
    DatePipe,
    EmptyState,
    ErrorBanner,
    Loading,
    MatButton,
    MatIcon,
    MatPaginator,
    StatusChip,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notification-inbox.html',
  styleUrl: './notification-inbox.scss',
})
export class NotificationInbox {
  private readonly api = inject(NotificationApi);
  private readonly actions = inject(NotificationActions);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pages = new Subject<number>();
  private page = 0;
  protected readonly types = notificationTypes;
  protected readonly unreadCount = toSignal(
    this.actions.changed.pipe(
      startWith(undefined),
      switchMap(() =>
        this.api.unreadCount().pipe(
          map(({ count }) => count),
          catchError(() => of(null)),
        ),
      ),
    ),
  );
  protected readonly pageSize = 20;
  protected readonly busy = signal(false);
  protected readonly actionError = signal<ApiError | null>(null);
  protected readonly state = signal<
    | { status: 'loading' }
    | { status: 'error'; error: ApiError }
    | { status: 'ready'; data: Page<Notification> }
  >({ status: 'loading' });
  protected retryAction = () => this.markAllRead();

  constructor() {
    merge(this.pages, this.actions.changed.pipe(map(() => this.page)))
      .pipe(
        startWith(0),
        switchMap((page) =>
          this.api.list({ page, size: this.pageSize }).pipe(
            map((data) => ({ status: 'ready', data }) as const),
            catchError((error: ApiError) =>
              of({ status: 'error', error } as const),
            ),
            startWith({ status: 'loading' } as const),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.state.set(state));
  }

  protected load(page = this.page): void {
    this.page = page;
    this.pages.next(page);
  }

  protected markAllRead(): void {
    this.mutate(null);
  }

  protected open(notification: Notification): void {
    this.mutate(notification);
  }

  private mutate(notification: Notification | null): void {
    this.retryAction = () => this.mutate(notification);
    this.actionError.set(null);
    this.busy.set(true);
    const action = notification
      ? this.actions.open(notification)
      : this.actions.markAllRead();
    action
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        error: (error: ApiError) => this.actionError.set(error),
      });
  }
}
