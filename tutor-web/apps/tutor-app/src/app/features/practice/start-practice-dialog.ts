import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';
import { CourseApi, PracticeApi, PracticeSession } from '@tutor-web/api';
import { EmptyState, ErrorBanner, Loading } from '@tutor-web/ui';
import { allPages } from '../questions/all-pages';
import { integerRange } from '../questions/integer-range';
import { Mutation } from '../shared/mutation';
import { resourceError } from '../shared/resource-error';

@Component({
  selector: 'tp-start-practice-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    MatFormField,
    MatLabel,
    MatInput,
    MatSelect,
    MatOption,
    EmptyState,
    ErrorBanner,
    Loading,
  ],
  templateUrl: './start-practice-dialog.html',
  styleUrl: './practice.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StartPracticeDialog {
  private readonly coursesApi = inject(CourseApi);
  private readonly practice = inject(PracticeApi);
  private readonly dialog =
    inject<MatDialogRef<StartPracticeDialog, PracticeSession>>(MatDialogRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly courses = rxResource({
    stream: () => allPages((page) => this.coursesApi.list(page)),
  });
  protected readonly form = this.fb.group({
    courseId: ['', Validators.required],
    topicId: ['', Validators.required],
    questionCount: [5, integerRange(1, 10)],
  });
  private readonly courseId = toSignal(
    this.form.controls.courseId.valueChanges,
  );
  protected readonly topics = computed(
    () =>
      this.courses.value()?.find(({ id }) => id === this.courseId())?.topics ??
      [],
  );
  protected readonly mutation = new Mutation();
  protected readonly error = resourceError;

  protected start(): void {
    if (this.form.invalid) return;
    this.mutation.run(
      () => this.practice.start({ ...this.form.getRawValue(), mode: 'SELF' }),
      (session) => this.dialog.close(session),
    );
  }
}
