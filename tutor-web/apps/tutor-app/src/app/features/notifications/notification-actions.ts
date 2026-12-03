import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { Notification, NotificationApi } from '@tutor-web/api';
import { of, Subject, tap } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class NotificationActions {
  private readonly api = inject(NotificationApi);
  private readonly router = inject(Router);
  private readonly changes = new Subject<void>();
  readonly changed = this.changes.asObservable();

  open(notification: Notification) {
    const read =
      notification.readAt === null
        ? this.api
            .markRead(notification.id)
            .pipe(tap(() => this.changes.next()))
        : of(undefined);
    return read.pipe(
      tap(() => {
        if (notification.link) {
          void this.router.navigateByUrl(notification.link);
        }
      }),
    );
  }

  markAllRead() {
    return this.api.markAllRead().pipe(tap(() => this.changes.next()));
  }
}
