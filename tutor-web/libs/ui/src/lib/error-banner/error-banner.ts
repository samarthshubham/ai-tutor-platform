import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { MatButton } from '@angular/material/button';
import { ApiError } from '@tutor-web/api';

@Component({
  selector: 'tp-error-banner',
  imports: [MatButton, MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="error-banner" role="alert">
      <mat-icon aria-hidden="true">error_outline</mat-icon>
      <div>
        @if (title(); as heading) {
          <strong>{{ heading }}</strong>
        }
        <p>{{ error().message }}</p>
        <button matButton="outlined" type="button" (click)="retry.emit()">
          Retry
        </button>
      </div>
    </div>
  `,
  styles: `
    .error-banner {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 16px;
      border-radius: var(--tp-radius-control);
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
      font: var(--mat-sys-body-medium);
    }
    p {
      margin: 0;
    }
    mat-icon {
      flex: 0 0 auto;
    }
    button {
      margin-top: 8px;
      --mat-button-outlined-label-text-color: var(--mat-sys-on-error-container);
      --mat-button-outlined-outline-color: var(--mat-sys-on-error-container);
    }
  `,
})
export class ErrorBanner {
  readonly title = input<string>();
  readonly error = input.required<ApiError>();
  readonly retry = output<void>();
}
