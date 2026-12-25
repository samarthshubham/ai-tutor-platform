import { useQuery } from '@tanstack/react-query';
import { allPages } from '../../api/all-pages';
import { courseApi } from '../../api/course-api';
import { queryKeys } from '../../api/query-keys';

export function useAllCourses() {
  return useQuery({
    queryKey: queryKeys.allCourses,
    queryFn: () => allPages((page) => courseApi.list(page)),
  });
}
