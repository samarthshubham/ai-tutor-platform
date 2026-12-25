import { act, renderHook } from '@testing-library/react';
import { useDebouncedValue } from './use-debounced-value';

describe('useDebouncedValue', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('updates only after the value stays the same for the delay', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebouncedValue(value, 300),
      {
        initialProps: { value: 'p' },
      },
    );

    rerender({ value: 'ph' });
    act(() => vi.advanceTimersByTime(200));
    rerender({ value: 'pho' });
    act(() => vi.advanceTimersByTime(200));
    expect(result.current).toBe('p');

    act(() => vi.advanceTimersByTime(100));
    expect(result.current).toBe('pho');
  });
});
