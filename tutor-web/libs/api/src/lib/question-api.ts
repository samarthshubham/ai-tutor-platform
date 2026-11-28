import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Page } from './page';
import {
  CreateQuestion,
  Question,
  QuestionContent,
  QuestionFilters,
  QuestionGenerationJob,
  QuestionReviewAction,
  StartQuestionGeneration,
} from './question';
import { toHttpParams } from './query-params';

@Injectable({ providedIn: 'root' })
export class QuestionApi {
  private readonly http = inject(HttpClient);

  list(filters: QuestionFilters = {}) {
    return this.http.get<Page<Question>>('/api/questions', {
      params: toHttpParams(filters),
    });
  }

  create(question: CreateQuestion) {
    return this.http.post<Question>('/api/questions', question);
  }

  edit(id: string, question: QuestionContent) {
    return this.http.put<Question>(`/api/questions/${id}`, question);
  }

  review(id: string, action: QuestionReviewAction, reason?: string) {
    return this.http.post<Question>(
      `/api/questions/${id}/${action}`,
      action === 'reject' ? { reason } : null,
    );
  }

  start(request: StartQuestionGeneration) {
    return this.http.post<QuestionGenerationJob>(
      '/api/question-generation-jobs',
      request,
    );
  }

  job(id: string) {
    return this.http.get<QuestionGenerationJob>(
      `/api/question-generation-jobs/${id}`,
    );
  }
}
