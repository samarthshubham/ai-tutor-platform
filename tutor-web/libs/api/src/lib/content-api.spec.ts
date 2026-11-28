import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ContentApi } from './content-api';

describe('ContentApi', () => {
  it('reads status, requests reindexing, and sends a course-scoped search', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(ContentApi);
    const backend = TestBed.inject(HttpTestingController);
    const status = {
      lessonId: 'lesson',
      version: null,
      status: 'NOT_INDEXED',
      chunkCount: 0,
      indexedAt: null,
      error: null,
    };
    api
      .indexStatus('lesson')
      .subscribe((result) => expect(result).toEqual(status));
    backend
      .expectOne({ method: 'GET', url: '/api/lessons/lesson/index-status' })
      .flush(status);

    api.reindex('lesson').subscribe();
    const reindex = backend.expectOne({
      method: 'POST',
      url: '/api/lessons/lesson/reindex',
    });
    expect(reindex.request.body).toBeNull();
    reindex.flush(null, { status: 202, statusText: 'Accepted' });

    const query = {
      courseId: 'course',
      query: 'roots',
      lessonId: null,
      topK: 5,
    };
    api.search(query).subscribe((results) => expect(results).toEqual([]));
    const search = backend.expectOne({
      method: 'POST',
      url: '/api/content-search',
    });
    expect(search.request.body).toEqual(query);
    search.flush([]);
    backend.verify();
  });
});
