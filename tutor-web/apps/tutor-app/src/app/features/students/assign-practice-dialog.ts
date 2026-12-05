import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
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
import { MatOption, MatSelect } from '@angular/material/select';
import {
  Course,
  PracticeApi,
  PracticeSession,
  QuestionApi,
} from '@tutor-web/api';
import { EmptyState, ErrorBanner, Loading } from '@tutor-web/ui';
import { Markdown } from '../lessons/markdown';
import { allPages } from '../questions/all-pages';
import { DIFFICULTY_LABELS, TYPE_LABEL } from '../questions/question-labels';
import { Mutation } from '../shared/mutation';
import { resourceError } from '../shared/resource-error';

export interface AssignPracticeData {
  studentId: string;
  studentName: string;
  courses: Course[];
  courseId: string;
}

@Component({
  selector: 'tp-assign-practice-dialog',
  imports: [
    EmptyState,
    ErrorBanner,
    Loading,
    Markdown,
    MatButton,
    MatCheckbox,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatInput,
    MatLabel,
    MatOption,
    MatSelect,
    ReactiveFormsModule,
  ],
  templateUrl: './assign-practice-dialog.html',
  styleUrl: './assign-practice-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssignPracticeDialog {
  protected readonly data = inject<AssignPracticeData>(MAT_DIALOG_DATA);
  private readonly dialog =
    inject<MatDialogRef<AssignPracticeDialog, PracticeSession>>(MatDialogRef);
  private readonly practice = inject(PracticeApi);
  private readonly api = inject(QuestionApi);
  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly form = this.fb.group({
    courseId: [this.data.courseId, Validators.required],
    topicId: [''],
    title: ['', [Validators.required, Validators.maxLength(200)]],
    dueAt: [''],
    questionIds: this.fb.control<string[]>([], Validators.required),
  });
  protected readonly courseId = toSignal(
    this.form.controls.courseId.valueChanges,
    {
      initialValue: this.form.controls.courseId.value,
    },
  );
  protected readonly topics = computed(
    () =>
      this.data.courses.find(({ id }) => id === this.courseId())?.topics ?? [],
  );
  protected readonly topicNames = computed(
    () => new Map(this.topics().map(({ id, name }) => [id, name])),
  );
  protected readonly types = TYPE_LABEL;
  protected readonly difficulties = DIFFICULTY_LABELS;
  private readonly topicId = toSignal(this.form.controls.topicId.valueChanges, {
    initialValue: '',
  });
  protected readonly questions = rxResource({
    params: () => ({ courseId: this.courseId(), topicId: this.topicId() }),
    stream: ({ params }) =>
      allPages((page) =>
        this.api.list({
          ...params,
          topicId: params.topicId || undefined,
          page,
          status: 'APPROVED',
        }),
      ),
  });
  protected readonly mutation = new Mutation();
  protected readonly error = resourceError;

  protected changeCourse(): void {
    this.form.controls.topicId.reset();
    this.form.controls.questionIds.setValue([]);
    this.mutation.clear();
  }

  protected selectQuestion(questionId: string, checked: boolean): void {
    const control = this.form.controls.questionIds;
    control.setValue(
      checked
        ? [...control.value, questionId]
        : control.value.filter((id) => id !== questionId),
    );
  }

  protected assign(): void {
    if (this.form.invalid) return;
    const { courseId, title, questionIds, dueAt } = this.form.getRawValue();
    if (!title.trim()) return;
    const due = new Date(dueAt);
    if (dueAt && Number.isNaN(due.valueOf())) {
      this.form.controls.dueAt.setErrors({ date: true });
      return;
    }
    this.mutation.run(
      () =>
        this.practice.assign({
          studentId: this.data.studentId,
          courseId,
          title: title.trim(),
          questionIds,
          dueAt: dueAt ? due.toISOString() : null,
        }),
      (session) => this.dialog.close(session),
    );
  }
}
