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
import { EmptyState, StatusChip } from '@tutor-web/ui';
import { DEVELOPING_MASTERY, studentInitials } from '../students/student-data';

type SortKey =
  | 'displayName'
  | 'averageMastery'
  | 'attemptsGraded'
  | 'lastActiveAt';

@Component({
  selector: 'tp-class-tables',
  imports: [
    DatePipe,
    PercentPipe,
    MatButton,
    RouterLink,
    EmptyState,
    StatusChip,
  ],
  templateUrl: './class-tables.html',
  styleUrl: './class-tables.scss',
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
  protected readonly developing = DEVELOPING_MASTERY;
  protected readonly initials = studentInitials;
  private readonly graded = computed(() =>
    this.progress().studentSummaries.filter(
      ({ attemptsGraded }) => attemptsGraded > 0,
    ),
  );
  protected readonly averageMastery = computed(() => {
    const graded = this.graded();
    return graded.length
      ? graded.reduce((sum, { averageMastery }) => sum + averageMastery, 0) /
          graded.length
      : null;
  });
  protected readonly needHelp = computed(
    () =>
      this.graded().filter(
        ({ averageMastery }) => averageMastery < DEVELOPING_MASTERY,
      ).length,
  );
  protected readonly attention = computed(() =>
    [...this.graded()]
      .sort(
        (left, right) =>
          left.averageMastery - right.averageMastery ||
          left.displayName.localeCompare(right.displayName),
      )
      .slice(0, 5),
  );
  protected readonly students = computed(() => {
    const { key, ascending } = this.sort();
    return [...this.progress().studentSummaries].sort(
      (left, right) =>
        (ascending ? 1 : -1) * compareStudents(key, left, right) ||
        left.displayName.localeCompare(right.displayName),
    );
  });

  protected band(mastery: number): 'secure' | 'developing' | 'beginning' {
    if (mastery >= 0.75) return 'secure';
    return mastery >= DEVELOPING_MASTERY ? 'developing' : 'beginning';
  }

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
