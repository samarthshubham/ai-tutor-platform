import type { Page } from './models';

export async function allPages<T>(
  load: (page: number) => Promise<Page<T>>,
): Promise<T[]> {
  const first = await load(0);
  const rest = await Promise.all(
    Array.from({ length: Math.max(first.totalPages - 1, 0) }, (_, index) =>
      load(index + 1),
    ),
  );
  return [first, ...rest].flatMap((page) => page.content);
}
