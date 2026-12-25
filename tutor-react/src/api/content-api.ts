import { apiGet, apiPost } from './http';
import type {
  ContentSearchQuery,
  ContentSearchResult,
  LessonIndexStatus,
} from './models';

export const contentApi = {
  indexStatus: (lessonId: string) =>
    apiGet<LessonIndexStatus>(`/api/lessons/${lessonId}/index-status`),
  reindex: (lessonId: string) =>
    apiPost<undefined>(`/api/lessons/${lessonId}/reindex`, null),
  search: (query: ContentSearchQuery) =>
    apiPost<ContentSearchResult[]>('/api/content-search', query),
};
