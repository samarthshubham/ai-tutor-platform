import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AiOpsApi } from './ai-ops-api';

describe('AiOpsApi', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('requests usage with optional date bounds', () => {
    const api = TestBed.inject(AiOpsApi);
    const http = TestBed.inject(HttpTestingController);
    api.usage().subscribe();
    http.expectOne({ url: '/api/ai/usage', method: 'GET' }).flush([]);
    api
      .usage({ from: '2026-09-07T00:00:00Z', to: '2026-09-09T00:00:00Z' })
      .subscribe();
    const request = http.expectOne((req) => req.url === '/api/ai/usage');
    expect(request.request.params.get('from')).toBe('2026-09-07T00:00:00Z');
    expect(request.request.params.get('to')).toBe('2026-09-09T00:00:00Z');
    request.flush([]);
    http.verify();
  });

  it('requests a page of calls with both filters', () => {
    const api = TestBed.inject(AiOpsApi);
    const http = TestBed.inject(HttpTestingController);
    api
      .calls({ feature: 'GRADING', outcome: 'TIMEOUT', page: 3, size: 20 })
      .subscribe();
    const request = http.expectOne((req) => req.url === '/api/ai/calls');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('feature')).toBe('GRADING');
    expect(request.request.params.get('outcome')).toBe('TIMEOUT');
    expect(request.request.params.get('page')).toBe('3');
    expect(request.request.params.get('size')).toBe('20');
    request.flush({
      content: [],
      page: 3,
      size: 20,
      totalElements: 0,
      totalPages: 0,
    });
    http.verify();
  });
});
