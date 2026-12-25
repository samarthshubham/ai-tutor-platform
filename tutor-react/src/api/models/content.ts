export interface LessonIndexStatus {
  lessonId: string;
  version: number | null;
  status: 'NOT_INDEXED' | 'INDEXING' | 'INDEXED' | 'FAILED';
  chunkCount: number;
  indexedAt: string | null;
  error: string | null;
}

export interface ContentSearchQuery {
  courseId: string;
  query: string;
  lessonId?: string | null;
  topK?: number;
}

export interface ContentSearchResult {
  chunkId: string;
  lessonId: string;
  lessonTitle: string;
  topicId: string;
  text: string;
  score: number;
}
