import { NETWORK_ERROR } from './errors';
import { createQueryClient, shouldRetry } from './query-client';

describe('query client', () => {
  it('never retries client errors', () => {
    expect(
      shouldRetry(0, { status: 404, code: 'NOT_FOUND', message: 'x' }),
    ).toBe(false);
    expect(
      shouldRetry(0, { status: 401, code: 'UNAUTHORIZED', message: 'x' }),
    ).toBe(false);
  });

  it('retries server and network errors twice', () => {
    const serverError = { status: 503, code: 'AI_UNAVAILABLE', message: 'x' };
    expect(shouldRetry(0, serverError)).toBe(true);
    expect(shouldRetry(1, NETWORK_ERROR)).toBe(true);
    expect(shouldRetry(2, serverError)).toBe(false);
  });

  it('never retries mutations and does not refetch on focus', () => {
    const defaults = createQueryClient().getDefaultOptions();

    expect(defaults.mutations?.retry).toBe(false);
    expect(defaults.queries?.refetchOnWindowFocus).toBe(false);
    expect(defaults.queries?.retry).toBe(shouldRetry);
  });
});
