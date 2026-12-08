import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatDialog } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import { PracticeApi, PracticeSession, SessionStatus } from '@tutor-web/api';
import {
  EmptyState,
  ErrorBanner,
  Loading,
  PageHeader,
  StatusChip,
  StatusTone,
} from '@tutor-web/ui';
import { allPages } from '../questions/all-pages';
import { resourceError } from '../shared/resource-error';
import { openStartPractice } from './start-practice-dialog';

const GROUPS: {
  title: string;
  status: SessionStatus;
  chip: string;
  tone: StatusTone;
  action: string;
}[] = [
  {
    title: 'In progress',
    status: 'IN_PROGRESS',
    chip: 'In progress',
    tone: 'info',
    action: 'Resume',
  },
  {
    title: 'Waiting for grades',
    status: 'SUBMITTED',
    chip: 'Grading',
    tone: 'warning',
    action: 'Results',
  },
  {
    title: 'Done',
    status: 'GRADED',
    chip: 'Graded',
    tone: 'success',
    action: 'Results',
  },
];

@Component({
  selector: 'tp-practice-list',
  imports: [
    DatePipe,
    RouterLink,
    MatButton,
    MatIcon,
    StatusChip,
    EmptyState,
    ErrorBanner,
    Loading,
    PageHeader,
  ],
  templateUrl: './practice-list.html',
  styleUrl: './practice.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PracticeList {
  private readonly api = inject(PracticeApi);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  protected readonly sessions = rxResource({
    stream: () => allPages((page) => this.api.list({ page })),
  });
  protected readonly groups = computed(() =>
    GROUPS.map((group) => ({
      ...group,
      sessions: (this.sessions.value() ?? []).filter(
        ({ status }) => status === group.status,
      ),
    })),
  );
  protected readonly error = resourceError;

  protected answered(session: PracticeSession): number {
    return session.items.filter(({ attempt }) => attempt.status !== 'DRAFT')
      .length;
  }

  protected start(): void {
    openStartPractice(this.dialog, this.router);
  }
}
