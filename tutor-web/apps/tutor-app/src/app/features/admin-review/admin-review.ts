import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatCard } from '@angular/material/card';
import { CourseApi, LessonApi, StaffLesson } from '@tutor-web/api';
import {
  EmptyState,
  ErrorBanner,
  Loading,
  PageHeader,
  StatusChip,
} from '@tutor-web/ui';
import { catchError, forkJoin, map, of } from 'rxjs';
import { LessonActions } from '../lessons/lesson-actions';
import { Pagination } from '../shared/pagination';
import { resourceError } from '../shared/resource-error';

@Component({
  selector: 'tp-admin-review',
  imports: [
    DatePipe,
    EmptyState,
    ErrorBanner,
    Loading,
    PageHeader,
    StatusChip,
    LessonActions,
    MatCard,
    Pagination,
  ],
  templateUrl: './admin-review.html',
  styleUrl: './admin-review.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminReview {
  private readonly api = inject(LessonApi);
  private readonly courses = inject(CourseApi);
  readonly page = signal(0);
  readonly queue = rxResource({
    params: this.page,
    stream: ({ params }) => this.api.reviewQueue(params),
  });
  readonly error = resourceError;

  protected readonly courseDetails = rxResource({
    params: () =>
      this.queue.hasValue() && this.queue.value().content.length
        ? [
            ...new Set(
              this.queue.value().content.map((lesson) => lesson.courseId),
            ),
          ]
        : undefined,
    stream: ({ params: courseIds }) =>
      forkJoin(
        courseIds.map((id) =>
          this.courses.get(id).pipe(
            map((course) => [id, course] as const),
            catchError(() => of([id, null] as const)),
          ),
        ),
      ).pipe(map((entries) => Object.fromEntries(entries))),
  });

  protected topicName(lesson: StaffLesson): string | undefined {
    return this.courseDetails
      .value()
      ?.[lesson.courseId]?.topics.find((topic) => topic.id === lesson.topicId)
      ?.name;
  }

  protected wordCount(markdown: string): number {
    return (
      markdown.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0
    );
  }

  refresh(): void {
    if (this.page() > 0) this.page.set(0);
    else this.queue.reload();
  }
}
