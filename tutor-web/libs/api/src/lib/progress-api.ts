import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { CourseProgress, StudentProgress, TopicMastery } from './progress';

@Injectable({ providedIn: 'root' })
export class ProgressApi {
  private readonly http = inject(HttpClient);

  mastery(studentId: string, courseId: string) {
    return this.http.get<TopicMastery[]>(`/api/students/${studentId}/mastery`, {
      params: { courseId },
    });
  }

  student(studentId: string, courseId: string) {
    return this.http.get<StudentProgress>(
      `/api/students/${studentId}/progress`,
      {
        params: { courseId },
      },
    );
  }

  course(courseId: string) {
    return this.http.get<CourseProgress>(`/api/courses/${courseId}/progress`);
  }
}
