import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  FormRecord,
  ReactiveFormsModule,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import {
  ApiError,
  NotificationApi,
  NotificationPreferences,
  NotificationType,
  Role,
} from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { ErrorBanner, Loading } from '@tutor-web/ui';
import { finalize } from 'rxjs';
import { notificationTypes } from './notification-types';

const typesByRole: Record<Role, NotificationType[]> = {
  ADMIN: [],
  TEACHER: ['QUESTIONS_GENERATED'],
  TUTOR: ['SESSION_GRADED'],
  STUDENT: [
    'LESSON_PUBLISHED',
    'PRACTICE_ASSIGNED',
    'ATTEMPT_GRADED',
    'SESSION_GRADED',
  ],
  PARENT: ['SESSION_GRADED'],
};

@Component({
  selector: 'tp-notification-preferences',
  imports: [
    ErrorBanner,
    Loading,
    MatButton,
    MatCheckbox,
    MatSlideToggle,
    ReactiveFormsModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notification-preferences.html',
  styles: `
    :host {
      display: block;
      padding: var(--tp-space-20);
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--tp-radius-card);
      background: var(--mat-sys-surface);
    }
    h2 {
      margin: 0 0 var(--tp-space-16);
      font: var(--mat-sys-title-medium);
    }
    tp-error-banner {
      display: block;
      margin-block-end: var(--tp-space-16);
    }
    form {
      display: grid;
      gap: var(--tp-space-16);
    }
    .email-option {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--tp-space-12);
      font: var(--mat-sys-body-medium);
    }
    .email-option p {
      margin: var(--tp-space-4) 0 0;
      color: var(--mat-sys-on-surface-variant);
    }
    fieldset {
      display: grid;
      justify-items: start;
      border: 0;
      border-block-start: 1px solid var(--mat-sys-outline-variant);
      margin: 0;
      padding: var(--tp-space-8) 0 0;
      min-inline-size: 0;
    }
    legend {
      padding: 0 var(--tp-space-8) 0 0;
      font: var(--mat-sys-label-large);
      text-transform: uppercase;
      color: var(--mat-sys-on-surface-variant);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--tp-space-12);
      align-items: center;
    }
  `,
})
export class NotificationPreferencesPage {
  private readonly api = inject(NotificationApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly role = inject(AuthService).role();
  private readonly types = this.role ? typesByRole[this.role] : [];
  private hiddenMutedTypes: NotificationType[] = [];
  protected readonly options = this.types.map((type) => ({
    type,
    label: notificationTypes[type].label,
  }));
  protected readonly ready = signal(false);
  protected readonly pending = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly saved = signal(false);
  protected readonly form = new FormGroup({
    emailEnabled: new FormControl(true, { nonNullable: true }),
    muted: new FormRecord<FormControl<boolean>>(
      Object.fromEntries(
        this.types.map((type) => [
          type,
          new FormControl(false, { nonNullable: true }),
        ]),
      ),
    ),
  });

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.saved.set(false));
    this.load();
  }

  protected load(): void {
    this.error.set(null);
    this.api
      .preferences()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (value) => {
          this.apply(value);
          this.ready.set(true);
        },
        error: (error: ApiError) => this.error.set(error),
      });
  }

  protected save(): void {
    if (this.pending()) {
      return;
    }
    const { emailEnabled, muted } = this.form.getRawValue();
    const mutedTypes = [
      ...this.hiddenMutedTypes,
      ...this.types.filter((type) => muted[type]),
    ];
    this.form.disable({ emitEvent: false });
    this.pending.set(true);
    this.error.set(null);
    this.saved.set(false);
    this.api
      .savePreferences({ emailEnabled, mutedTypes })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.form.enable({ emitEvent: false });
          this.pending.set(false);
        }),
      )
      .subscribe({
        next: (value) => {
          this.apply(value);
          this.saved.set(true);
        },
        error: (error: ApiError) => this.error.set(error),
      });
  }

  private apply(value: NotificationPreferences): void {
    this.hiddenMutedTypes = value.mutedTypes.filter(
      (type) => !this.types.includes(type),
    );
    this.form.reset(
      {
        emailEnabled: value.emailEnabled,
        muted: Object.fromEntries(
          this.types.map((type) => [type, value.mutedTypes.includes(type)]),
        ),
      },
      { emitEvent: false },
    );
  }
}
