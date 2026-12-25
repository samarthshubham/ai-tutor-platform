import type {
  AiCallQuery,
  AiUsageRange,
  NotificationQuery,
  QuestionFilters,
  UserQuery,
} from './models';
import type { PracticeSessionFilters } from './practice-api';

export const queryKeys = {
  health: ['health'] as const,
  me: ['me'] as const,
  myStudents: ['me', 'students'] as const,
  users: (query: UserQuery) => ['users', query] as const,
  courses: (page: number) => ['courses', { page }] as const,
  allCourses: ['courses', 'all'] as const,
  course: (id: string) => ['courses', id] as const,
  courseStudents: (courseId: string) =>
    ['courses', courseId, 'students'] as const,
  courseLessons: (courseId: string) =>
    ['courses', courseId, 'lessons'] as const,
  lessons: (courseId: string, page: number) =>
    ['courses', courseId, 'lessons', { page }] as const,
  studentSearch: (courseId: string, q: string) =>
    ['courses', courseId, 'student-search', q] as const,
  contentSearch: (courseId: string, query: string) =>
    ['courses', courseId, 'content-search', query] as const,
  reviewQueueAll: ['lessons', 'review'] as const,
  reviewQueue: (page: number) => ['lessons', 'review', { page }] as const,
  lesson: (id: string) => ['lessons', id] as const,
  indexStatus: (lessonId: string) =>
    ['lessons', lessonId, 'index-status'] as const,
  questions: (filters: QuestionFilters) => ['questions', filters] as const,
  generationJob: (id: string) => ['question-generation-jobs', id] as const,
  practiceSessions: (filters: PracticeSessionFilters) =>
    ['practice-sessions', filters] as const,
  practiceSession: (id: string) => ['practice-sessions', id] as const,
  mastery: (studentId: string, courseId: string) =>
    ['students', studentId, 'mastery', courseId] as const,
  studentProgress: (studentId: string, courseId: string) =>
    ['students', studentId, 'progress', courseId] as const,
  courseProgress: (courseId: string) =>
    ['courses', courseId, 'progress'] as const,
  conversations: ['chat', 'conversations'] as const,
  conversationHistory: (id: string) =>
    ['chat', 'conversations', id, 'messages'] as const,
  aiUsage: (range: AiUsageRange) => ['ai', 'usage', range] as const,
  aiCalls: (query: AiCallQuery) => ['ai', 'calls', query] as const,
  notifications: (query: NotificationQuery) =>
    ['notifications', query] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
  notificationPreferences: ['notification-preferences'] as const,
};
