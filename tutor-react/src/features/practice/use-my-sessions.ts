import { useQuery } from '@tanstack/react-query';
import { allPages } from '../../api/all-pages';
import { practiceApi } from '../../api/practice-api';
import { queryKeys } from '../../api/query-keys';

export function useMySessions() {
  return useQuery({
    queryKey: [...queryKeys.practiceSessions({}), 'all'],
    queryFn: () => allPages((page) => practiceApi.list({ page })),
  });
}
