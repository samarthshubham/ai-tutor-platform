import { apiGet, apiPost, apiPut } from './http';
import type {
  CreateQuestion,
  Page,
  Question,
  QuestionContent,
  QuestionFilters,
  QuestionGenerationJob,
  QuestionReviewAction,
  StartQuestionGeneration,
} from './models';

export const questionApi = {
  list: (filters: QuestionFilters = {}) =>
    apiGet<Page<Question>>('/api/questions', { query: { ...filters } }),
  create: (question: CreateQuestion) =>
    apiPost<Question>('/api/questions', question),
  edit: (id: string, question: QuestionContent) =>
    apiPut<Question>(`/api/questions/${id}`, question),
  review: (id: string, action: QuestionReviewAction, reason?: string) =>
    apiPost<Question>(
      `/api/questions/${id}/${action}`,
      action === 'reject' ? { reason } : null,
    ),
  start: (request: StartQuestionGeneration) =>
    apiPost<QuestionGenerationJob>('/api/question-generation-jobs', request),
  job: (id: string) =>
    apiGet<QuestionGenerationJob>(`/api/question-generation-jobs/${id}`),
};
