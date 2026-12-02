import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProgressApi } from './progress-api';

describe('ProgressApi', () => {
  it('scopes student and class reads to the requested identifiers', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(ProgressApi);
    const backend = TestBed.inject(HttpTestingController);
    api.mastery('student', 'course').subscribe();
    backend
      .expectOne({
        method: 'GET',
        url: '/api/students/student/mastery?courseId=course',
      })
      .flush([]);
    api.student('student', 'course').subscribe();
    backend
      .expectOne({
        method: 'GET',
        url: '/api/students/student/progress?courseId=course',
      })
      .flush({});
    api.course('course').subscribe();
    backend
      .expectOne({ method: 'GET', url: '/api/courses/course/progress' })
      .flush({
        studentSummaries: [{ lastActiveAt: null }],
      });
    backend.verify();
  });
});
