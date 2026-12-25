import type { QuestionType, RubricItem } from './question';

export type SessionStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED';
export type AttemptStatus = 'DRAFT' | 'GRADING' | 'GRADED' | 'GRADING_FAILED';

export type StartPractice = {
  courseId: string;
  questionCount: number;
} & ({ mode: 'SELF'; topicId: string } | { mode: 'ADAPTIVE' });

export interface AssignPractice {
  studentId: string;
  courseId: string;
  title: string;
  questionIds: string[];
  dueAt: string | null;
}

export interface DraftAnswer {
  draftText: string | null;
  selectedOption: number | null;
}

export interface PracticeQuestion {
  id: string;
  type: QuestionType;
  difficulty: number;
  stem: string;
  options: string[] | null;
  topicId: string;
  aiGenerated: boolean;
  awaitingReview: boolean;
  referenceAnswer?: string;
  rubric?: RubricItem[];
  correctOption?: number;
}

export interface CriterionScore extends RubricItem {
  points: number;
  comment: string;
}

export interface PracticeGrade {
  id: string;
  source: 'AUTO' | 'AI' | 'HUMAN';
  score: number;
  feedback: string | null;
  perCriterion: CriterionScore[] | null;
  misconceptions: string[] | null;
  gradedAt: string;
  graderName: string | null;
}

export interface PracticeAttempt extends DraftAnswer {
  id: string;
  status: AttemptStatus;
  answerText: string | null;
  draftSavedAt: string | null;
  submittedAt: string | null;
  grade: PracticeGrade | null;
  grades?: PracticeGrade[];
}

export interface PracticeItem {
  position: number;
  question: PracticeQuestion;
  attempt: PracticeAttempt;
}

export interface PracticeSession {
  id: string;
  studentId: string;
  courseId: string;
  mode: 'SELF' | 'ASSIGNED' | 'ADAPTIVE';
  title: string;
  status: SessionStatus;
  assignedBy: string | null;
  dueAt: string | null;
  createdAt: string;
  completedAt: string | null;
  averageScore: number | null;
  items: PracticeItem[];
}

export type PracticeEvent =
  | { attemptId: string; status: 'GRADED'; score: number }
  | { sessionId: string; averageScore: number };
