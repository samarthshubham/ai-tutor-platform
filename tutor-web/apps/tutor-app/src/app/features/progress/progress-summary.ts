import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { PracticeSession, StudentProgress, TopicMastery } from '@tutor-web/api';
import { EmptyState } from '@tutor-web/ui';
import { Markdown } from '../lessons/markdown';
import { MasteryBars } from './mastery-bars';
import { ScoreTrend } from './score-trend';

@Component({
  selector: 'tp-progress-summary',
  imports: [
    DatePipe,
    DecimalPipe,
    PercentPipe,
    MatButton,
    RouterLink,
    EmptyState,
    Markdown,
    MasteryBars,
    ScoreTrend,
  ],
  templateUrl: './progress-summary.html',
  styleUrl: './progress-summary.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProgressSummary {
  private readonly router = inject(Router);
  readonly progress = input.required<StudentProgress>();
  readonly mastery = input.required<TopicMastery[]>();
  readonly sessions = input.required<PracticeSession[]>();
  readonly student = input(false);
  readonly showMastery = input(true);
  readonly starting = input(false);
  readonly practise = output<string>();
  protected readonly sessionIds = computed(
    () =>
      new Map(
        this.sessions().flatMap((session) =>
          session.items.map(({ attempt }) => [attempt.id, session.id]),
        ),
      ),
  );
  protected openPractice(): void {
    void this.router.navigate(['/practice']);
  }
}
