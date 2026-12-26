import {
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { demoPassword } from './demo-users';
import { runPrefixTime } from './run-prefix';
import type { TestResource } from './test-resources';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const ABANDONED_COURSE_AGE_MS = 24 * 60 * 60 * 1000;
const ATTEMPTS = 3;
const PAGE_SIZE = 100;

export interface StackUrls {
  apiUrl: string;
  keycloakUrl: string;
}

export interface CleanupEnvironment {
  fetch: typeof fetch;
  dir: string;
  pid: number;
  isRunning(pid: number): boolean;
  now(): number;
  sleep(ms: number): Promise<void>;
  log(message: string): void;
}

export interface CleanupResult {
  deleted: number;
  left: TestResource[];
}

interface Ledger {
  pid: number;
  resources: TestResource[];
}

type Outcome = 'deleted' | 'retry' | 'skipped';

interface CoursePage {
  content: { id: string; title: string }[];
  totalPages: number;
}

export function defaultEnvironment(): CleanupEnvironment {
  return {
    fetch: (...args) => fetch(...args),
    dir: join(tmpdir(), 'tutor-e2e-runs'),
    pid: process.pid,
    isRunning: (pid) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch (error) {
        return (error as NodeJS.ErrnoException).code === 'EPERM';
      }
    },
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    log: (message) => console.log(`[test data] ${message}`),
  };
}

export function requireLocalStack(urls: StackUrls): void {
  for (const url of [urls.apiUrl, urls.keycloakUrl]) {
    if (!LOCAL_HOSTS.has(new URL(url).hostname)) {
      throw new Error(
        `Test data cleanup only runs against a local stack, not ${url}`,
      );
    }
  }
}

export function createTestDataCleanup(
  urls: StackUrls,
  env: CleanupEnvironment = defaultEnvironment(),
) {
  requireLocalStack(urls);
  mkdirSync(env.dir, { recursive: true });
  const ownFile = join(env.dir, `${env.pid}.json`);
  let token: { value: string; expiresAt: number } | undefined;

  async function adminToken(): Promise<string> {
    if (token && token.expiresAt > env.now()) return token.value;
    const response = await env.fetch(
      `${urls.keycloakUrl}/realms/tutor/protocol/openid-connect/token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'password',
          client_id: 'tutor-cli',
          username: 'admin1',
          password: demoPassword('admin1'),
        }),
      },
    );
    if (!response.ok) {
      throw new Error(`Admin sign-in returned HTTP ${response.status}`);
    }
    const body = (await response.json()) as {
      access_token: string;
      expires_in: number;
    };
    token = {
      value: body.access_token,
      expiresAt: env.now() + (body.expires_in - 30) * 1000,
    };
    return token.value;
  }

  async function api(method: string, path: string): Promise<Response> {
    return env.fetch(`${urls.apiUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${await adminToken()}` },
    });
  }

  async function deleteSession(id: string): Promise<Outcome> {
    const response = await api('DELETE', `/api/practice-sessions/${id}`);
    if (response.status === 204 || response.status === 404) return 'deleted';
    env.log(`session ${id}: delete returned HTTP ${response.status}`);
    return 'retry';
  }

  async function deleteCourse(id: string): Promise<Outcome> {
    const found = await api('GET', `/api/courses/${id}`);
    if (found.status === 404) return 'deleted';
    if (!found.ok) {
      env.log(`course ${id}: read returned HTTP ${found.status}`);
      return 'retry';
    }
    const course = (await found.json()) as { title: string; status: string };
    if (runPrefixTime(course.title) === undefined) {
      env.log(`course ${id}: title has no run prefix, left in place`);
      return 'skipped';
    }
    if (course.status !== 'ARCHIVED') {
      const archived = await api('POST', `/api/courses/${id}/archive`);
      if (!archived.ok && archived.status !== 409) {
        env.log(`course ${id}: archive returned HTTP ${archived.status}`);
        return 'retry';
      }
    }
    const deleted = await api('DELETE', `/api/courses/${id}`);
    if (deleted.status === 204 || deleted.status === 404) return 'deleted';
    env.log(`course ${id}: delete returned HTTP ${deleted.status}`);
    return 'retry';
  }

  async function deleteOne(resource: TestResource): Promise<Outcome> {
    try {
      return resource.kind === 'session'
        ? await deleteSession(resource.id)
        : await deleteCourse(resource.id);
    } catch (error) {
      env.log(`${resource.kind} ${resource.id}: ${(error as Error).message}`);
      return 'retry';
    }
  }

  async function deleteAll(resources: TestResource[]): Promise<CleanupResult> {
    let pending = [...resources].sort((a, b) =>
      a.kind === b.kind ? 0 : a.kind === 'session' ? -1 : 1,
    );
    let deleted = 0;
    for (let attempt = 1; attempt <= ATTEMPTS && pending.length; attempt++) {
      if (attempt > 1) await env.sleep(1000 * attempt);
      const retry: TestResource[] = [];
      for (const resource of pending) {
        const outcome = await deleteOne(resource);
        if (outcome === 'deleted') deleted++;
        if (outcome === 'retry') retry.push(resource);
      }
      pending = retry;
    }
    return { deleted, left: pending };
  }

  function read(file: string): Ledger | undefined {
    try {
      return JSON.parse(readFileSync(file, 'utf8')) as Ledger;
    } catch {
      return undefined;
    }
  }

  function write(file: string, ledger: Ledger): void {
    if (ledger.resources.length === 0) {
      rmSync(file, { force: true });
      return;
    }
    const temporary = `${file}.${env.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify(ledger));
    renameSync(temporary, file);
  }

  function ownLedger(): Ledger {
    return read(ownFile) ?? { pid: env.pid, resources: [] };
  }

  function own(resources: TestResource[]): void {
    const ledger = ownLedger();
    const known = new Set(ledger.resources.map((r) => `${r.kind}:${r.id}`));
    for (const resource of resources) {
      if (!known.has(`${resource.kind}:${resource.id}`)) {
        ledger.resources.push(resource);
      }
    }
    write(ownFile, ledger);
  }

  async function cleanUp(): Promise<CleanupResult> {
    const result = await deleteAll(ownLedger().resources);
    write(ownFile, { pid: env.pid, resources: result.left });
    if (result.left.length) {
      env.log(
        `left ${result.left.length} for a later run: ${result.left
          .map((r) => `${r.kind} ${r.id}`)
          .join(', ')}`,
      );
    }
    return result;
  }

  async function abandonedCourses(
    liveIds: Set<string>,
  ): Promise<TestResource[]> {
    const found: TestResource[] = [];
    for (let page = 0, totalPages = 1; page < totalPages; page++) {
      const response = await api(
        'GET',
        `/api/courses?page=${page}&size=${PAGE_SIZE}`,
      );
      if (!response.ok) {
        throw new Error(`Course list returned HTTP ${response.status}`);
      }
      const body = (await response.json()) as CoursePage;
      totalPages = body.totalPages;
      for (const course of body.content) {
        const createdAt = runPrefixTime(course.title);
        if (
          createdAt !== undefined &&
          env.now() - createdAt > ABANDONED_COURSE_AGE_MS &&
          !liveIds.has(course.id)
        ) {
          found.push({ kind: 'course', id: course.id });
        }
      }
    }
    return found;
  }

  async function recover(): Promise<CleanupResult> {
    const liveIds = new Set<string>();
    let deleted = 0;
    const left: TestResource[] = [];
    for (const name of readdirSync(env.dir)) {
      if (!name.endsWith('.json')) continue;
      const file = join(env.dir, name);
      const ledger = read(file);
      if (!ledger) continue;
      if (ledger.pid !== env.pid && env.isRunning(ledger.pid)) {
        ledger.resources.forEach((r) => liveIds.add(r.id));
        continue;
      }
      const result = await deleteAll(ledger.resources);
      deleted += result.deleted;
      left.push(...result.left);
      write(file, { pid: ledger.pid, resources: result.left });
    }
    try {
      const result = await deleteAll(await abandonedCourses(liveIds));
      deleted += result.deleted;
      left.push(...result.left);
    } catch (error) {
      env.log(`abandoned course check skipped: ${(error as Error).message}`);
    }
    if (deleted || left.length) {
      env.log(
        `recovered ${deleted} left by earlier runs, ${left.length} remain`,
      );
    }
    return { deleted, left };
  }

  return { own, cleanUp, recover };
}

export function registerTestDataCleanup(
  on: Cypress.PluginEvents,
  config: Cypress.PluginConfigOptions,
  env: CleanupEnvironment = defaultEnvironment(),
): Promise<CleanupResult> {
  const cleanup = createTestDataCleanup(
    {
      apiUrl: String(config.env['apiUrl']),
      keycloakUrl: String(config.env['keycloakUrl']),
    },
    env,
  );
  on('task', {
    'testData:own': (resources: TestResource[]) => {
      cleanup.own(resources);
      return null;
    },
    'testData:cleanUp': () => cleanup.cleanUp(),
  });
  return cleanup.recover();
}
