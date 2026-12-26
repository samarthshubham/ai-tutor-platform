import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubCypress } from '../../testing/cypress-stub';
import { trackTestData } from './test-data';

type Hook = () => void;
type ResponseListener = (response: {
  statusCode: number;
  body: unknown;
}) => void;

describe('test data tracking', () => {
  let cypress: ReturnType<typeof stubCypress>;
  let before: Hook;
  let after: Hook;

  beforeEach(() => {
    cypress = stubCypress();
    vi.stubGlobal('beforeEach', (hook: Hook) => (before = hook));
    vi.stubGlobal('afterEach', (hook: Hook) => (after = hook));
    trackTestData();
  });

  afterEach(() => vi.unstubAllGlobals());

  function respond(path: string, statusCode: number, body: unknown) {
    const call = cypress.intercept.mock.calls.find(
      ([route]) => (route as { pathname: string }).pathname === path,
    );
    const handler = call?.[1] as (request: {
      on: (event: string, listener: ResponseListener) => void;
    }) => void;
    handler({ on: (_event, listener) => listener({ statusCode, body }) });
  }

  it('records what the app creates and cleans up after every scenario', () => {
    before();
    respond('/api/courses', 201, { id: 'c1' });
    respond('/api/practice-sessions', 400, { id: 'nope' });
    respond('/api/practice-assignments', 201, { id: 's1' });

    after();

    expect(cypress.task).toHaveBeenNthCalledWith(
      1,
      'testData:own',
      [
        { kind: 'course', id: 'c1' },
        { kind: 'session', id: 's1' },
      ],
      { log: false },
    );
    expect(cypress.task).toHaveBeenNthCalledWith(2, 'testData:cleanUp', null, {
      log: false,
      timeout: 180_000,
    });
  });

  it('only cleans up when the scenario created nothing new', () => {
    before();
    after();

    expect(cypress.task).toHaveBeenCalledTimes(1);
    expect(cypress.task).toHaveBeenCalledWith('testData:cleanUp', null, {
      log: false,
      timeout: 180_000,
    });
  });
});
