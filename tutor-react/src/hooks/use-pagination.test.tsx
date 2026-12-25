import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { usePagination } from './use-pagination';

function renderAt(url: string) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
  );
  return renderHook(
    () => ({ pagination: usePagination(), location: useLocation() }),
    { wrapper },
  );
}

describe('usePagination', () => {
  it('reads the page from the URL', () => {
    expect(renderAt('/questions?page=2').result.current.pagination[0]).toBe(2);
  });

  it('treats a missing or invalid page as the first page', () => {
    expect(renderAt('/questions').result.current.pagination[0]).toBe(0);
    expect(renderAt('/questions?page=-1').result.current.pagination[0]).toBe(0);
    expect(renderAt('/questions?page=abc').result.current.pagination[0]).toBe(
      0,
    );
  });

  it('writes the page to the URL and keeps other params', () => {
    const { result } = renderAt('/questions?status=DRAFT');

    act(() => result.current.pagination[1](3));
    expect(result.current.location.search).toBe('?status=DRAFT&page=3');

    act(() => result.current.pagination[1](0));
    expect(result.current.location.search).toBe('?status=DRAFT');
  });
});
