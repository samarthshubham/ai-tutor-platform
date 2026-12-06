import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { Role } from '@tutor-web/api';
import { StatusTone } from '@tutor-web/ui';

export const ROLE_TONES: Record<Role, StatusTone> = {
  ADMIN: 'error',
  TEACHER: 'info',
  TUTOR: 'warning',
  STUDENT: 'success',
  PARENT: 'neutral',
};

@Component({
  selector: 'tp-user-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[attr.data-tone]': 'tone()' },
  template: '{{ initials() }}',
  styles: `
    :host {
      display: inline-grid;
      flex: none;
      place-items: center;
      inline-size: 32px;
      block-size: 32px;
      border-radius: 50%;
      font: var(--mat-sys-label-small);
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface-variant);
    }

    :host([data-tone='error']) {
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }

    :host([data-tone='info']) {
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }

    :host([data-tone='warning']) {
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
    }

    :host([data-tone='success']) {
      background: var(--mat-sys-tertiary-container);
      color: var(--mat-sys-on-tertiary-container);
    }
  `,
})
export class UserAvatar {
  readonly name = input.required<string>();
  readonly role = input.required<Role>();
  protected readonly tone = computed(() => ROLE_TONES[this.role()]);
  protected readonly initials = computed(() =>
    this.name()
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => Array.from(part)[0] ?? '')
      .join('')
      .toLocaleUpperCase(),
  );
}
