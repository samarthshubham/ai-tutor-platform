import { QuestionGenerationJob } from '@tutor-web/api';
import {
  concatWith,
  exhaustMap,
  Observable,
  of,
  takeUntil,
  takeWhile,
  timer,
} from 'rxjs';

export function jobActive(job: QuestionGenerationJob): boolean {
  return job.status === 'PENDING' || job.status === 'RUNNING';
}

export function pollJob(
  initial: QuestionGenerationJob,
  fetch: (id: string) => Observable<QuestionGenerationJob>,
) {
  return of(initial).pipe(
    concatWith(
      timer(2_000, 2_000).pipe(
        exhaustMap(() => fetch(initial.id)),
        takeUntil(timer(180_000)),
        concatWith(of(null)),
      ),
    ),
    takeWhile((job) => job !== null && jobActive(job), true),
  );
}
