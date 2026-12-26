import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRunPrefix } from './run-prefix';
import {
  type CleanupEnvironment,
  createTestDataCleanup,
  registerTestDataCleanup,
  requireLocalStack,
} from './test-data-cleanup';

const urls = {
  apiUrl: 'http://localhost:9190',
  keycloakUrl: 'http://localhost:8180',
};
const NOW = Date.UTC(2026, 11, 26, 6);
const DAY = 24 * 60 * 60 * 1000;

interface FakeCourse {
  title: string;
  status: 'ACTIVE' | 'ARCHIVED';
}

class FakeStack {
  courses = new Map<string, FakeCourse>();
  sessions = new Set<string>();
  calls: string[] = [];
  failNext = new Map<string, number>();
  tokenStatus = 200;

  fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    if (url.pathname.endsWith('/token')) {
      return json(this.tokenStatus, { access_token: 'admin', expires_in: 300 });
    }
    const call = `${method} ${url.pathname}`;
    this.calls.push(call);
    const failures = this.failNext.get(call) ?? 0;
    if (failures > 0) {
      this.failNext.set(call, failures - 1);
      return json(409, {});
    }
    const [, , kind, id, action] = url.pathname.split('/');
    if (kind === 'practice-sessions' && method === 'DELETE') {
      return json(this.sessions.delete(id ?? '') ? 204 : 404, null);
    }
    if (kind === 'courses' && id === undefined) {
      const all = [...this.courses].map(([courseId, c]) => ({
        id: courseId,
        title: c.title,
      }));
      const page = Number(url.searchParams.get('page'));
      return json(200, {
        content: all.slice(page, page + 1),
        totalPages: all.length,
      });
    }
    const course = this.courses.get(id ?? '');
    if (!course) return json(404, {});
    if (action === 'archive') {
      course.status = 'ARCHIVED';
      return json(200, course);
    }
    if (method === 'DELETE') {
      if (course.status !== 'ARCHIVED') return json(409, {});
      this.courses.delete(id ?? '');
      return json(204, null);
    }
    return json(200, course);
  });
}

function json(status: number, body: unknown): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function prefixed(name: string, createdAt = NOW): string {
  return `${createRunPrefix(createdAt)} ${name}`;
}

describe('test data cleanup', () => {
  let stack: FakeStack;
  let env: CleanupEnvironment;
  let running: Set<number>;

  beforeEach(() => {
    stack = new FakeStack();
    running = new Set([1000]);
    env = {
      fetch: stack.fetch as unknown as typeof fetch,
      dir: mkdtempSync(join(tmpdir(), 'tutor-e2e-test-')),
      pid: 1000,
      isRunning: (pid) => running.has(pid),
      now: () => NOW,
      sleep: () => Promise.resolve(),
      log: vi.fn(),
    };
  });

  it('refuses a stack that is not local', () => {
    expect(() =>
      requireLocalStack({ ...urls, apiUrl: 'https://tutor.example.com' }),
    ).toThrow('only runs against a local stack');
    expect(() =>
      requireLocalStack({ ...urls, apiUrl: 'http://127.0.0.1:9190' }),
    ).not.toThrow();
  });

  it('deletes owned sessions first, then archives and deletes owned courses', async () => {
    stack.courses.set('c1', { title: prefixed('Science'), status: 'ACTIVE' });
    stack.sessions.add('s1');
    const cleanup = createTestDataCleanup(urls, env);

    cleanup.own([{ kind: 'course', id: 'c1' }]);
    cleanup.own([
      { kind: 'session', id: 's1' },
      { kind: 'course', id: 'c1' },
    ]);
    const result = await cleanup.cleanUp();

    expect(result).toEqual({ deleted: 2, left: [] });
    expect(stack.calls).toEqual([
      'DELETE /api/practice-sessions/s1',
      'GET /api/courses/c1',
      'POST /api/courses/c1/archive',
      'DELETE /api/courses/c1',
    ]);
    expect(existsSync(join(env.dir, '1000.json'))).toBe(false);
  });

  it('treats resources that are already gone as deleted', async () => {
    const cleanup = createTestDataCleanup(urls, env);
    cleanup.own([
      { kind: 'session', id: 'gone' },
      { kind: 'course', id: 'gone' },
    ]);

    expect(await cleanup.cleanUp()).toEqual({ deleted: 2, left: [] });
  });

  it('never deletes a course whose title lacks the run prefix', async () => {
    stack.courses.set('demo', { title: 'Grade 8 Science', status: 'ACTIVE' });
    const cleanup = createTestDataCleanup(urls, env);
    cleanup.own([{ kind: 'course', id: 'demo' }]);

    expect(await cleanup.cleanUp()).toEqual({ deleted: 0, left: [] });
    expect(stack.courses.has('demo')).toBe(true);
  });

  it('retries work still running and keeps what keeps failing without throwing', async () => {
    stack.sessions.add('busy');
    stack.sessions.add('stuck');
    stack.failNext.set('DELETE /api/practice-sessions/busy', 1);
    stack.failNext.set('DELETE /api/practice-sessions/stuck', 5);
    const cleanup = createTestDataCleanup(urls, env);
    cleanup.own([
      { kind: 'session', id: 'busy' },
      { kind: 'session', id: 'stuck' },
    ]);

    const result = await cleanup.cleanUp();

    expect(result).toEqual({
      deleted: 1,
      left: [{ kind: 'session', id: 'stuck' }],
    });
    expect(
      JSON.parse(readFileSync(join(env.dir, '1000.json'), 'utf8')),
    ).toEqual({
      pid: 1000,
      resources: [{ kind: 'session', id: 'stuck' }],
    });
  });

  it('keeps everything when the stack cannot be reached or signed in to', async () => {
    stack.tokenStatus = 503;
    const cleanup = createTestDataCleanup(urls, env);
    cleanup.own([{ kind: 'session', id: 's1' }]);

    expect((await cleanup.cleanUp()).left).toEqual([
      { kind: 'session', id: 's1' },
    ]);

    stack.fetch.mockRejectedValue(new Error('connect ECONNREFUSED'));
    expect((await cleanup.cleanUp()).left).toEqual([
      { kind: 'session', id: 's1' },
    ]);
    expect(env.log).toHaveBeenCalledWith(
      expect.stringContaining('ECONNREFUSED'),
    );
  });

  it('recovers what dead runs recorded and leaves live runs alone', async () => {
    stack.sessions.add('dead-session');
    stack.courses.set('live-course', {
      title: prefixed('Live', NOW - 2 * DAY),
      status: 'ACTIVE',
    });
    writeFileSync(
      join(env.dir, '2000.json'),
      JSON.stringify({
        pid: 2000,
        resources: [{ kind: 'session', id: 'dead-session' }],
      }),
    );
    writeFileSync(
      join(env.dir, '3000.json'),
      JSON.stringify({
        pid: 3000,
        resources: [{ kind: 'course', id: 'live-course' }],
      }),
    );
    running.add(3000);

    const result = await createTestDataCleanup(urls, env).recover();

    expect(result.deleted).toBe(1);
    expect(stack.sessions.has('dead-session')).toBe(false);
    expect(stack.courses.has('live-course')).toBe(true);
    expect(existsSync(join(env.dir, '2000.json'))).toBe(false);
    expect(existsSync(join(env.dir, '3000.json'))).toBe(true);
  });

  it('deletes unowned prefixed courses older than a day across every page', async () => {
    stack.courses.set('old-1', {
      title: prefixed('Old', NOW - 2 * DAY),
      status: 'ARCHIVED',
    });
    stack.courses.set('new', {
      title: prefixed('New', NOW - 1000),
      status: 'ACTIVE',
    });
    stack.courses.set('demo', { title: 'Grade 8 Science', status: 'ACTIVE' });
    stack.courses.set('old-2', {
      title: prefixed('Older', NOW - 3 * DAY),
      status: 'ACTIVE',
    });

    const result = await createTestDataCleanup(urls, env).recover();

    expect(result.deleted).toBe(2);
    expect([...stack.courses.keys()].sort()).toEqual(['demo', 'new']);
  });

  it('skips the abandoned course check when the list cannot be read', async () => {
    stack.fetch.mockImplementation(async (input) =>
      String(input).endsWith('/token')
        ? json(200, { access_token: 'admin', expires_in: 300 })
        : json(500, {}),
    );

    expect(await createTestDataCleanup(urls, env).recover()).toEqual({
      deleted: 0,
      left: [],
    });
    expect(env.log).toHaveBeenCalledWith(expect.stringContaining('HTTP 500'));
  });

  it('registers the Cypress tasks and recovers at startup', async () => {
    const on = vi.fn();
    const config = { env: urls };
    stack.sessions.add('s1');

    await registerTestDataCleanup(
      on,
      config as unknown as Cypress.PluginConfigOptions,
      env,
    );
    const tasks = on.mock.calls[0]?.[1] as Record<
      string,
      (arg?: unknown) => unknown
    >;
    expect(tasks['testData:own']?.([{ kind: 'session', id: 's1' }])).toBeNull();
    expect(await tasks['testData:cleanUp']?.()).toEqual({
      deleted: 1,
      left: [],
    });
  });
});
