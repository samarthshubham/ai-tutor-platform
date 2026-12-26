import type {
  PracticeAttempt,
  PracticeSession,
  SessionStatus,
} from '../../api/models';
import type { StatusTone } from '../../ui/StatusChip';

export interface SessionGroup {
  title: string;
  status: SessionStatus;
  chip: string;
  tone: StatusTone;
  action: string;
}

export const SESSION_GROUPS: SessionGroup[] = [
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

export function answeredCount(session: PracticeSession): number {
  return session.items.filter(({ attempt }) => attempt.status !== 'DRAFT')
    .length;
}

export function awaitsGrade(session: PracticeSession): boolean {
  return session.items.some(({ attempt }) => attempt.status === 'GRADING');
}

export function submittedStatus(attempt: PracticeAttempt): {
  label: string;
  tone: StatusTone;
} {
  if (attempt.status === 'GRADING') {
    return { label: 'Submitted', tone: 'info' };
  }
  return attempt.status === 'GRADED'
    ? { label: 'Graded', tone: 'success' }
    : { label: 'Grading failed', tone: 'error' };
}

export const shortDate = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
});
export const shortTime = new Intl.DateTimeFormat('en-US', {
  timeStyle: 'short',
});
