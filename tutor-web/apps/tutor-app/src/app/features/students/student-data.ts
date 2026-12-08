import { ApiError, Course, PracticeSession, ProgressApi } from '@tutor-web/api';
import { catchError, forkJoin, map, of, throwError } from 'rxjs';

export const DEVELOPING_MASTERY = 0.4;

export function enrolledMastery(
  api: ProgressApi,
  studentId: string,
  courses: Course[],
) {
  const reads = courses.map((course) =>
    api.mastery(studentId, course.id).pipe(
      map((mastery) => ({ course, mastery })),
      catchError((error: ApiError) =>
        error.status === 404 ? of(null) : throwError(() => error),
      ),
    ),
  );
  return (reads.length ? forkJoin(reads) : of([])).pipe(
    map((results) => results.filter((result) => result !== null)),
  );
}

export function lastStudentActivity(sessions: PracticeSession[]) {
  let latest: string | null = null;
  for (const session of sessions) {
    const times = session.items.flatMap(({ attempt }) => [
      attempt.draftSavedAt,
      attempt.submittedAt,
    ]);
    if (session.mode !== 'ASSIGNED') times.push(session.createdAt);
    for (const time of times) {
      if (time && (!latest || Date.parse(time) > Date.parse(latest)))
        latest = time;
    }
  }
  return latest;
}

export function studentInitials(displayName: string): string {
  return displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();
}
