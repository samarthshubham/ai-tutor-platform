import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { MatButton } from '@angular/material/button';

@Component({
  selector: 'tp-empty-state',
  imports: [MatButton, MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="empty-state" [attr.aria-label]="title()">
      @if (icon(); as symbol) {
        <mat-icon aria-hidden="true" class="symbol">{{ symbol }}</mat-icon>
      }
      <h2>{{ title() }}</h2>
      <p>{{ message() }}</p>
      @if (actionLabel(); as actionLabel) {
        <button matButton="filled" type="button" (click)="action.emit()">
          {{ actionLabel }}
        </button>
      }
    </section>
  `,
  styles: `
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 48px 24px;
      text-align: center;
      color: var(--mat-sys-on-surface-variant);
    }
    .symbol {
      display: grid;
      place-items: center;
      width: 72px;
      height: 72px;
      font-size: 32px;
      border-radius: var(--tp-radius-dialog);
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }
    h2 {
      margin: 0;
      font: var(--mat-sys-title-large);
      color: var(--mat-sys-on-surface);
    }
    p {
      max-inline-size: 34ch;
      margin: 0;
      font: var(--mat-sys-body-medium);
    }
  `,
})
export class EmptyState {
  readonly icon = input<string | null>('inbox');
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly actionLabel = input<string>();
  readonly action = output<void>();
}
