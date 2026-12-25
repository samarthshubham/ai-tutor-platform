import { apiGet, apiPost, apiPut } from './http';
import type {
  Lesson,
  LessonAction,
  LessonFields,
  Page,
  StaffLesson,
} from './models';

export const lessonApi = {
  list: (courseId: string, page = 0) =>
    apiGet<Page<Lesson>>(`/api/courses/${courseId}/lessons`, {
      query: { page },
    }),
  reviewQueue: (page = 0) =>
    apiGet<Page<StaffLesson>>('/api/lessons', {
      query: { status: 'IN_REVIEW', page },
    }),
  get: (id: string) => apiGet<Lesson>(`/api/lessons/${id}`),
  create: (courseId: string, fields: LessonFields) =>
    apiPost<StaffLesson>(`/api/courses/${courseId}/lessons`, fields),
  update: (id: string, fields: LessonFields) =>
    apiPut<StaffLesson>(`/api/lessons/${id}`, fields),
  transition: (id: string, action: LessonAction, comment?: string) =>
    apiPost<StaffLesson>(
      `/api/lessons/${id}/${action}`,
      comment === undefined ? null : { comment },
    ),
};
