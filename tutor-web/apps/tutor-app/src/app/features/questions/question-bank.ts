import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { RouterLink } from '@angular/router';
import {
  Course,
  CourseApi,
  QUESTION_STATUSES,
  QUESTION_TYPES,
  Question,
  QuestionApi,
  QuestionFilters,
  QuestionSource,
  QuestionStatus,
} from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { EmptyState, ErrorBanner, Loading, PageHeader } from '@tutor-web/ui';
import { forkJoin, map } from 'rxjs';
import { Pagination } from '../shared/pagination';
import { resourceError } from '../shared/resource-error';
import { allPages } from './all-pages';
import { QuestionCard } from './question-card';
import { QuestionDialog } from './question-dialog';
import { SOURCE_LABEL, STATUS_LABEL, TYPE_LABEL } from './question-labels';

@Component({
  selector: 'tp-question-bank',
  imports: [
    EmptyState,
    ErrorBanner,
    Loading,
    PageHeader,
    MatButton,
    MatFormField,
    MatIcon,
    MatLabel,
    MatInput,
    Pagination,
    QuestionCard,
    RouterLink,
  ],
  templateUrl: './question-bank.html',
  styleUrls: ['./questions.scss', './question-bank.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionBank {
  private readonly api = inject(QuestionApi);
  private readonly courseApi = inject(CourseApi);
  private readonly dialogs = inject(MatDialog);
  private readonly auth = inject(AuthService);
  protected readonly teacher = computed(() => this.auth.role() === 'TEACHER');
  protected readonly filters = signal<QuestionFilters>({ page: 0 });
  protected readonly statuses = QUESTION_STATUSES;
  protected readonly types = QUESTION_TYPES;
  protected readonly sources: QuestionSource[] = ['AI', 'MANUAL'];
  protected readonly pillLabel: Record<QuestionStatus, string> = {
    ...STATUS_LABEL,
    DRAFT: 'Needs review',
  };
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly sourceLabel = SOURCE_LABEL;
  protected readonly error = resourceError;

  protected readonly courses = rxResource({
    stream: () => allPages((page) => this.courseApi.list(page)),
  });
  protected readonly writableCourses = computed(() =>
    this.teacher() && this.courses.hasValue()
      ? this.courses.value().filter(({ status }) => status === 'ACTIVE')
      : [],
  );
  protected readonly writableCourseIds = computed(
    () => new Set(this.writableCourses().map(({ id }) => id)),
  );
  protected readonly topics = computed(() =>
    this.courses.hasValue()
      ? (this.courses
          .value()
          .find((course) => course.id === this.filters().courseId)?.topics ??
        [])
      : [],
  );
  protected readonly bank = rxResource({
    params: this.filters,
    stream: ({ params }) =>
      forkJoin({
        page: this.api.list(params),
        counts: forkJoin(
          this.statuses.map((status) =>
            this.api
              .list({ ...params, status, page: 0, size: 1 })
              .pipe(map((response) => response.totalElements)),
          ),
        ),
      }),
  });

  constructor() {
    effect(() => {
      if (!this.bank.hasValue() || this.bank.isLoading()) return;
      const { page } = this.bank.value();
      if (page.page >= page.totalPages && page.page > 0) {
        this.navigate(Math.max(0, page.totalPages - 1));
      }
    });
  }

  protected filterCourse(courseId: string): void {
    this.filters.update((filters) => ({
      ...filters,
      courseId,
      topicId: '',
      page: 0,
    }));
  }

  protected filter(
    key: 'topicId' | 'status' | 'type' | 'source',
    value: string,
  ): void {
    this.filters.update((filters) => ({ ...filters, [key]: value, page: 0 }));
  }

  protected navigate(page: number): void {
    this.filters.update((filters) => ({ ...filters, page }));
  }

  protected newQuestion(): void {
    const { courseId = '', topicId = '' } = this.filters();
    const canUseFilter = this.writableCourseIds().has(courseId);
    this.dialogs
      .open<
        QuestionDialog,
        { courses: Course[]; courseId: string; topicId: string },
        Question
      >(QuestionDialog, {
        width: '40rem',
        maxWidth: '95vw',
        data: {
          courses: this.writableCourses(),
          courseId: canUseFilter ? courseId : '',
          topicId: canUseFilter ? topicId : '',
        },
      })
      .afterClosed()
      .subscribe((value) => {
        if (value) this.bank.reload();
      });
  }

  protected changed(question: Question): void {
    if (this.bank.hasValue()) {
      this.bank.update(({ page, counts }) => ({
        page: {
          ...page,
          content: page.content.map((current) =>
            current.id === question.id ? question : current,
          ),
        },
        counts,
      }));
    }
    this.bank.reload();
  }
}
