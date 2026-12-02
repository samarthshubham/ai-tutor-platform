import {
  PracticeAttempt,
  PracticeGrade,
  PracticeItem,
  PracticeSession,
} from '@tutor-web/api';

export const draft: PracticeAttempt = {
  id: 'attempt',
  draftText: null,
  selectedOption: null,
  status: 'DRAFT',
  answerText: null,
  draftSavedAt: null,
  submittedAt: null,
  grade: null,
};

export const grade: PracticeGrade = {
  id: 'grade',
  source: 'AI',
  score: 75,
  feedback: 'Describe which direction the gas moves.',
  perCriterion: [
    {
      criterion: 'Describes diffusion',
      points: 1,
      maxPoints: 2,
      comment: 'Explain the direction.',
    },
  ],
  misconceptions: ['Diffusion needs no additional energy.'],
  gradedAt: '2026-11-30T10:00:00Z',
  graderName: null,
};

export const item: PracticeItem = {
  position: 1,
  attempt: draft,
  question: {
    id: 'question',
    type: 'SHORT',
    stem: 'How does carbon dioxide enter most leaves?',
    options: null,
    difficulty: 2,
    topicId: 'topic',
    aiGenerated: false,
    awaitingReview: false,
  },
};

export function practice(attempt = draft): PracticeSession {
  return {
    id: 'session',
    studentId: 'student',
    courseId: 'course',
    mode: 'SELF',
    title: 'Practice: Photosynthesis',
    status:
      attempt.status === 'GRADED'
        ? 'GRADED'
        : attempt.status === 'DRAFT'
          ? 'IN_PROGRESS'
          : 'SUBMITTED',
    assignedBy: null,
    dueAt: null,
    createdAt: '2026-11-30T09:00:00Z',
    completedAt: null,
    averageScore: attempt.grade?.score ?? null,
    items: [{ ...item, attempt }],
  };
}
