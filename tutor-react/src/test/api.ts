import { http, HttpResponse } from 'msw';
import { server } from './server';

export interface RecordedRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  body: unknown;
  headers: Headers;
}

export function recordRequests(
  respond: () => Response = () => HttpResponse.json({}),
): RecordedRequest[] {
  const recorded: RecordedRequest[] = [];
  server.use(
    http.all('*', async ({ request }) => {
      const url = new URL(request.url);
      const text = await request.text();
      recorded.push({
        method: request.method,
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        body: text ? (JSON.parse(text) as unknown) : null,
        headers: request.headers,
      });
      return respond();
    }),
  );
  return recorded;
}

export function call(recorded: RecordedRequest[], index = 0) {
  const request = recorded[index];
  if (!request) {
    throw new Error(`No request recorded at ${index}`);
  }
  const { method, path, query, body } = request;
  return { method, path, query, body };
}
