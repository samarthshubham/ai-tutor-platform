export const QUESTION_TYPES = ['MCQ', 'SHORT', 'WRITING'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export const QUESTION_STATUSES = [
  'DRAFT',
  'APPROVED',
  'REJECTED',
  'RETIRED',
] as const;
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];
export type QuestionSource = 'AI' | 'MANUAL';

export interface RubricItem {
  criterion: string;
  maxPoints: number;
}

export interface QuestionContent {
  type: QuestionType;
  difficulty: number;
  stem: string;
  options: string[] | null;
  correctOption: number | null;
  referenceAnswer: string | null;
  rubric: RubricItem[] | null;
}

export interface CreateQuestion extends QuestionContent {
  courseId: string;
  topicId: string;
  lessonId: string | null;
}

export interface Question extends CreateQuestion {
  id: string;
  source: QuestionSource;
  status: QuestionStatus;
  promptVersion: string | null;
  sourceChunkIds: string[] | null;
  rejectReason: string | null;
  createdAt: string;
}

export interface QuestionFilters {
  courseId?: string;
  topicId?: string;
  status?: QuestionStatus | '';
  type?: QuestionType | '';
  source?: QuestionSource | '';
  generationJobId?: string;
  page?: number;
  size?: number;
}

export interface StartQuestionGeneration {
  lessonId: string;
  topicId: string;
  type: QuestionType;
  difficulty: number;
  count: number;
}

export interface QuestionGenerationJob extends StartQuestionGeneration {
  id: string;
  status: 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED';
  createdCount: number;
  skippedDuplicates: number;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export type QuestionReviewAction = 'approve' | 'reject' | 'retire';
