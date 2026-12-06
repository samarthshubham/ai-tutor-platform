import { DatePipe, DecimalPipe, formatDate } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  LOCALE_ID,
  signal,
} from '@angular/core';
import {
  rxResource,
  takeUntilDestroyed,
  toSignal,
} from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatTabLink, MatTabNav, MatTabNavPanel } from '@angular/material/tabs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  ApiError,
  CourseApi,
  PracticeApi,
  PracticeSession,
  ProgressApi,
  UserApi,
  UserSummary,
} from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import {
  EmptyState,
  ErrorBanner,
  Loading,
  PageHeader,
  StatusChip,
  StatusTone,
} from '@tutor-web/ui';
import { forkJoin, map, of, switchMap, throwError } from 'rxjs';
import { MasteryBars } from '../progress/mastery-bars';
import { ProgressSummary } from '../progress/progress-summary';
import { allPages } from '../questions/all-pages';
import { resourceError } from '../shared/resource-error';
import {
  AssignPracticeData,
  AssignPracticeDialog,
} from './assign-practice-dialog';
import {
  enrolledMastery,
  lastStudentActivity,
  studentInitials,
} from './student-data';

@Component({
  selector: 'tp-student-page',
  imports: [
    DatePipe,
    DecimalPipe,
    EmptyState,
    ErrorBanner,
    Loading,
    MasteryBars,
    MatButton,
    MatTabLink,
    MatTabNav,
    MatTabNavPanel,
    PageHeader,
    ProgressSummary,
    RouterLink,
    StatusChip,
  ],
  templateUrl: './student-page.html',
  styleUrl: './student-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentPage {
  private readonly route = inject(ActivatedRoute);
  private readonly courseApi = inject(CourseApi);
  private readonly progressApi = inject(ProgressApi);
  private readonly practiceApi = inject(PracticeApi);
  private readonly userApi = inject(UserApi);
  private readonly dialog = inject(MatDialog);
  private readonly locale = inject(LOCALE_ID);
  protected readonly initials = studentInitials;
  protected readonly role = inject(AuthService).role;
  protected readonly error = resourceError;
  private readonly studentId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('studentId') ?? '')),
    { requireSync: true },
  );
  private readonly initialCourseId = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('courseId'))),
  );
  private readonly selection = signal<
    { studentId: string; courseId: string } | undefined
  >(undefined);
  protected readonly profile = rxResource({
    params: this.studentId,
    stream: ({ params: studentId }) =>
      allPages((page) => this.courseApi.list(page)).pipe(
        switchMap((courses) =>
          enrolledMastery(this.progressApi, studentId, courses),
        ),
        switchMap((enrollments) => {
          const courseIds = enrollments.map(({ course }) => course.id);
          const lists = courseIds.map((id) => this.courseApi.students(id));
          const students =
            this.role() === 'TEACHER'
              ? lists.length
                ? forkJoin(lists).pipe(map((lists) => lists.flat()))
                : of([] as UserSummary[])
              : this.userApi.myStudents();
          return students.pipe(
            switchMap((students) => {
              const student = students.find(({ id }) => id === studentId);
              return student
                ? of({
                    student,
                    enrollments,
                    courses: enrollments.map(({ course }) => course),
                  })
                : throwError(
                    () =>
                      ({
                        status: 404,
                        code: 'NOT_FOUND',
                        message: 'Student not found.',
                      }) satisfies ApiError,
                  );
            }),
          );
        }),
      ),
  });
  protected readonly courseId = computed(() => {
    const profile = this.profile.hasValue() ? this.profile.value() : undefined;
    if (!profile) return undefined;
    const selected = this.selection();
    const preferred =
      selected?.studentId === profile.student.id
        ? selected.courseId
        : this.initialCourseId();
    return (
      profile.courses.find(({ id }) => id === preferred)?.id ??
      profile.courses[0]?.id
    );
  });
  protected readonly assignmentCourses = computed(() =>
    this.profile.hasValue()
      ? this.profile.value().courses.filter(({ status }) => status === 'ACTIVE')
      : [],
  );
  protected readonly canAssign = computed(
    () =>
      (this.role() === 'TEACHER' || this.role() === 'TUTOR') &&
      this.assignmentCourses().length > 0,
  );
  protected readonly mastery = computed(() =>
    this.profile.hasValue()
      ? (this.profile
          .value()
          .enrollments.find(({ course }) => course.id === this.courseId())
          ?.mastery ?? [])
      : [],
  );
  protected readonly progress = rxResource({
    params: () => {
      const courseId = this.courseId();
      return courseId ? { courseId, studentId: this.studentId() } : undefined;
    },
    stream: ({ params }) =>
      this.progressApi.student(params.studentId, params.courseId),
  });
  protected readonly sessions = rxResource({
    params: () =>
      this.profile.hasValue() ? this.profile.value().student.id : undefined,
    stream: ({ params: studentId }) =>
      allPages((page) => this.practiceApi.list({ studentId, page })),
  });
  protected readonly courseSessions = computed(() =>
    this.sessions.hasValue()
      ? this.sessions
          .value()
          .filter(({ courseId }) => courseId === this.courseId())
      : [],
  );
  protected readonly subtitle = computed(() => {
    if (!this.profile.hasValue()) return '';
    const courses = this.profile.value().courses.map(({ title }) => title);
    const lastPractice = this.sessions.hasValue()
      ? lastStudentActivity(this.sessions.value())
      : null;
    if (lastPractice) {
      courses.push(
        'Last practice ' + formatDate(lastPractice, 'mediumDate', this.locale),
      );
    }
    return courses.join(' · ');
  });
  protected readonly sessionModes = {
    ASSIGNED: 'Assigned practice',
    ADAPTIVE: 'Adaptive practice',
    SELF: 'Self practice',
  } satisfies Record<PracticeSession['mode'], string>;
  private readonly assignmentClosed = takeUntilDestroyed<
    PracticeSession | undefined
  >();

  protected sessionStatus(session: PracticeSession): {
    label: string;
    tone: StatusTone;
  } {
    switch (session.status) {
      case 'GRADED':
        return { label: 'Graded', tone: 'success' };
      case 'SUBMITTED':
        return { label: 'Waiting for grades', tone: 'warning' };
      case 'IN_PROGRESS':
        return session.mode === 'ASSIGNED' && !lastStudentActivity([session])
          ? { label: 'Assigned', tone: 'warning' }
          : { label: 'In progress', tone: 'info' };
    }
  }

  protected selectCourse(courseId: string): void {
    this.selection.set({ studentId: this.studentId(), courseId });
  }

  protected assign(): void {
    if (!this.profile.hasValue() || !this.canAssign()) return;
    const { student } = this.profile.value();
    const courses = this.assignmentCourses();
    const courseId =
      courses.find(({ id }) => id === this.courseId())?.id ?? courses[0].id;
    this.dialog
      .open<AssignPracticeDialog, AssignPracticeData, PracticeSession>(
        AssignPracticeDialog,
        {
          data: {
            studentId: student.id,
            studentName: student.displayName,
            courses,
            courseId,
          },
          width: '560px',
          autoFocus: 'input[formControlName="title"]',
        },
      )
      .afterClosed()
      .pipe(this.assignmentClosed)
      .subscribe((session) => {
        if (session) {
          this.selectCourse(session.courseId);
          this.sessions.reload();
        }
      });
  }
}
