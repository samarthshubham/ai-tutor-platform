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

const labels: Record<NotificationType, string> = {
  LESSON_PUBLISHED: 'Lesson published',
  PRACTICE_ASSIGNED: 'Practice assigned',
  ATTEMPT_GRADED: 'Answer grade updated',
  SESSION_GRADED: 'Practice graded',
  QUESTIONS_GENERATED: 'Questions generated',
};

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
      padding-block: 16px;
    }
    form,
    fieldset {
      display: grid;
      gap: 12px;
      justify-items: start;
    }
    fieldset {
      border: 0;
      margin: 0;
      padding: 0;
    }
    legend {
      font: var(--mat-sys-title-medium);
      margin-block: 4px 8px;
    }
    .actions {
      display: flex;
      gap: 12px;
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
    label: labels[type],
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
