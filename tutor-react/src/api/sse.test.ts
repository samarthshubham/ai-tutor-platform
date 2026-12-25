import { http, HttpResponse } from 'msw';
import { recordRequests } from '../test/api';
import { server } from '../test/server';
import { NETWORK_ERROR } from './errors';
import { configureHttp, resetHttp } from './http';
import { streamSse, type SseEvent } from './sse';

afterEach(() => resetHttp());

function streamOf(...chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
      controller.close();
    },
  });
}

function serve(...chunks: string[]) {
  server.use(
    http.all('*/api/stream', () => new HttpResponse(streamOf(...chunks))),
  );
}

async function collect<T>(events: AsyncGenerator<SseEvent<T>>) {
  const received: SseEvent<T>[] = [];
  for await (const event of events) {
    received.push(event);
  }
  return received;
}

describe('streamSse', () => {
  it('yields parsed events and ends with the stream', async () => {
    serve(
      'event: token\ndata: {"text":"Hi"}\n\n',
      'event: done\ndata: {"sources":[]}\n\n',
    );

    await expect(collect(streamSse('/api/stream'))).resolves.toEqual([
      { event: 'token', data: { text: 'Hi' } },
      { event: 'done', data: { sources: [] } },
    ]);
  });

  it('ignores comment lines', async () => {
    serve(': keep-alive\n\nevent: token\ndata: {"text":"a"}\n\n');

    await expect(collect(streamSse('/api/stream'))).resolves.toEqual([
      { event: 'token', data: { text: 'a' } },
    ]);
  });

  it('joins events split across chunks and CRLF line endings', async () => {
    serve('event: tok', 'en\r\ndata: {"te', 'xt":"b"}\r\n\r\n');

    await expect(collect(streamSse('/api/stream'))).resolves.toEqual([
      { event: 'token', data: { text: 'b' } },
    ]);
  });

  it('names unnamed events "message" and joins multi-line data', async () => {
    serve('data: [1,\ndata: 2]\n\n');

    await expect(collect(streamSse('/api/stream'))).resolves.toEqual([
      { event: 'message', data: [1, 2] },
    ]);
  });

  it('drops an unfinished event at the end of the stream', async () => {
    serve('event: token\ndata: {"text":"a"}');

    await expect(collect(streamSse('/api/stream'))).resolves.toEqual([]);
  });

  it('ends at once when the response has no body', async () => {
    server.use(http.all('*/api/stream', () => new HttpResponse(null)));

    await expect(collect(streamSse('/api/stream'))).resolves.toEqual([]);
  });

  it('sends the request options, the token and asks for an event stream', async () => {
    const recorded = recordRequests(() => new HttpResponse(streamOf()));
    configureHttp({
      accessToken: () => Promise.resolve('t1'),
      onUnauthorized: vi.fn(),
    });

    await collect(
      streamSse('/api/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'Why?' }),
      }),
    );

    const [request] = recorded;
    expect(request?.method).toBe('POST');
    expect(request?.body).toEqual({ text: 'Why?' });
    expect(request?.headers.get('Accept')).toBe('text/event-stream');
    expect(request?.headers.get('Authorization')).toBe('Bearer t1');
  });

  it('keeps an Accept header the caller sets', async () => {
    const recorded = recordRequests(() => new HttpResponse(streamOf()));

    await collect(
      streamSse('/api/stream', { headers: { Accept: 'application/json' } }),
    );

    expect(recorded[0]?.headers.get('Accept')).toBe('application/json');
  });

  it('stops without an error when the caller aborts', async () => {
    let close: () => void = () => undefined;
    server.use(
      http.all('*/api/stream', () => {
        const encoder = new TextEncoder();
        return new HttpResponse(
          new ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode('data: 1\n\n'));
              close = () =>
                controller.error(new DOMException('aborted', 'AbortError'));
            },
          }),
        );
      }),
    );
    const controller = new AbortController();
    const received: unknown[] = [];

    for await (const event of streamSse('/api/stream', {
      signal: controller.signal,
    })) {
      received.push(event.data);
      controller.abort();
      close();
    }

    expect(received).toEqual([1]);
  });

  it('cancels the response body when the reader leaves the loop early', async () => {
    let cancelled = false;
    server.use(
      http.all('*/api/stream', () => {
        const encoder = new TextEncoder();
        return new HttpResponse(
          new ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode('data: 1\n\ndata: 2\n\n'));
            },
            cancel() {
              cancelled = true;
            },
          }),
        );
      }),
    );

    for await (const event of streamSse('/api/stream')) {
      expect(event.data).toBe(1);
      break;
    }

    await vi.waitFor(() => expect(cancelled).toBe(true));
  });

  it('does not report an error when aborted before the response', async () => {
    recordRequests(() => new HttpResponse(streamOf()));
    const controller = new AbortController();
    controller.abort();

    await expect(
      collect(streamSse('/api/stream', { signal: controller.signal })),
    ).resolves.toEqual([]);
  });

  it('turns an error response into an ApiError', async () => {
    server.use(
      http.all('*/api/stream', () =>
        HttpResponse.json(
          { code: 'NOT_FOUND', message: 'Gone.' },
          { status: 404 },
        ),
      ),
    );

    await expect(collect(streamSse('/api/stream'))).rejects.toEqual({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Gone.',
    });
  });

  it('keeps the retry seconds from a 429 response', async () => {
    server.use(
      http.all('*/api/stream', () =>
        HttpResponse.json(
          { code: 'RATE_LIMITED', message: 'Wait.' },
          { status: 429, headers: { 'Retry-After': '12' } },
        ),
      ),
    );

    await expect(collect(streamSse('/api/stream'))).rejects.toMatchObject({
      retryAfterSeconds: 12,
    });
  });

  it('gives a generic ApiError when the error body is not JSON', async () => {
    server.use(
      http.all('*/api/stream', () => new HttpResponse('oops', { status: 500 })),
    );

    await expect(collect(streamSse('/api/stream'))).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
    });
  });

  it('starts sign-in on a 401', async () => {
    const onUnauthorized = vi.fn();
    configureHttp({ accessToken: () => Promise.resolve('x'), onUnauthorized });
    server.use(
      http.all('*/api/stream', () =>
        HttpResponse.json(
          { code: 'UNAUTHORIZED', message: 'Sign in.' },
          { status: 401 },
        ),
      ),
    );

    await expect(collect(streamSse('/api/stream'))).rejects.toMatchObject({
      status: 401,
    });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('turns a network failure into code NETWORK', async () => {
    server.use(http.all('*/api/stream', () => HttpResponse.error()));

    await expect(collect(streamSse('/api/stream'))).rejects.toBe(NETWORK_ERROR);
  });

  it('reports data that is not JSON as it is', async () => {
    serve('data: not json\n\n');

    await expect(collect(streamSse('/api/stream'))).rejects.toBeInstanceOf(
      SyntaxError,
    );
  });
});
