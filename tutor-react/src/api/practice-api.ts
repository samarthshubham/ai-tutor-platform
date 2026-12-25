import { apiGet, apiPost, apiPut } from './http';
import type {
  AssignPractice,
  DraftAnswer,
  Page,
  PracticeAttempt,
  PracticeEvent,
  PracticeGrade,
  PracticeSession,
  SessionStatus,
  StartPractice,
} from './models';
import { streamSse } from './sse';

const sessions = '/api/practice-sessions';
const attempts = '/api/attempts';
const DRAFT_TIMEOUT_MS = 10_000;

export interface PracticeSessionFilters {
  page?: number;
  studentId?: string;
  status?: SessionStatus;
}

export const practiceApi = {
  list: (filters: PracticeSessionFilters = {}) =>
    apiGet<Page<PracticeSession>>(sessions, { query: { ...filters } }),
  start: (request: StartPractice) =>
    apiPost<PracticeSession>(sessions, request),
  assign: (request: AssignPractice) =>
    apiPost<PracticeSession>('/api/practice-assignments', request),
  session: (id: string) => apiGet<PracticeSession>(`${sessions}/${id}`),
  attempt: (id: string) => apiGet<PracticeAttempt>(`${attempts}/${id}`),
  saveDraft: (id: string, draft: DraftAnswer) =>
    apiPut<{ draftSavedAt: string }>(`${attempts}/${id}/draft`, draft, {
      timeoutMs: DRAFT_TIMEOUT_MS,
    }),
  submit: (id: string, { draftText, selectedOption }: DraftAnswer) =>
    apiPost<PracticeAttempt>(`${attempts}/${id}/submit`, {
      answerText: draftText,
      selectedOption,
    }),
  submitAll: (id: string) =>
    apiPost<PracticeSession>(`${sessions}/${id}/submit`, null),
  events: (id: string, signal: AbortSignal) =>
    streamSse<PracticeEvent>(`${sessions}/${id}/events`, { signal }),
  override: (id: string, grade: { score: number; feedback: string }) =>
    apiPost<PracticeGrade>(`${attempts}/${id}/grade-override`, grade),
  regrade: (id: string) =>
    apiPost<PracticeAttempt>(`${attempts}/${id}/regrade`, null),
};
