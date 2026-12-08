import { PercentPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Course, LessonApi, ProgressApi } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { catchError, forkJoin, of } from 'rxjs';

export function courseInitials(title: string): string {
  const words = title.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const letters =
    words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '').slice(0, 2);
  return letters.toUpperCase();
}

@Component({
  selector: 'tp-student-course-card',
  imports: [PercentPipe, RouterLink],
  templateUrl: './student-course-card.html',
  styleUrl: './student-course-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-tone]': 'tone() % 3' },
})
export class StudentCourseCard {
  private readonly auth = inject(AuthService);
  private readonly progress = inject(ProgressApi);
  private readonly lessons = inject(LessonApi);
  readonly course = input.required<Course>();
  readonly tone = input(0);
  protected readonly initials = computed(() =>
    courseInitials(this.course().title),
  );
  protected readonly details = rxResource({
    params: () => {
      const studentId = this.auth.user()?.id;
      return studentId ? { studentId, course: this.course() } : undefined;
    },
    stream: ({ params: { studentId, course } }) =>
      forkJoin({
        mastery: this.progress
          .mastery(studentId, course.id)
          .pipe(catchError(() => of(null))),
        lessons: this.lessons.list(course.id).pipe(catchError(() => of(null))),
      }),
  });
  protected readonly mastery = computed(() => {
    const topics = this.details.value()?.mastery;
    if (!topics?.length) return null;
    return (
      topics.reduce((sum, { mastery }) => sum + mastery, 0) / topics.length
    );
  });
  protected readonly lessonCount = computed(
    () => this.details.value()?.lessons?.totalElements ?? null,
  );
  protected readonly nextLesson = computed(() => {
    const lessons = this.details.value()?.lessons?.content;
    if (!lessons?.length) return null;
    const weakest = [...(this.details.value()?.mastery ?? [])].sort(
      (left, right) => left.mastery - right.mastery,
    )[0];
    return (
      lessons.find(({ topicId }) => topicId === weakest?.topicId) ?? lessons[0]
    );
  });
}
