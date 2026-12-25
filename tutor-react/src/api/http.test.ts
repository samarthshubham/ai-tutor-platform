import { http, HttpResponse } from 'msw';
import { recordRequests } from '../test/api';
import { server } from '../test/server';
import { NETWORK_ERROR } from './errors';
import {
  apiDelete,
  apiGet,
  apiPost,
  apiPut,
  configureHttp,
  resetHttp,
} from './http';

afterEach(() => resetHttp());

describe('http', () => {
  it('returns the JSON body of a successful response', async () => {
    server.use(http.get('*/api/me', () => HttpResponse.json({ id: 'u1' })));

    await expect(apiGet('/api/me')).resolves.toEqual({ id: 'u1' });
  });

  it('returns undefined for an empty response', async () => {
    server.use(
      http.delete(
        '*/api/topics/t1',
        () => new HttpResponse(null, { status: 204 }),
      ),
    );

    await expect(apiDelete('/api/topics/t1')).resolves.toBeUndefined();
  });

  it('sends JSON bodies and drops empty query values', async () => {
    const recorded = recordRequests();

    await apiPost(
      '/api/courses',
      { title: 'Science' },
      {
        query: { page: 0, q: '', status: null, role: undefined, unread: false },
      },
    );
    await apiPut('/api/topics/t1', { name: 'Respiration' });

    expect(recorded[0]).toMatchObject({
      method: 'POST',
      path: '/api/courses',
      query: { page: '0', unread: 'false' },
      body: { title: 'Science' },
    });
    expect(recorded[0]?.headers.get('Content-Type')).toBe('application/json');
    expect(recorded[1]).toMatchObject({
      method: 'PUT',
      body: { name: 'Respiration' },
    });
  });

  it('adds the bearer token to API requests only', async () => {
    const recorded = recordRequests();
    configureHttp({
      accessToken: () => Promise.resolve('token-1'),
      onUnauthorized: vi.fn(),
    });

    await apiGet('/api/me');
    await apiGet('/actuator/health');

    expect(recorded[0]?.headers.get('Authorization')).toBe('Bearer token-1');
    expect(recorded[1]?.headers.has('Authorization')).toBe(false);
  });

  it('sends no Authorization header without a token', async () => {
    const recorded = recordRequests();

    await apiGet('/api/me');

    expect(recorded[0]?.headers.has('Authorization')).toBe(false);
  });

  it('turns an API error body into an ApiError', async () => {
    server.use(
      http.post('*/api/courses', () =>
        HttpResponse.json(
          {
            code: 'VALIDATION_FAILED',
            message: 'Check the fields.',
            fields: { title: 'Required' },
          },
          { status: 400 },
        ),
      ),
    );

    await expect(apiPost('/api/courses', {})).rejects.toEqual({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: 'Check the fields.',
      fields: { title: 'Required' },
    });
  });

  it('leaves fields out when the body has none', async () => {
    server.use(
      http.get('*/api/courses/c1', () =>
        HttpResponse.json(
          { code: 'NOT_FOUND', message: 'Not found.' },
          { status: 404 },
        ),
      ),
    );

    await expect(apiGet('/api/courses/c1')).rejects.toEqual({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Not found.',
    });
  });

  it('gives a generic ApiError when the error body is not an API error', async () => {
    server.use(
      http.get(
        '*/api/me',
        () => new HttpResponse('Bad gateway', { status: 502 }),
      ),
    );

    await expect(apiGet('/api/me')).rejects.toEqual({
      status: 502,
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong. Please try again.',
    });
  });

  it('keeps the retry seconds from a 429 response', async () => {
    server.use(
      http.get('*/api/me', () =>
        HttpResponse.json(
          { code: 'RATE_LIMITED', message: 'Slow down.' },
          { status: 429, headers: { 'Retry-After': '30' } },
        ),
      ),
    );

    await expect(apiGet('/api/me')).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 30,
    });
  });

  it('turns a network failure into code NETWORK', async () => {
    server.use(http.get('*/api/me', () => HttpResponse.error()));

    await expect(apiGet('/api/me')).rejects.toBe(NETWORK_ERROR);
  });

  it('starts sign-in once for repeated 401 responses', async () => {
    const onUnauthorized = vi.fn();
    configureHttp({
      accessToken: () => Promise.resolve('expired'),
      onUnauthorized,
    });
    server.use(
      http.get('*/api/me', () =>
        HttpResponse.json(
          { code: 'UNAUTHORIZED', message: 'Sign in.' },
          { status: 401 },
        ),
      ),
    );

    await expect(apiGet('/api/me')).rejects.toMatchObject({ status: 401 });
    await expect(apiGet('/api/me')).rejects.toMatchObject({ status: 401 });

    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('rethrows an abort from the caller unchanged', async () => {
    recordRequests();
    const controller = new AbortController();
    controller.abort();

    await expect(
      apiGet('/api/me', { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('fails with a timeout when the server is slower than timeoutMs', async () => {
    server.use(
      http.put('*/api/attempts/a1/draft', async () => {
        await new Promise((resolve) => setTimeout(resolve, 200));
        return HttpResponse.json({});
      }),
    );

    await expect(
      apiPut('/api/attempts/a1/draft', {}, { timeoutMs: 20 }),
    ).rejects.toMatchObject({ name: 'TimeoutError' });
  });
});
