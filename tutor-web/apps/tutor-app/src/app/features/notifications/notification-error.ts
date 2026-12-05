import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import {
  MAT_SNACK_BAR_DATA,
  MatSnackBarAction,
  MatSnackBarActions,
  MatSnackBarLabel,
  MatSnackBarRef,
} from '@angular/material/snack-bar';

@Component({
  selector: 'tp-notification-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButton,
    MatIcon,
    MatSnackBarAction,
    MatSnackBarActions,
    MatSnackBarLabel,
  ],
  template: `
    <div matSnackBarLabel class="message">
      <mat-icon aria-hidden="true">error_outline</mat-icon>
      <span>{{ message }}</span>
    </div>
    <div matSnackBarActions>
      <button
        matButton
        matSnackBarAction
        type="button"
        (click)="snackBar.dismiss()"
      >
        Dismiss
      </button>
    </div>
  `,
  styles: `
    :host,
    .message {
      display: flex;
      align-items: center;
    }
    .message {
      gap: 8px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    mat-icon {
      flex: 0 0 auto;
      color: var(--mat-sys-error-container);
    }
  `,
})
export class NotificationError {
  protected readonly message = inject<string>(MAT_SNACK_BAR_DATA);
  protected readonly snackBar = inject(MatSnackBarRef<NotificationError>);
}
