import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { CourseApi, PracticeApi, ProgressApi, UserApi } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { EmptyState, ErrorBanner, Loading, PageHeader } from '@tutor-web/ui';
import { forkJoin, map, of, switchMap } from 'rxjs';
import { allPages } from '../questions/all-pages';
import { resourceError } from '../shared/resource-error';
import { StudentCard, StudentCardData } from './student-card';
import { enrolledMastery, lastStudentActivity } from './student-data';

@Component({
  selector: 'tp-student-list',
  imports: [EmptyState, ErrorBanner, Loading, PageHeader, StudentCard],
  template: `
    <tp-page-header
      [title]="role() === 'PARENT' ? 'My children' : 'My students'"
      [subtitle]="
        role() === 'PARENT'
          ? 'Open a child’s card to see their progress.'
          : 'Open a student’s card to see their progress and assign practice.'
      "
    />
    @if (students.isLoading()) {
      <tp-loading variant="skeleton" label="Loading students…" />
    } @else if (error(students); as failure) {
      <tp-error-banner [error]="failure" (retry)="students.reload()" />
    } @else if (students.hasValue()) {
      @if (students.value().length) {
        <div class="card-grid">
          @for (student of students.value(); track student.id) {
            <tp-student-card [student]="student" />
          }
        </div>
      } @else {
        <tp-empty-state
          title="No students yet"
          message="Students linked to your account will appear here."
        />
      }
    }
  `,
  styles: `
    :host {
      display: block;
      max-inline-size: 1180px;
      margin-inline: auto;
    }

    .card-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr));
      gap: var(--tp-space-24);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentList {
  private readonly users = inject(UserApi);
  private readonly courses = inject(CourseApi);
  private readonly practice = inject(PracticeApi);
  private readonly progress = inject(ProgressApi);
  protected readonly role = inject(AuthService).role;
  protected readonly error = resourceError;
  protected readonly students = rxResource({
    stream: () =>
      forkJoin({
        students: this.users.myStudents(),
        courses: allPages((page) => this.courses.list(page)),
        sessions: allPages((page) => this.practice.list({ page })),
      }).pipe(
        switchMap(({ students, courses, sessions }) => {
          if (!students.length) return of([] as StudentCardData[]);
          return forkJoin(
            students.map(({ id, displayName }) =>
              enrolledMastery(this.progress, id, courses).pipe(
                map((enrollments): StudentCardData => {
                  const topics = enrollments.flatMap(({ mastery }) => mastery);
                  return {
                    id,
                    displayName,
                    courses: enrollments.map(({ course }) => course.title),
                    averageMastery: topics.length
                      ? topics.reduce((sum, topic) => sum + topic.mastery, 0) /
                        topics.length
                      : null,
                    weakestTopic:
                      topics.reduce<(typeof topics)[number] | null>(
                        (weakest, topic) =>
                          !weakest || topic.mastery < weakest.mastery
                            ? topic
                            : weakest,
                        null,
                      )?.topicName ?? null,
                    lastActiveAt: lastStudentActivity(
                      sessions.filter((session) => session.studentId === id),
                    ),
                  };
                }),
              ),
            ),
          );
        }),
      ),
  });
}
