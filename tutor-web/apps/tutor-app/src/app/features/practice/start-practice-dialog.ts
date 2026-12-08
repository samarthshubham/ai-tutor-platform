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
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';
import { Router } from '@angular/router';
import { CourseApi, PracticeApi, PracticeSession } from '@tutor-web/api';
import { EmptyState, ErrorBanner, Loading } from '@tutor-web/ui';
import { allPages } from '../questions/all-pages';
import { integerRange } from '../questions/integer-range';
import { Mutation } from '../shared/mutation';
import { resourceError } from '../shared/resource-error';

export function openStartPractice(dialog: MatDialog, router: Router): void {
  dialog
    .open(StartPracticeDialog, { width: '520px', disableClose: true })
    .afterClosed()
    .subscribe((session?: PracticeSession) => {
      if (session) void router.navigate(['/practice', session.id]);
    });
}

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
  styleUrl: './start-practice-dialog.scss',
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
    mode: this.fb.control<'SELF' | 'ADAPTIVE'>('SELF'),
    topicId: ['', Validators.required],
    questionCount: [5, integerRange(1, 10)],
  });
  protected readonly mode = toSignal(this.form.controls.mode.valueChanges, {
    initialValue: this.form.controls.mode.value,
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

  protected setMode(mode: 'SELF' | 'ADAPTIVE'): void {
    if (mode === 'ADAPTIVE') {
      this.form.controls.topicId.disable();
    } else {
      this.form.controls.topicId.enable();
    }
  }

  protected start(): void {
    if (this.form.invalid) return;
    const { courseId, topicId, mode, questionCount } = this.form.getRawValue();
    this.mutation.run(
      () =>
        this.practice.start(
          mode === 'ADAPTIVE'
            ? { courseId, mode, questionCount }
            : { courseId, topicId, mode, questionCount },
        ),
      (session) => this.dialog.close(session),
    );
  }
}
