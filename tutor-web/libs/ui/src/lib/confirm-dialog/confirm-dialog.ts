import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { map } from 'rxjs';

export interface ConfirmDialogData {
  title: string;
  message: string;
  cancelLabel: string;
  confirmLabel: string;
  icon?: string;
}

@Component({
  selector: 'tp-confirm-dialog',
  imports: [
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatIcon,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data.icon) {
      <span class="icon" aria-hidden="true"
        ><mat-icon>{{ data.icon }}</mat-icon></span
      >
    }
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>{{ data.message }}</mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" [mat-dialog-close]="false">
        {{ data.cancelLabel }}
      </button>
      <button
        matButton="filled"
        class="destructive-action"
        type="button"
        [mat-dialog-close]="true"
      >
        {{ data.confirmLabel }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .icon {
      display: grid;
      place-items: center;
      inline-size: 44px;
      block-size: 44px;
      margin: 24px clamp(16px, 6vw, 28px) 0;
      background: var(--mat-sys-error-container);
      border-radius: var(--mat-sys-corner-medium);
      color: var(--mat-sys-on-error-container);
    }
    .icon + h2 {
      padding-top: 16px;
    }
  `,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}

export function confirmDestructiveAction(
  dialog: MatDialog,
  data: ConfirmDialogData,
) {
  return dialog
    .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      data,
      width: '420px',
      maxWidth: 'calc(100vw - 32px)',
      closeOnNavigation: false,
    })
    .afterClosed()
    .pipe(map((result) => result === true));
}
