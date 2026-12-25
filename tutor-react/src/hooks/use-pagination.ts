import { useSearchParams } from 'react-router';

const PAGE_PARAM = 'page';

export function usePagination(): [number, (page: number) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const parsed = Number(searchParams.get(PAGE_PARAM));
  const page = Number.isInteger(parsed) && parsed > 0 ? parsed : 0;

  const setPage = (next: number) =>
    setSearchParams((params) => {
      if (next > 0) {
        params.set(PAGE_PARAM, String(next));
      } else {
        params.delete(PAGE_PARAM);
      }
      return params;
    });

  return [page, setPage];
}
