import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { QuestionApi } from './question-api';
import { QuestionContent, StartQuestionGeneration } from './question';

describe('QuestionApi', () => {
  it('sends filters, job requests, edits and status changes through the question API', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(QuestionApi);
    const http = TestBed.inject(HttpTestingController);
    const generation: StartQuestionGeneration = {
      lessonId: 'l',
      topicId: 't',
      type: 'MCQ',
      difficulty: 2,
      count: 3,
    };
    const question: QuestionContent = {
      type: 'MCQ',
      difficulty: 2,
      stem: 'How does a leaf get light?',
      options: [
        'Through exposure',
        'From roots',
        'From the soil',
        'From dissolved sugars',
      ],
      correctOption: 0,
      referenceAnswer: null,
      rubric: null,
    };
    api
      .list({
        courseId: 'c',
        status: '',
        source: 'AI',
        page: 2,
        generationJobId: 'job',
      })
      .subscribe();
    http
      .expectOne(
        '/api/questions?courseId=c&source=AI&page=2&generationJobId=job',
      )
      .flush({});
    api.start(generation).subscribe();
    const start = http.expectOne({
      method: 'POST',
      url: '/api/question-generation-jobs',
    });
    expect(start.request.body).toEqual(generation);
    start.flush({});
    api.job('job').subscribe();
    http
      .expectOne({ method: 'GET', url: '/api/question-generation-jobs/job' })
      .flush({});
    api
      .create({ ...question, courseId: 'c', topicId: 't', lessonId: null })
      .subscribe();
    const create = http.expectOne({ method: 'POST', url: '/api/questions' });
    expect(create.request.body).toEqual({
      ...question,
      courseId: 'c',
      topicId: 't',
      lessonId: null,
    });
    create.flush({});
    api.edit('q', question).subscribe();
    const edit = http.expectOne({ method: 'PUT', url: '/api/questions/q' });
    expect(edit.request.body).toEqual(question);
    edit.flush({});
    api.review('q', 'approve').subscribe();
    const approve = http.expectOne({
      method: 'POST',
      url: '/api/questions/q/approve',
    });
    expect(approve.request.body).toBeNull();
    approve.flush({});
    api.review('q', 'reject', 'Two options are plausible.').subscribe();
    const reject = http.expectOne({
      method: 'POST',
      url: '/api/questions/q/reject',
    });
    expect(reject.request.body).toEqual({
      reason: 'Two options are plausible.',
    });
    reject.flush({});
    api.review('q', 'retire').subscribe();
    http
      .expectOne({ method: 'POST', url: '/api/questions/q/retire' })
      .flush({});
    http.verify();
  });
});
