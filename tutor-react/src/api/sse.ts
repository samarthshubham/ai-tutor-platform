import { errorFromResponse, NETWORK_ERROR } from './errors';
import { apiUrl, authHeaders, notifyUnauthorized } from './http';

export interface SseEvent<T = unknown> {
  event: string;
  data: T;
}

export async function* streamSse<T = unknown>(
  path: string,
  init: RequestInit = {},
): AsyncGenerator<SseEvent<T>> {
  const headers = await authHeaders(path);
  new Headers(init.headers).forEach((value, name) => headers.set(name, value));
  if (!headers.has('Accept')) {
    headers.set('Accept', 'text/event-stream');
  }
  const signal = init.signal ?? undefined;
  let response: Response;
  try {
    response = await fetch(apiUrl(path), { ...init, headers });
  } catch (error) {
    if (signal?.aborted) {
      return;
    }
    throw error instanceof TypeError ? NETWORK_ERROR : error;
  }
  if (!response.ok) {
    if (response.status === 401) {
      notifyUnauthorized();
    }
    throw await errorFromResponse(response);
  }
  if (!response.body) {
    return;
  }
  try {
    yield* readEvents<T>(response.body);
  } catch (error) {
    if (!signal?.aborted) {
      throw error instanceof TypeError ? NETWORK_ERROR : error;
    }
  }
}

async function* readEvents<T>(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<SseEvent<T>> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let eventName = '';
  let dataLines: string[] = [];

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        return;
      }
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line === '') {
          if (dataLines.length > 0) {
            yield {
              event: eventName || 'message',
              data: JSON.parse(dataLines.join('\n')) as T,
            };
          }
          eventName = '';
          dataLines = [];
        } else if (!line.startsWith(':')) {
          const separator = line.indexOf(':');
          const field = separator === -1 ? line : line.slice(0, separator);
          const value =
            separator === -1 ? '' : line.slice(separator + 1).replace(/^ /, '');
          if (field === 'event') {
            eventName = value;
          } else if (field === 'data') {
            dataLines.push(value);
          }
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
