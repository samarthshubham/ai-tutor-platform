import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Page } from './page';
import {
  AssignPractice,
  DraftAnswer,
  PracticeAttempt,
  PracticeEvent,
  PracticeGrade,
  PracticeSession,
  SessionStatus,
  StartPractice,
} from './practice';
import { toHttpParams } from './query-params';
import { SseClient } from './sse-client';

const sessions = '/api/practice-sessions';
const attempts = '/api/attempts';

@Injectable({ providedIn: 'root' })
export class PracticeApi {
  private readonly http = inject(HttpClient);
  private readonly sse = inject(SseClient);

  list(
    filters: { page?: number; studentId?: string; status?: SessionStatus } = {},
  ) {
    return this.http.get<Page<PracticeSession>>(sessions, {
      params: toHttpParams(filters),
    });
  }

  start(request: StartPractice) {
    return this.http.post<PracticeSession>(sessions, request);
  }

  assign(request: AssignPractice) {
    return this.http.post<PracticeSession>(
      '/api/practice-assignments',
      request,
    );
  }

  session(id: string) {
    return this.http.get<PracticeSession>(`${sessions}/${id}`);
  }

  attempt(id: string) {
    return this.http.get<PracticeAttempt>(`${attempts}/${id}`);
  }

  saveDraft(id: string, draft: DraftAnswer) {
    return this.http.put<{ draftSavedAt: string }>(
      `${attempts}/${id}/draft`,
      draft,
      { timeout: 10_000 },
    );
  }

  submit(id: string, { draftText, selectedOption }: DraftAnswer) {
    return this.http.post<PracticeAttempt>(`${attempts}/${id}/submit`, {
      answerText: draftText,
      selectedOption,
    });
  }

  submitAll(id: string) {
    return this.http.post<PracticeSession>(`${sessions}/${id}/submit`, null);
  }

  events(id: string, token: string) {
    return this.sse.stream<PracticeEvent>(`${sessions}/${id}/events`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  }

  override(id: string, grade: { score: number; feedback: string }) {
    return this.http.post<PracticeGrade>(
      `${attempts}/${id}/grade-override`,
      grade,
    );
  }

  regrade(id: string) {
    return this.http.post<PracticeAttempt>(`${attempts}/${id}/regrade`, null);
  }
}
