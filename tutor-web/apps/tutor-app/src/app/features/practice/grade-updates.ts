import {
  catchError,
  concat,
  concatMap,
  EMPTY,
  exhaustMap,
  Observable,
  takeWhile,
  timeout,
  timer,
} from 'rxjs';
import { PracticeSession } from '@tutor-web/api';

export function awaitsGrade(session: PracticeSession): boolean {
  return session.items.some(({ attempt }) => attempt.status === 'GRADING');
}

export function pollGrades(read: () => Observable<PracticeSession>) {
  return timer(5000, 5000).pipe(
    exhaustMap(() => read().pipe(catchError(() => EMPTY))),
    takeWhile(awaitsGrade, true),
  );
}

export function gradeUpdates(
  events: Observable<unknown>,
  read: () => Observable<PracticeSession>,
) {
  return concat(
    events.pipe(
      timeout({ each: 25_000 }),
      concatMap(() => read()),
      catchError(() => EMPTY),
    ),
    pollGrades(read),
  ).pipe(takeWhile(awaitsGrade, true));
}
