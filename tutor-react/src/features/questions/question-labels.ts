import type {
  Question,
  QuestionSource,
  QuestionStatus,
  QuestionType,
} from '../../api/models';
import type { StatusTone } from '../../ui/StatusChip';

export const TYPE_LABEL: Record<QuestionType, string> = {
  MCQ: 'Multiple choice',
  SHORT: 'Short answer',
  WRITING: 'Writing',
};

export const STATUS_LABEL: Record<QuestionStatus, string> = {
  DRAFT: 'Draft',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  RETIRED: 'Retired',
};

export const STATUS_TONE: Record<Question['status'], StatusTone> = {
  DRAFT: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
  RETIRED: 'neutral',
};

export const SOURCE_LABEL: Record<QuestionSource, string> = {
  AI: 'AI generated',
  MANUAL: 'Manual',
};

export const DIFFICULTY_LABELS = [
  'Very easy',
  'Easy',
  'Medium',
  'Hard',
  'Very hard',
] as const;

export function difficultyLabel(difficulty: number): string {
  return DIFFICULTY_LABELS[difficulty - 1] ?? '';
}
