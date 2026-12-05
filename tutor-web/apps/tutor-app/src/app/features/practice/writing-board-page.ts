import {
  ChangeDetectionStrategy,
  Component,
  inject,
  viewChild,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, CanDeactivateFn, RouterLink } from '@angular/router';
import { PracticeApi } from '@tutor-web/api';
import { EmptyState, ErrorBanner, Loading } from '@tutor-web/ui';
import { map } from 'rxjs';
import { resourceError } from '../shared/resource-error';
import { WritingBoard } from './writing-board';

@Component({
  selector: 'tp-writing-board-page',
  imports: [WritingBoard, EmptyState, ErrorBanner, Loading, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (session.isLoading()) {
      <tp-loading variant="skeleton" />
    } @else if (error(session); as failure) {
      <tp-error-banner [error]="failure" (retry)="session.reload()" />
    } @else if (session.hasValue()) {
      @for (practice of [session.value()]; track practice.id) {
        @if (practice.items.length) {
          <tp-writing-board [initial]="practice" />
        } @else {
          <tp-empty-state
            title="No questions in this session"
            message="Return to practice to select another session."
          />
          <a routerLink="/practice">Back to practice</a>
        }
      }
    }
  `,
})
export class WritingBoardPage {
  private readonly api = inject(PracticeApi);
  private readonly sessionId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map((params) => params.get('sessionId') ?? undefined),
    ),
  );
  private readonly board = viewChild(WritingBoard);
  protected readonly session = rxResource({
    params: this.sessionId,
    stream: ({ params }) => this.api.session(params),
  });
  protected readonly error = resourceError;

  canLeave() {
    return this.board()?.canLeave() ?? true;
  }
}

export const canLeaveBoard: CanDeactivateFn<WritingBoardPage> = (page) =>
  page.canLeave();
