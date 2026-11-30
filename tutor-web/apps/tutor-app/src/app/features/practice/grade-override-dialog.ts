import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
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
import { ErrorBanner } from '@tutor-web/ui';
import { Mutation } from '../shared/mutation';

@Component({
  selector: 'tp-grade-override-dialog',
  imports: [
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
        <div class="form-fields">
          <mat-form-field>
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
          <mat-form-field>
            <mat-label>Feedback</mat-label>
            <textarea
              matInput
              formControlName="feedback"
              rows="4"
              required
            ></textarea>
          </mat-form-field>
          @if (mutation.error(); as failure) {
            <tp-error-banner [error]="failure" (retry)="save()" />
          }
        </div>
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
  styleUrl: './practice.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradeOverrideDialog {
  private readonly attempt = inject<PracticeAttempt>(MAT_DIALOG_DATA);
  private readonly ref =
    inject<MatDialogRef<GradeOverrideDialog, PracticeGrade>>(MatDialogRef);
  private readonly api = inject(PracticeApi);
  private readonly fb = inject(FormBuilder).nonNullable;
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
