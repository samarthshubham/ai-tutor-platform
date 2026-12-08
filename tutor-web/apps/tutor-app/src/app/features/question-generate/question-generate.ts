import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatSlider, MatSliderThumb } from '@angular/material/slider';
import { RouterLink } from '@angular/router';
import {
  ContentApi,
  CourseApi,
  LessonApi,
  QUESTION_TYPES,
  Question,
  QuestionApi,
  QuestionGenerationJob,
  QuestionType,
  StaffLesson,
} from '@tutor-web/api';
import { EmptyState, ErrorBanner, Loading, PageHeader } from '@tutor-web/ui';
import { map } from 'rxjs';
import { allPages } from '../questions/all-pages';
import { integerRange } from '../questions/integer-range';
import { QuestionCard } from '../questions/question-card';
import { DIFFICULTY_LABELS, TYPE_LABEL } from '../questions/question-labels';
import { Mutation } from '../shared/mutation';
import { resourceError } from '../shared/resource-error';
import { jobActive, pollJob } from './job-polling';

@Component({
  selector: 'tp-question-generate',
  imports: [
    DatePipe,
    EmptyState,
    ErrorBanner,
    Loading,
    PageHeader,
    MatButton,
    MatError,
    MatFormField,
    MatIcon,
    MatLabel,
    MatInput,
    MatSlider,
    MatSliderThumb,
    QuestionCard,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './question-generate.html',
  styleUrls: ['../questions/questions.scss', './question-generate.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionGenerate {
  private readonly api = inject(QuestionApi);
  private readonly courseApi = inject(CourseApi);
  private readonly lessonApi = inject(LessonApi);
  private readonly contentApi = inject(ContentApi);
  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly form = this.fb.group({
    courseId: ['', Validators.required],
    lessonId: ['', Validators.required],
    topicId: ['', Validators.required],
    type: ['MCQ' as QuestionType, Validators.required],
    difficulty: [3, integerRange(1, 5)],
    count: [5, integerRange(1, 10)],
  });
  private readonly courseId = toSignal(
    this.form.controls.courseId.valueChanges,
    { initialValue: '' },
  );
  private readonly lessonId = toSignal(
    this.form.controls.lessonId.valueChanges,
    { initialValue: '' },
  );
  private readonly difficulty = toSignal(
    this.form.controls.difficulty.valueChanges,
    { initialValue: 3 },
  );
  protected readonly difficultyLabel = computed(
    () => DIFFICULTY_LABELS[this.difficulty() - 1],
  );
  protected readonly types = QUESTION_TYPES;
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly error = resourceError;
  protected readonly request = new Mutation();
  private readonly statusRequest = new Mutation();

  protected readonly courses = rxResource({
    stream: () =>
      allPages((page) => this.courseApi.list(page)).pipe(
        map((courses) => courses.filter(({ status }) => status === 'ACTIVE')),
      ),
  });
  protected readonly lessons = rxResource({
    params: () => this.courseId() || undefined,
    stream: ({ params }) =>
      allPages((page) => this.lessonApi.list(params, page)).pipe(
        map((lessons) =>
          lessons.filter(
            (lesson): lesson is StaffLesson =>
              'status' in lesson &&
              lesson.publishedVersion !== null &&
              lesson.status !== 'ARCHIVED',
          ),
        ),
      ),
  });
  protected readonly topics = computed(() =>
    this.courses.hasValue()
      ? (this.courses.value().find(({ id }) => id === this.courseId())
          ?.topics ?? [])
      : [],
  );
  protected readonly index = rxResource({
    params: () => this.lessonId() || undefined,
    stream: ({ params }) => this.contentApi.indexStatus(params),
  });
  protected readonly indexed = computed(() => {
    if (!this.index.hasValue() || !this.lessons.hasValue()) return false;
    const { lessonId, status, version } = this.index.value();
    return (
      status === 'INDEXED' &&
      this.lessons
        .value()
        .some(
          (lesson) =>
            lesson.id === lessonId &&
            lesson.id === this.lessonId() &&
            lesson.publishedVersion === version,
        )
    );
  });

  private readonly started = signal<QuestionGenerationJob | undefined>(
    undefined,
  );
  private readonly refreshed = signal<QuestionGenerationJob | undefined>(
    undefined,
  );
  private readonly polling = rxResource({
    params: this.started,
    stream: ({ params }) => pollJob(params, (id) => this.api.job(id)),
  });
  protected readonly job = computed(() => {
    const refreshed = this.refreshed();
    if (refreshed) return refreshed;
    const current = this.polling.hasValue() ? this.polling.value() : undefined;
    return current ?? this.started();
  });
  protected readonly manualCheckNeeded = computed(
    () =>
      !!this.refreshed() ||
      (this.polling.hasValue() && this.polling.value() === null),
  );
  protected readonly active = computed(() => {
    const job = this.job();
    return !!job && jobActive(job);
  });
  protected readonly statusError = computed(
    () =>
      this.statusRequest.error() ??
      (this.refreshed() ? undefined : resourceError(this.polling)),
  );
  protected readonly results = rxResource({
    params: () => {
      const job = this.job();
      return job?.status === 'DONE' && job.createdCount > 0
        ? job.id
        : undefined;
    },
    stream: ({ params }) => this.api.list({ generationJobId: params }),
  });
  private readonly updatedQuestions = signal<Record<string, Question>>({});
  protected readonly questions = computed(() =>
    this.results.hasValue()
      ? this.results
          .value()
          .content.map(
            (question) => this.updatedQuestions()[question.id] ?? question,
          )
      : [],
  );

  protected changeCourse(): void {
    this.form.controls.lessonId.reset('');
    this.form.controls.topicId.reset('');
  }

  protected changeLesson(): void {
    const current = this.lessonId();
    if (!this.lessons.hasValue()) return;
    const lesson = this.lessons.value().find(({ id }) => id === current);
    if (lesson) this.form.controls.topicId.setValue(lesson.topicId);
  }

  protected start(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || !this.indexed() || this.active()) return;
    const { lessonId, topicId, type, difficulty, count } =
      this.form.getRawValue();
    this.request.run(
      () => this.api.start({ lessonId, topicId, type, difficulty, count }),
      (job) => {
        this.updatedQuestions.set({});
        this.refreshed.set(undefined);
        this.statusRequest.clear();
        this.started.set(job);
      },
    );
  }

  protected checkStatus(): void {
    const id = this.started()?.id;
    if (id)
      this.statusRequest.run(
        () => this.api.job(id),
        (job) => this.refreshed.set(job),
      );
  }

  protected changed(question: Question): void {
    this.updatedQuestions.update((current) => ({
      ...current,
      [question.id]: question,
    }));
  }
}
