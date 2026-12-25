import { errorFromResponse, NETWORK_ERROR } from './errors';

const API_PREFIX = '/api/';

export type Query = Record<
  string,
  string | number | boolean | null | undefined
>;

export interface HttpConfig {
  accessToken: () => Promise<string | null>;
  onUnauthorized: () => void;
}

export interface RequestOptions {
  query?: Query;
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
}

const unconfigured: HttpConfig = {
  accessToken: () => Promise.resolve(null),
  onUnauthorized: () => undefined,
};

let config = unconfigured;
let signInRequested = false;

export function configureHttp(next: HttpConfig): void {
  config = next;
  signInRequested = false;
}

export function resetHttp(): void {
  configureHttp(unconfigured);
}

export function apiUrl(path: string, query: Query = {}): URL {
  const url = new URL(path, window.location.origin);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }
  return url;
}

export async function authHeaders(path: string): Promise<Headers> {
  const headers = new Headers();
  if (path.startsWith(API_PREFIX)) {
    const token = await config.accessToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }
  return headers;
}

export function notifyUnauthorized(): void {
  if (!signInRequested) {
    signInRequested = true;
    config.onUnauthorized();
  }
}

export async function request<T>(
  method: string,
  path: string,
  { query, body, signal, timeoutMs }: RequestOptions = {},
): Promise<T> {
  const headers = await authHeaders(path);
  headers.set('Accept', 'application/json');
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  const signals = [signal, timeoutMs ? AbortSignal.timeout(timeoutMs) : null];
  let response: Response;
  try {
    response = await fetch(apiUrl(path, query), {
      method,
      headers,
      body: body === undefined ? null : JSON.stringify(body),
      signal: AbortSignal.any(signals.filter((s) => s != null)),
    });
  } catch (error) {
    throw error instanceof TypeError ? NETWORK_ERROR : error;
  }
  if (!response.ok) {
    if (response.status === 401 && path.startsWith(API_PREFIX)) {
      notifyUnauthorized();
    }
    throw await errorFromResponse(response);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const apiGet = <T>(path: string, options?: RequestOptions) =>
  request<T>('GET', path, options);

export const apiPost = <T>(
  path: string,
  body?: unknown,
  options?: RequestOptions,
) => request<T>('POST', path, { ...options, body });

export const apiPut = <T>(
  path: string,
  body?: unknown,
  options?: RequestOptions,
) => request<T>('PUT', path, { ...options, body });

export const apiDelete = (path: string, options?: RequestOptions) =>
  request<undefined>('DELETE', path, options);
