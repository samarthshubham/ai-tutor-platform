import { apiDelete, apiGet, apiPost, apiPut } from './http';
import type {
  Course,
  CreateCourse,
  Enrollment,
  Page,
  Topic,
  UserSummary,
} from './models';

export const courseApi = {
  list: (page = 0) => apiGet<Page<Course>>('/api/courses', { query: { page } }),
  get: (id: string) => apiGet<Course>(`/api/courses/${id}`),
  create: (course: CreateCourse) => apiPost<Course>('/api/courses', course),
  addTopic: (courseId: string, name: string) =>
    apiPost<Topic>(`/api/courses/${courseId}/topics`, { name }),
  updateTopic: ({ id, name, position }: Topic) =>
    apiPut<Topic>(`/api/topics/${id}`, { name, position }),
  deleteTopic: (id: string) => apiDelete(`/api/topics/${id}`),
  students: (courseId: string) =>
    apiGet<UserSummary[]>(`/api/courses/${courseId}/students`),
  searchStudents: (courseId: string, q: string) =>
    apiGet<UserSummary[]>(`/api/courses/${courseId}/student-search`, {
      query: { q },
    }),
  enroll: (courseId: string, studentId: string) =>
    apiPost<Enrollment>(`/api/courses/${courseId}/enrollments`, { studentId }),
  remove: (courseId: string, studentId: string) =>
    apiDelete(`/api/courses/${courseId}/enrollments/${studentId}`),
};
