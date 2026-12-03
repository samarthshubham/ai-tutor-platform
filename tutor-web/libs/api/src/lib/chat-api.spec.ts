import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ChatApi } from './chat-api';
import { SseClient } from './sse-client';

describe('ChatApi', () => {
  const base = '/api/chat/conversations';
  const id = 'conversation-a';
  const stream = vi.fn();

  beforeEach(() => {
    stream.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SseClient, useValue: { stream } },
      ],
    });
  });

  it('lists, creates, reads and deletes conversations', () => {
    const api = TestBed.inject(ChatApi);
    const http = TestBed.inject(HttpTestingController);
    api.list().subscribe();
    http.expectOne({ url: base, method: 'GET' }).flush([]);
    api.create('science').subscribe();
    const create = http.expectOne({ url: base, method: 'POST' });
    expect(create.request.body).toEqual({ courseId: 'science' });
    create.flush({});
    api.history(id).subscribe();
    http.expectOne({ url: `${base}/${id}/messages`, method: 'GET' }).flush([]);
    api.delete(id).subscribe();
    http.expectOne({ url: `${base}/${id}`, method: 'DELETE' }).flush(null);
    http.verify();
  });

  it('posts the message over authenticated SSE and emits the chat events', () => {
    const api = TestBed.inject(ChatApi);
    const token = { event: 'token', data: { text: 'Try sketching a leaf.' } };
    const done = { event: 'done', data: { sources: [] } };
    stream.mockReturnValue(of({ event: 'keepalive', data: {} }, token, done));
    const next = vi.fn();

    api.send(id, 'Help with roots', 'jwt').subscribe(next);

    expect(stream).toHaveBeenCalledWith(`${base}/${id}/messages`, {
      method: 'POST',
      body: '{"text":"Help with roots"}',
      headers: {
        Authorization: 'Bearer jwt',
        'Content-Type': 'application/json',
      },
    });
    expect(next.mock.calls).toEqual([[token], [done]]);
  });
});
