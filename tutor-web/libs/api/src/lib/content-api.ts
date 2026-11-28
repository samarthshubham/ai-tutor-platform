import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  ContentSearchQuery,
  ContentSearchResult,
  LessonIndexStatus,
} from './content';

@Injectable({ providedIn: 'root' })
export class ContentApi {
  private readonly http = inject(HttpClient);

  indexStatus(lessonId: string) {
    return this.http.get<LessonIndexStatus>(
      `/api/lessons/${lessonId}/index-status`,
    );
  }

  reindex(lessonId: string) {
    return this.http.post<void>(`/api/lessons/${lessonId}/reindex`, null);
  }

  search(query: ContentSearchQuery) {
    return this.http.post<ContentSearchResult[]>('/api/content-search', query);
  }
}
