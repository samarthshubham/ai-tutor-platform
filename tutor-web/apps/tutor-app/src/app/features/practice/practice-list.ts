import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import { PracticeApi, SessionStatus } from '@tutor-web/api';
import { EmptyState, ErrorBanner, Loading, PageHeader } from '@tutor-web/ui';
import { allPages } from '../questions/all-pages';
import { resourceError } from '../shared/resource-error';
import { StartPracticeDialog } from './start-practice-dialog';

const GROUPS: { title: string; status: SessionStatus }[] = [
  { title: 'In progress', status: 'IN_PROGRESS' },
  { title: 'Waiting for grades', status: 'SUBMITTED' },
  { title: 'Done', status: 'GRADED' },
];

@Component({
  selector: 'tp-practice-list',
  imports: [
    DatePipe,
    RouterLink,
    MatButton,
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

  protected start(): void {
    this.dialog
      .open(StartPracticeDialog, { width: '480px', disableClose: true })
      .afterClosed()
      .subscribe((session) => {
        if (session) void this.router.navigate(['/practice', session.id]);
      });
  }
}
