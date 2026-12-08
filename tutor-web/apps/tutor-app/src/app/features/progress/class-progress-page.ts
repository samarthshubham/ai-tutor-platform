import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CourseApi } from '@tutor-web/api';
import { EmptyState, ErrorBanner, Loading, PageHeader } from '@tutor-web/ui';
import { map } from 'rxjs';
import { allPages } from '../questions/all-pages';
import { resourceError } from '../shared/resource-error';
import { ClassProgress } from './class-progress';
import { CoursePicker } from './course-picker';

@Component({
  selector: 'tp-class-progress-page',
  imports: [
    ClassProgress,
    CoursePicker,
    EmptyState,
    ErrorBanner,
    Loading,
    MatButton,
    PageHeader,
    RouterLink,
  ],
  template: `
    @if (course.isLoading() || courses.isLoading()) {
      <tp-loading variant="skeleton" label="Loading courses…" />
    } @else if (error(course); as failure) {
      <tp-error-banner [error]="failure" (retry)="course.reload()" />
    } @else if (error(courses); as failure) {
      <tp-error-banner [error]="failure" (retry)="courses.reload()" />
    } @else if (course.hasValue()) {
      @let current = course.value();
      <tp-page-header title="Class progress" [subtitle]="current.title">
        <a matButton="outlined" [routerLink]="['/courses', current.id]"
          >Back to course</a
        >
      </tp-page-header>
      <tp-class-progress [courseId]="current.id" />
    } @else if (courses.hasValue()) {
      @if (selectedCourse(); as selected) {
        <tp-page-header
          title="Class progress"
          subtitle="Where the class is strong and who needs help."
        >
          <tp-progress-course-picker
            [courses]="courses.value()"
            [courseId]="selected"
            (courseIdChange)="selection.set($event)"
          />
        </tp-page-header>
        <tp-class-progress [courseId]="selected" />
      } @else {
        <tp-page-header title="Class progress" />
        <tp-empty-state
          title="No courses yet"
          message="Class progress appears when courses are available."
        />
      }
    }
  `,
  styles:
    ':host { display: block; max-inline-size: 1180px; margin-inline: auto; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClassProgressPage {
  private readonly api = inject(CourseApi);
  private readonly courseId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map((params) => params.get('courseId') ?? undefined),
    ),
    { requireSync: true },
  );
  protected readonly error = resourceError;
  protected readonly selection = signal<string | undefined>(undefined);
  protected readonly course = rxResource({
    params: this.courseId,
    stream: ({ params }) => this.api.get(params),
  });
  protected readonly courses = rxResource({
    params: () => (this.courseId() === undefined ? true : undefined),
    stream: () => allPages((page) => this.api.list(page)),
  });
  protected readonly selectedCourse = computed(
    () =>
      this.selection() ??
      (this.courses.hasValue() ? this.courses.value()[0]?.id : undefined),
  );
}
