import { isApiError, NETWORK_ERROR, toApiError } from './errors';

describe('errors', () => {
  it('maps status 0 to the network error', () => {
    expect(toApiError(0, null)).toBe(NETWORK_ERROR);
  });

  it('recognises ApiError values only', () => {
    expect(isApiError({ status: 404, code: 'NOT_FOUND', message: 'x' })).toBe(
      true,
    );
    expect(isApiError({ status: '404', code: 'NOT_FOUND', message: 'x' })).toBe(
      false,
    );
    expect(isApiError(null)).toBe(false);
    expect(isApiError('NOT_FOUND')).toBe(false);
  });
});
