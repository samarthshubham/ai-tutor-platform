import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
} from '@angular/core';
import {
  rxResource,
  takeUntilDestroyed,
  toSignal,
} from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PracticeApi, PracticeAttempt } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import {
  EmptyState,
  ErrorBanner,
  Loading,
  PageHeader,
  StatusChip,
} from '@tutor-web/ui';
import { concat, map, of, switchMap } from 'rxjs';
import { Markdown } from '../lessons/markdown';
import { Mutation } from '../shared/mutation';
import { resourceError } from '../shared/resource-error';
import { ChoiceResult } from './choice-result';
import { GradeDetails } from './grade-details';
import { GradeOverrideDialog } from './grade-override-dialog';
import { awaitsGrade, pollGrades } from './grade-updates';

@Component({
  selector: 'tp-practice-results',
  imports: [
    ChoiceResult,
    EmptyState,
    ErrorBanner,
    GradeDetails,
    Loading,
    Markdown,
    MatButton,
    NgTemplateOutlet,
    PageHeader,
    StatusChip,
    RouterLink,
  ],
  templateUrl: './practice-results.html',
  styleUrl: './practice.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PracticeResults {
  private readonly api = inject(PracticeApi);
  private readonly dialog = inject(MatDialog);
  protected readonly role = inject(AuthService).role;
  private readonly sessionId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map((params) => params.get('sessionId') ?? undefined),
    ),
  );
  protected readonly session = rxResource({
    params: this.sessionId,
    stream: ({ params }) =>
      this.api.session(params).pipe(
        switchMap((session) =>
          awaitsGrade(session)
            ? concat(
                of(session),
                pollGrades(() => this.api.session(params)),
              )
            : of(session),
        ),
      ),
  });
  protected readonly staff = computed(
    () => this.role() === 'TEACHER' || this.role() === 'TUTOR',
  );
  protected readonly gradedCount = computed(
    () =>
      this.session
        .value()
        ?.items.filter(({ attempt }) => attempt.status === 'GRADED').length ??
      0,
  );
  protected readonly gradingCount = computed(
    () =>
      this.session
        .value()
        ?.items.filter(({ attempt }) => attempt.status === 'GRADING').length ??
      0,
  );
  protected readonly error = resourceError;
  protected readonly mutation = new Mutation();

  protected override(attempt: PracticeAttempt): void {
    this.dialog
      .open(GradeOverrideDialog, {
        data: attempt,
        width: '480px',
        disableClose: true,
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((grade) => {
        if (grade) this.session.reload();
      });
  }

  private readonly destroyRef = inject(DestroyRef);

  protected regrade(id: string): void {
    this.mutation.run(
      () => this.api.regrade(id),
      () => this.session.reload(),
    );
  }
}
