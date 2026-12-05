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
    />
    @if (students.isLoading()) {
      <tp-loading variant="skeleton" label="Loading students…" />
    } @else if (error(students); as failure) {
      <tp-error-banner [error]="failure" (retry)="students.reload()" />
    } @else if (students.hasValue()) {
      <div class="card-grid">
        @for (student of students.value(); track student.id) {
          <tp-student-card [student]="student" />
        } @empty {
          <tp-empty-state
            title="No students yet"
            message="Students linked to your account will appear here."
          />
        }
      </div>
    }
  `,
  styleUrl: '../progress/progress.scss',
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
                    averageMastery: topics.length
                      ? topics.reduce((sum, topic) => sum + topic.mastery, 0) /
                        topics.length
                      : null,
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
