import { Page, Question, QuestionGenerationJob } from '@tutor-web/api';

export const question: Question = {
  id: 'question-1',
  courseId: 'course-1',
  topicId: 'topic-1',
  lessonId: 'lesson-1',
  type: 'MCQ',
  difficulty: 3,
  stem: 'Which plant part takes in water?',
  options: ['Root', 'Stem', 'Leaf', 'Flower'],
  correctOption: 0,
  referenceAnswer: null,
  rubric: null,
  source: 'AI',
  status: 'DRAFT',
  promptVersion: 'question-generation.v1',
  sourceChunkIds: ['chunk-1'],
  rejectReason: null,
  createdAt: '2026-11-28T00:00:00Z',
};

export const job: QuestionGenerationJob = {
  id: 'job-1',
  lessonId: 'lesson-1',
  topicId: 'topic-1',
  type: 'MCQ',
  difficulty: 3,
  count: 5,
  status: 'PENDING',
  createdCount: 0,
  skippedDuplicates: 0,
  error: null,
  createdAt: '2026-11-28T00:00:00Z',
  finishedAt: null,
};

export function page<T>(content: T[]): Page<T> {
  return {
    content,
    page: 0,
    size: 20,
    totalElements: content.length,
    totalPages: content.length ? 1 : 0,
  };
}
