import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EMPTY } from 'rxjs';
import { PracticeApi } from './practice-api';
import { SseClient } from './sse-client';

describe('PracticeApi', () => {
  it('sends the session and attempt requests with the contract payloads', () => {
    const stream = vi.fn().mockReturnValue(EMPTY);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SseClient, useValue: { stream } },
      ],
    });
    const api = TestBed.inject(PracticeApi);
    const http = TestBed.inject(HttpTestingController);
    const start = {
      courseId: 'course',
      topicId: 'topic',
      questionCount: 3,
      mode: 'SELF' as const,
    };
    const draft = { draftText: 'Some text.', selectedOption: null };

    api
      .list({ studentId: 'student', page: 1, status: 'SUBMITTED' })
      .subscribe();
    http
      .expectOne({
        method: 'GET',
        url: '/api/practice-sessions?studentId=student&page=1&status=SUBMITTED',
      })
      .flush({});
    api.start(start).subscribe();
    const startRequest = http.expectOne({
      method: 'POST',
      url: '/api/practice-sessions',
    });
    expect(startRequest.request.body).toEqual(start);
    startRequest.flush({});
    api.session('session').subscribe();
    http
      .expectOne({ method: 'GET', url: '/api/practice-sessions/session' })
      .flush({});
    api.attempt('attempt').subscribe();
    http.expectOne({ method: 'GET', url: '/api/attempts/attempt' }).flush({});
    api.saveDraft('attempt', draft).subscribe();
    const draftRequest = http.expectOne({
      method: 'PUT',
      url: '/api/attempts/attempt/draft',
    });
    expect(draftRequest.request.body).toEqual(draft);
    draftRequest.flush({});
    api.submit('attempt', draft).subscribe();
    const submitRequest = http.expectOne({
      method: 'POST',
      url: '/api/attempts/attempt/submit',
    });
    expect(submitRequest.request.body).toEqual({
      answerText: draft.draftText,
      selectedOption: null,
    });
    submitRequest.flush({});
    api.submitAll('session').subscribe();
    http
      .expectOne({
        method: 'POST',
        url: '/api/practice-sessions/session/submit',
      })
      .flush({});
    api
      .override('attempt', { score: 84, feedback: 'Good explanation.' })
      .subscribe();
    const overrideRequest = http.expectOne({
      method: 'POST',
      url: '/api/attempts/attempt/grade-override',
    });
    expect(overrideRequest.request.body).toEqual({
      score: 84,
      feedback: 'Good explanation.',
    });
    overrideRequest.flush({});
    api.regrade('attempt').subscribe();
    http
      .expectOne({ method: 'POST', url: '/api/attempts/attempt/regrade' })
      .flush({});
    api.events('session', 'student-token').subscribe();
    expect(stream).toHaveBeenCalledExactlyOnceWith(
      '/api/practice-sessions/session/events',
      {
        headers: { Authorization: 'Bearer student-token' },
      },
    );
    http.verify();
  });
});
