import { Page } from '@tutor-web/api';
import { EMPTY, expand, Observable, reduce } from 'rxjs';

export function allPages<T>(fetch: (page: number) => Observable<Page<T>>) {
  return fetch(0).pipe(
    expand((page) =>
      page.page + 1 < page.totalPages ? fetch(page.page + 1) : EMPTY,
    ),
    reduce((items, page) => items.concat(page.content), [] as T[]),
  );
}
