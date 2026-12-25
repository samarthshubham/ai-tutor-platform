import type {
  Course,
  LessonIndexStatus,
  Page,
  PublishedLesson,
  StaffLesson,
} from '../api/models';

export function pageOf<T>(
  content: T[],
  overrides: Partial<Page<T>> = {},
): Page<T> {
  return {
    content,
    page: 0,
    size: 20,
    totalElements: content.length,
    totalPages: content.length ? 1 : 0,
    ...overrides,
  };
}

export function course(overrides: Partial<Course> = {}): Course {
  return {
    id: 'c-1',
    title: 'Plant Science',
    subject: 'Science',
    gradeLevel: 8,
    description: 'How plants grow.',
    teacherId: 't-1',
    teacherName: 'Tara Teacher',
    status: 'ACTIVE',
    topics: [
      { id: 'tp-2', name: 'Roots', position: 2 },
      { id: 'tp-1', name: 'Light', position: 1 },
    ],
    ...overrides,
  };
}

export function staffLesson(overrides: Partial<StaffLesson> = {}): StaffLesson {
  return {
    id: 'l-1',
    courseId: 'c-1',
    topicId: 'tp-1',
    title: 'Photosynthesis',
    bodyMarkdown: '## Plants use light',
    status: 'DRAFT',
    publishedVersion: null,
    reviewComment: null,
    authorId: 't-1',
    updatedAt: '2026-12-20T10:00:00Z',
    publishedAt: null,
    ...overrides,
  };
}

export function publishedLesson(
  overrides: Partial<PublishedLesson> = {},
): PublishedLesson {
  return {
    id: 'l-1',
    courseId: 'c-1',
    topicId: 'tp-1',
    title: 'Photosynthesis',
    bodyMarkdown: '## Plants use light',
    version: 1,
    publishedAt: '2026-12-21T10:00:00Z',
    ...overrides,
  };
}

export function indexStatus(
  overrides: Partial<LessonIndexStatus> = {},
): LessonIndexStatus {
  return {
    lessonId: 'l-1',
    version: 1,
    status: 'INDEXED',
    chunkCount: 3,
    indexedAt: '2026-12-21T10:00:00Z',
    error: null,
    ...overrides,
  };
}

export function itemAt<T>(items: T[], index: number): T {
  const item = items[index];
  if (item === undefined) {
    throw new Error(`No item at ${index}`);
  }
  return item;
}
