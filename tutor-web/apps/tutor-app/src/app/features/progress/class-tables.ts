import { DatePipe, PercentPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { CourseProgress, StudentSummary } from '@tutor-web/api';
import { EmptyState } from '@tutor-web/ui';

type SortKey =
  | 'displayName'
  | 'averageMastery'
  | 'attemptsGraded'
  | 'lastActiveAt';

@Component({
  selector: 'tp-class-tables',
  imports: [DatePipe, PercentPipe, MatButton, RouterLink, EmptyState],
  templateUrl: './class-tables.html',
  styleUrl: './progress.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClassTables {
  readonly progress = input.required<CourseProgress>();
  readonly linkStudents = input(false);
  protected readonly sort = signal<{ key: SortKey; ascending: boolean }>({
    key: 'displayName',
    ascending: true,
  });
  protected readonly columns: { key: SortKey; label: string }[] = [
    { key: 'displayName', label: 'Student' },
    { key: 'averageMastery', label: 'Average mastery' },
    { key: 'attemptsGraded', label: 'Graded attempts' },
    { key: 'lastActiveAt', label: 'Last active' },
  ];
  protected readonly students = computed(() => {
    const { key, ascending } = this.sort();
    return [...this.progress().studentSummaries].sort(
      (left, right) =>
        (ascending ? 1 : -1) * compareStudents(key, left, right) ||
        left.displayName.localeCompare(right.displayName),
    );
  });

  protected sortBy(key: SortKey): void {
    const current = this.sort();
    this.sort.set({
      key,
      ascending:
        current.key === key ? !current.ascending : key === 'displayName',
    });
  }
}

function compareStudents(
  key: SortKey,
  left: StudentSummary,
  right: StudentSummary,
) {
  if (key === 'averageMastery' || key === 'attemptsGraded')
    return left[key] - right[key];
  if (key === 'lastActiveAt') {
    const timestamp = (date: string | null) =>
      date ? Date.parse(date) : Number.MIN_SAFE_INTEGER;
    return timestamp(left.lastActiveAt) - timestamp(right.lastActiveAt);
  }
  return left[key].localeCompare(right[key]);
}
