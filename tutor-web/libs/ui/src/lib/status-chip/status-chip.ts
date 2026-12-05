import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { MatChip } from '@angular/material/chips';

export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'error';

@Component({
  selector: 'tp-status-chip',
  imports: [MatChip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-tone]': 'tone()' },
  template: '<mat-chip><ng-content /></mat-chip>',
  styles: `
    :host {
      display: inline-flex;
      --mat-chip-elevated-container-color: var(
        --mat-sys-surface-container-high
      );
      --mat-chip-label-text-color: var(--mat-sys-on-surface-variant);
    }
    :host([data-tone='info']) {
      --mat-chip-elevated-container-color: var(--mat-sys-primary-container);
      --mat-chip-label-text-color: var(--mat-sys-on-primary-container);
    }
    :host([data-tone='success']) {
      --mat-chip-elevated-container-color: var(--mat-sys-tertiary-container);
      --mat-chip-label-text-color: var(--mat-sys-on-tertiary-container);
    }
    :host([data-tone='warning']) {
      --mat-chip-elevated-container-color: var(--mat-sys-secondary-container);
      --mat-chip-label-text-color: var(--mat-sys-on-secondary-container);
    }
    :host([data-tone='error']) {
      --mat-chip-elevated-container-color: var(--mat-sys-error-container);
      --mat-chip-label-text-color: var(--mat-sys-on-error-container);
    }
  `,
})
export class StatusChip {
  readonly tone = input<StatusTone>('neutral');
}
