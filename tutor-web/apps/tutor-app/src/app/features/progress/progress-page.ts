import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { CourseApi, PracticeApi, ProgressApi } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { EmptyState, ErrorBanner, Loading, PageHeader } from '@tutor-web/ui';
import { forkJoin } from 'rxjs';
import { allPages } from '../questions/all-pages';
import { Mutation } from '../shared/mutation';
import { resourceError } from '../shared/resource-error';
import { CoursePicker } from './course-picker';
import { ProgressSummary } from './progress-summary';

@Component({
  selector: 'tp-progress-page',
  imports: [
    CoursePicker,
    EmptyState,
    ErrorBanner,
    Loading,
    PageHeader,
    ProgressSummary,
  ],
  template: `
    <tp-page-header
      title="Progress"
      subtitle="How your mastery is growing in each course."
    >
      @if (courses.hasValue() && courseId(); as id) {
        <tp-progress-course-picker
          [courses]="courses.value()"
          [courseId]="id"
          (courseIdChange)="selectCourse($event)"
        />
      }
    </tp-page-header>
    @if (courses.isLoading()) {
      <tp-loading variant="skeleton" />
    } @else if (error(courses); as failure) {
      <tp-error-banner [error]="failure" (retry)="courses.reload()" />
    } @else if (courses.hasValue()) {
      @if (courseId(); as id) {
        @if (summary.isLoading()) {
          <tp-loading variant="skeleton" label="Loading progress…" />
        } @else if (error(summary); as failure) {
          <tp-error-banner [error]="failure" (retry)="summary.reload()" />
        } @else if (summary.hasValue()) {
          @if (starting.error(); as failure) {
            <tp-error-banner [error]="failure" (retry)="starting.retry()" />
          }
          <tp-progress-summary
            [progress]="summary.value().progress"
            [mastery]="summary.value().mastery"
            [sessions]="summary.value().sessions"
            [student]="true"
            [starting]="starting.busy()"
            (practise)="practise(id, $event)"
          />
        }
      } @else {
        <tp-empty-state
          title="No enrolled courses"
          message="Course progress appears after you enroll."
        />
      }
    }
  `,
  styles:
    ':host { display: block; max-inline-size: 1180px; margin-inline: auto; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProgressPage {
  private readonly courseApi = inject(CourseApi);
  private readonly practiceApi = inject(PracticeApi);
  private readonly progressApi = inject(ProgressApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly selection = signal<string | undefined>(undefined);
  protected readonly starting = new Mutation();
  protected readonly error = resourceError;
  protected readonly courses = rxResource({
    stream: () => allPages((page) => this.courseApi.list(page)),
  });
  protected readonly courseId = computed(
    () =>
      this.selection() ??
      (this.courses.hasValue() ? this.courses.value()[0]?.id : undefined),
  );
  protected readonly summary = rxResource({
    params: () => {
      const courseId = this.courseId();
      const studentId = this.auth.user()?.id;
      return courseId && studentId ? { courseId, studentId } : undefined;
    },
    stream: ({ params: { courseId, studentId } }) =>
      forkJoin({
        progress: this.progressApi.student(studentId, courseId),
        mastery: this.progressApi.mastery(studentId, courseId),
        sessions: allPages((page) => this.practiceApi.list({ page })),
      }),
  });

  protected selectCourse(courseId: string): void {
    this.starting.clear();
    this.selection.set(courseId);
  }

  protected practise(courseId: string, topicId: string): void {
    this.starting.run(
      () =>
        this.practiceApi.start({
          courseId,
          topicId,
          mode: 'SELF',
          questionCount: 5,
        }),
      ({ id }) => void this.router.navigate(['/practice', id]),
    );
  }
}
