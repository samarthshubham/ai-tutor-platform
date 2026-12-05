import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatTooltip } from '@angular/material/tooltip';
import { ContentApi, LessonIndexStatus } from '@tutor-web/api';
import { StatusChip, ErrorBanner } from '@tutor-web/ui';
import {
  concatWith,
  defer,
  EMPTY,
  exhaustMap,
  filter,
  of,
  startWith,
  takeUntil,
  takeWhile,
  timer,
} from 'rxjs';
import { Mutation } from '../shared/mutation';
import { resourceError } from '../shared/resource-error';

const POLL_INTERVAL = 2_000;
const POLL_LIMIT = 120_000;

@Component({
  selector: 'tp-lesson-index-chip',
  imports: [ErrorBanner, MatButton, StatusChip, MatProgressSpinner, MatTooltip],
  template: `
    @if (statusError(); as failure) {
      <tp-error-banner [error]="failure" (retry)="refresh()" />
    } @else if (index.hasValue()) {
      @let current = index.value();
      <div class="index-controls">
        <span role="status">
          <tp-status-chip
            [tone]="
              current.status === 'FAILED'
                ? 'error'
                : current.status === 'INDEXED'
                  ? 'success'
                  : current.status === 'INDEXING'
                    ? 'info'
                    : 'neutral'
            "
          >
            @switch (current.status) {
              @case ('NOT_INDEXED') {
                Not indexed
              }
              @case ('INDEXING') {
                <mat-progress-spinner
                  diameter="16"
                  mode="indeterminate"
                  aria-hidden="true"
                />
                Indexing
              }
              @case ('INDEXED') {
                Indexed · {{ current.chunkCount }}
                {{ current.chunkCount === 1 ? 'chunk' : 'chunks' }}
              }
              @case ('FAILED') {
                Indexing failed
              }
            }
          </tp-status-chip>
        </span>
        @if (current.status === 'FAILED') {
          <button
            matButton
            type="button"
            [matTooltip]="current.error ?? ''"
            [disabled]="reindexRequest.busy()"
            (click)="reindex(current)"
          >
            Reindex
          </button>
        }
      </div>
    } @else {
      <span role="status">Loading index status…</span>
    }
    @if (reindexRequest.error(); as failure) {
      <tp-error-banner [error]="failure" (retry)="reindexRequest.retry()" />
    }
  `,
  styles: `
    .index-controls {
      display: flex;
      align-items: center;
      gap: 8px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LessonIndexChip {
  private readonly api = inject(ContentApi);
  readonly lessonId = input.required<string>();
  readonly publishedVersion = input.required<number | null>();

  private readonly reindexing = signal<LessonIndexStatus | undefined>(
    undefined,
  );
  readonly index = rxResource({
    params: () => ({
      id: this.lessonId(),
      version: this.publishedVersion(),
      previousFailure: this.reindexing(),
    }),
    stream: ({ params: { id, version, previousFailure } }) =>
      this.poll(
        id,
        version,
        previousFailure?.lessonId === id && previousFailure.version === version
          ? previousFailure
          : undefined,
      ),
  });
  readonly statusError = () => resourceError(this.index);
  readonly reindexRequest = new Mutation();

  reindex(current: LessonIndexStatus): void {
    this.reindexRequest.run(
      () => this.api.reindex(current.lessonId),
      () => this.reindexing.set({ ...current }),
    );
  }

  refresh(): void {
    if (this.reindexing()) {
      this.reindexing.set(undefined);
    } else {
      this.index.reload();
    }
  }

  private poll(
    id: string,
    version: number | null,
    previousFailure?: LessonIndexStatus,
  ) {
    let queuedFailure = previousFailure;
    const statuses = timer(
      previousFailure ? POLL_INTERVAL : 0,
      POLL_INTERVAL,
    ).pipe(
      exhaustMap(() => this.api.indexStatus(id)),
      filter((status) => {
        // A queued retry can still report its previous failure until a worker takes it.
        if (
          queuedFailure &&
          status.status === 'FAILED' &&
          status.version === queuedFailure.version &&
          status.error === queuedFailure.error
        ) {
          queuedFailure = status;
          return false;
        }
        queuedFailure = undefined;
        return true;
      }),
      takeWhile(
        ({ status }) =>
          status === 'INDEXING' ||
          (status === 'NOT_INDEXED' && version !== null),
        true,
      ),
      takeUntil(timer(POLL_LIMIT)),
      concatWith(defer(() => (queuedFailure ? of(queuedFailure) : EMPTY))),
    );

    return previousFailure
      ? statuses.pipe(
          startWith({ ...previousFailure, status: 'INDEXING' as const }),
        )
      : statuses;
  }
}
