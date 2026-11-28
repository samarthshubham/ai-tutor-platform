import { QuestionSource, QuestionStatus, QuestionType } from '@tutor-web/api';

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
];
