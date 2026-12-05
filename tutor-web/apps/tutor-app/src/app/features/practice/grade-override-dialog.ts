import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { PracticeApi, PracticeAttempt, PracticeGrade } from '@tutor-web/api';
import { ErrorBanner, Loading } from '@tutor-web/ui';
import { resourceError } from '../shared/resource-error';
import { Mutation } from '../shared/mutation';

@Component({
  selector: 'tp-grade-override-dialog',
  imports: [
    DecimalPipe,
    Loading,
    ReactiveFormsModule,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatInput,
    MatLabel,
    ErrorBanner,
  ],
  template: `
    <h2 mat-dialog-title>Override grade</h2>
    <form [formGroup]="form" (ngSubmit)="save()">
      <mat-dialog-content>
        @if (baseline(); as grade) {
          <p class="description">
            {{ grade.source === 'AI' ? 'Model score' : 'Automatic score' }}
            {{ grade.score | number: '1.0-2' }}. Your grade replaces it for the
            student.
          </p>
        } @else if (history.isLoading()) {
          <tp-loading label="Loading original grade…" />
        } @else if (error(history); as failure) {
          <tp-error-banner [error]="failure" (retry)="history.reload()" />
        }
        <div class="form-fields">
          <mat-form-field appearance="outline">
            <mat-label>Score</mat-label>
            <input
              matInput
              type="number"
              formControlName="score"
              min="0"
              max="100"
              step="0.01"
            />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Feedback</mat-label>
            <textarea
              matInput
              formControlName="feedback"
              rows="4"
              required
            ></textarea>
          </mat-form-field>
        </div>
        @if (mutation.error(); as failure) {
          <tp-error-banner [error]="failure" (retry)="save()" />
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button
          matButton
          type="button"
          mat-dialog-close
          [disabled]="mutation.busy()"
        >
          Cancel
        </button>
        <button
          matButton="filled"
          type="submit"
          [disabled]="form.invalid || mutation.busy()"
        >
          Save grade
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .description {
      margin-block: 0 var(--tp-space-16);
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
    }
    .form-fields {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 2.5fr);
      gap: var(--tp-space-12);
    }
    @media (max-width: 510px) {
      .form-fields {
        grid-template-columns: 1fr;
        gap: 0;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradeOverrideDialog {
  private readonly attempt = inject<PracticeAttempt>(MAT_DIALOG_DATA);
  private readonly ref =
    inject<MatDialogRef<GradeOverrideDialog, PracticeGrade>>(MatDialogRef);
  private readonly api = inject(PracticeApi);
  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly error = resourceError;
  protected readonly history = rxResource({
    params: () =>
      this.attempt.grade?.source === 'HUMAN' && !this.attempt.grades
        ? this.attempt.id
        : undefined,
    stream: ({ params }) => this.api.attempt(params),
  });
  protected readonly baseline = computed(() => {
    const effective = this.attempt.grade;
    if (effective && effective.source !== 'HUMAN') return effective;
    const grades = this.history.hasValue()
      ? this.history.value().grades
      : this.attempt.grades;
    return grades?.reduce<PracticeGrade | undefined>((latest, grade) => {
      if (grade.source === 'HUMAN') return latest;
      return !latest || Date.parse(grade.gradedAt) > Date.parse(latest.gradedAt)
        ? grade
        : latest;
    }, undefined);
  });
  protected readonly mutation = new Mutation();
  protected readonly form = this.fb.group({
    score: [
      this.attempt.grade?.score ?? 0,
      [Validators.required, Validators.min(0), Validators.max(100)],
    ],
    feedback: [
      '',
      (control: AbstractControl<string>) =>
        control.value.trim() ? null : { required: true },
    ],
  });

  protected save(): void {
    if (this.form.invalid) return;
    const { score, feedback } = this.form.getRawValue();
    this.mutation.run(
      () =>
        this.api.override(this.attempt.id, {
          score,
          feedback: feedback.trim(),
        }),
      (grade) => this.ref.close(grade),
    );
  }
}
