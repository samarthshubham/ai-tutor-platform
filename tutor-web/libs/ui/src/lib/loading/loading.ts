import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatProgressSpinner } from '@angular/material/progress-spinner';

@Component({
  selector: 'tp-loading',
  imports: [MatProgressSpinner],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="loading" role="status">
      @if (variant() === 'skeleton') {
        <div class="skeleton" aria-hidden="true">
          <div class="block"></div>
          <div class="line"></div>
          <div class="line short"></div>
          <div class="block"></div>
          <div class="line"></div>
        </div>
        <span class="cdk-visually-hidden">{{ label() }}</span>
      } @else {
        <mat-progress-spinner
          mode="indeterminate"
          diameter="32"
          aria-hidden="true"
        />
        <span>{{ label() }}</span>
      }
    </div>
  `,
  styles: `
    .loading {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 24px;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
    }
    .skeleton {
      display: grid;
      gap: 12px;
      width: 100%;
    }
    .block,
    .line {
      background: var(--mat-sys-surface-container-high);
    }
    .block {
      min-height: 88px;
      border-radius: var(--tp-radius-control);
    }
    .block:not(:first-child) {
      margin-top: 16px;
    }
    .line {
      height: 14px;
      width: 70%;
      border-radius: var(--tp-radius-chip);
    }
    .short {
      width: 50%;
    }
  `,
})
export class Loading {
  readonly label = input('Loading…');
  readonly variant = input<'spinner' | 'skeleton'>('spinner');
}
