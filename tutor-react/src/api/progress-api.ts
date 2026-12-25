import { apiGet } from './http';
import type { CourseProgress, StudentProgress, TopicMastery } from './models';

export const progressApi = {
  mastery: (studentId: string, courseId: string) =>
    apiGet<TopicMastery[]>(`/api/students/${studentId}/mastery`, {
      query: { courseId },
    }),
  student: (studentId: string, courseId: string) =>
    apiGet<StudentProgress>(`/api/students/${studentId}/progress`, {
      query: { courseId },
    }),
  course: (courseId: string) =>
    apiGet<CourseProgress>(`/api/courses/${courseId}/progress`),
};
