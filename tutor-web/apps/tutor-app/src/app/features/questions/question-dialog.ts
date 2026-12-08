import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import {
  Course,
  LessonApi,
  QUESTION_TYPES,
  Question,
  QuestionApi,
  QuestionContent,
  QuestionType,
} from '@tutor-web/api';
import { ErrorBanner, Loading, StatusChip } from '@tutor-web/ui';
import { map, startWith } from 'rxjs';
import { Mutation } from '../shared/mutation';
import { resourceError } from '../shared/resource-error';
import { allPages } from './all-pages';
import { integerRange } from './integer-range';
import { DIFFICULTY_LABELS, TYPE_LABEL } from './question-labels';

type DialogData =
  | { question: Question }
  | { courses: Course[]; courseId: string; topicId: string };
const nonBlank: ValidatorFn = (field) =>
  field.value.trim() ? null : { blank: true };

function distinctOptions(field: AbstractControl) {
  const values = (field.value as string[]).map((value) => value.trim());
  return values.every(Boolean) && new Set(values).size === 4
    ? null
    : { options: true };
}

@Component({
  selector: 'tp-question-dialog',
  imports: [
    ErrorBanner,
    Loading,
    MatButton,
    MatIcon,
    MatIconButton,
    MatDialogActions,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatInput,
    MatLabel,
    ReactiveFormsModule,
    StatusChip,
  ],
  templateUrl: './question-dialog.html',
  styleUrls: ['./questions.scss', './question-dialog.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionDialog {
  private readonly data = inject<DialogData>(MAT_DIALOG_DATA);
  protected readonly ref =
    inject<MatDialogRef<QuestionDialog, Question>>(MatDialogRef);
  private readonly api = inject(QuestionApi);
  private readonly lessonsApi = inject(LessonApi);
  private readonly fields = inject(FormBuilder).nonNullable;
  protected readonly question =
    'question' in this.data ? this.data.question : undefined;
  protected readonly courses = 'courses' in this.data ? this.data.courses : [];
  protected readonly types = QUESTION_TYPES;
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly difficulties = DIFFICULTY_LABELS;
  protected readonly mutation = new Mutation();

  protected readonly form = this.fields.group({
    courseId: [
      'courseId' in this.data ? this.data.courseId : '',
      Validators.required,
    ],
    topicId: [
      'topicId' in this.data ? this.data.topicId : '',
      Validators.required,
    ],
    lessonId: [''],
    type: [this.question?.type ?? ('MCQ' as QuestionType), Validators.required],
    difficulty: [this.question?.difficulty ?? 3, integerRange(1, 5)],
    stem: [
      this.question?.stem ?? '',
      [nonBlank, Validators.minLength(10), Validators.maxLength(2000)],
    ],
    options: this.fields.array(
      Array.from({ length: 4 }, (_, i) =>
        this.fields.control(this.question?.options?.[i] ?? ''),
      ),
      distinctOptions,
    ),
    correctOption: [this.question?.correctOption ?? -1, integerRange(0, 3)],
    referenceAnswer: [this.question?.referenceAnswer ?? ''],
    rubric: this.fields.array(
      this.question?.rubric?.length
        ? this.question.rubric.map(({ criterion, maxPoints }) =>
            this.rubricItem(criterion, maxPoints),
          )
        : [this.rubricItem()],
    ),
  });
  protected readonly rubric = this.form.controls.rubric;
  protected readonly marks = toSignal(
    this.rubric.valueChanges.pipe(
      startWith(this.rubric.value),
      map((rows) =>
        rows.reduce((total, row) => total + (Number(row.maxPoints) || 0), 0),
      ),
    ),
    { requireSync: true },
  );
  protected readonly type = toSignal(this.form.controls.type.valueChanges, {
    initialValue: this.form.controls.type.value,
  });
  private readonly courseId = toSignal(
    this.form.controls.courseId.valueChanges,
    { initialValue: this.form.controls.courseId.value },
  );
  protected readonly topics = computed(
    () => this.courses.find(({ id }) => id === this.courseId())?.topics ?? [],
  );
  protected readonly lessons = rxResource({
    params: () => this.courseId() || undefined,
    stream: ({ params }) =>
      allPages((page) => this.lessonsApi.list(params, page)),
  });
  protected readonly error = resourceError;

  protected changeCourse(): void {
    this.form.controls.topicId.reset('');
    this.form.controls.lessonId.reset('');
    this.mutation.clear();
  }

  protected addCriterion(): void {
    if (this.rubric.length < 6) this.rubric.push(this.rubricItem());
  }

  protected removeCriterion(index: number): void {
    if (this.rubric.length > 1) this.rubric.removeAt(index);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    const controls = this.form.controls;
    const {
      courseId,
      topicId,
      lessonId,
      type,
      difficulty,
      stem,
      options,
      correctOption,
      referenceAnswer,
      rubric,
    } = this.form.getRawValue();
    if (
      controls.stem.invalid ||
      controls.difficulty.invalid ||
      (!this.question && (!courseId || !topicId))
    )
      return;
    const mcq = type === 'MCQ';
    if (
      mcq
        ? controls.options.invalid || controls.correctOption.invalid
        : !referenceAnswer.trim() || controls.rubric.invalid
    )
      return;

    const content: QuestionContent = {
      type,
      difficulty,
      stem,
      options: mcq ? options.map((value) => value.trim()) : null,
      correctOption: mcq ? correctOption : null,
      referenceAnswer: referenceAnswer.trim() || null,
      rubric: mcq ? null : rubric,
    };
    this.mutation.run(
      () =>
        this.question
          ? this.api.edit(this.question.id, content)
          : this.api.create({
              courseId,
              topicId,
              lessonId: lessonId || null,
              ...content,
            }),
      (question) => this.ref.close(question),
    );
  }

  private rubricItem(criterion = '', maxPoints = 1) {
    return this.fields.group({
      criterion: [criterion, nonBlank],
      maxPoints: [maxPoints, integerRange(1, 10)],
    });
  }
}
