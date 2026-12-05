import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatBadge } from '@angular/material/badge';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { ApiError, Notification, NotificationApi } from '@tutor-web/api';
import { EmptyState, Loading } from '@tutor-web/ui';
import {
  catchError,
  EMPTY,
  filter,
  finalize,
  fromEvent,
  map,
  merge,
  of,
  startWith,
  Subject,
  switchMap,
  timer,
} from 'rxjs';
import { NotificationActions } from './notification-actions';
import { NotificationError } from './notification-error';

@Component({
  selector: 'tp-notification-bell',
  imports: [
    DatePipe,
    EmptyState,
    Loading,
    MatBadge,
    MatIcon,
    MatIconButton,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notification-bell.html',
  styles: `
    .menu-state {
      display: block;
      padding: 8px 16px;
    }
    .bell {
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--mat-sys-corner-medium);
    }
    .bell-icon {
      display: inline-flex;
    }
    .menu-heading {
      display: flex;
      justify-content: space-between;
      padding: 8px 16px 12px;
      font-weight: 700;
    }
    .unread-count {
      padding-inline: 8px;
      border-radius: var(--mat-sys-corner-full);
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
      font: var(--mat-sys-label-medium);
    }
    .notification {
      display: block;
      border-block-start: 1px solid var(--mat-sys-outline-variant);
      padding-block: 8px;
      white-space: normal;
    }
    .notification-row {
      display: grid;
      grid-template-columns: 8px 1fr;
      align-items: baseline;
      gap: 12px;
    }
    .unread-dot {
      width: 8px;
      height: 8px;
      border-radius: var(--mat-sys-corner-full);
      background: var(--mat-sys-primary);
    }
    .unread {
      font-weight: 700;
    }
    .notification-date {
      display: block;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
    .see-all {
      border-block-start: 1px solid var(--mat-sys-outline-variant);
      text-align: center;
      color: var(--mat-sys-primary);
      font-weight: 600;
    }
  `,
})
export class NotificationBell {
  private readonly api = inject(NotificationApi);
  private readonly actions = inject(NotificationActions);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly load = new Subject<void>();
  private readonly count = signal(0);

  protected readonly badge = computed(() =>
    this.count() > 9 ? '9+' : String(this.count()),
  );
  protected readonly hideBadge = computed(() => this.count() === 0);
  protected readonly label = computed(() => {
    const count = this.count();
    return `Notifications, ${count} unread`;
  });
  protected readonly opening = signal(false);
  protected readonly menu = signal<
    | { status: 'loading' }
    | { status: 'error'; error: ApiError }
    | { status: 'ready'; items: Notification[] }
  >({ status: 'loading' });

  constructor() {
    const whileVisible = fromEvent(this.document, 'visibilitychange').pipe(
      startWith(undefined),
      switchMap(() => (this.document.hidden ? EMPTY : timer(0, 60_000))),
    );
    merge(
      whileVisible,
      this.router.events.pipe(
        filter((event) => event instanceof NavigationEnd),
      ),
      this.actions.changed,
    )
      .pipe(
        switchMap(() => this.api.unreadCount().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe(({ count }) => this.count.set(count));

    this.load
      .pipe(
        switchMap(() =>
          this.api.list({ size: 5 }).pipe(
            map((page) => ({ status: 'ready', items: page.content }) as const),
            catchError((error: ApiError) =>
              of({ status: 'error', error } as const),
            ),
            startWith({ status: 'loading' } as const),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.menu.set(state));
  }

  protected loadMenu(): void {
    this.load.next();
  }

  protected open(notification: Notification): void {
    this.opening.set(true);
    this.actions
      .open(notification)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.opening.set(false)),
      )
      .subscribe({
        error: (error: ApiError) =>
          this.snackBar.openFromComponent(NotificationError, {
            data: error.message,
            announcementMessage: error.message,
            duration: 6000,
            horizontalPosition: 'center',
            verticalPosition: 'bottom',
          }),
      });
  }
}
