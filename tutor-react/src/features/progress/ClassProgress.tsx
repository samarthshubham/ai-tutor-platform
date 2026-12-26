import { useQuery } from '@tanstack/react-query';
import { asApiError } from '../../api/errors';
import { progressApi } from '../../api/progress-api';
import { queryKeys } from '../../api/query-keys';
import { useSession } from '../../auth/session-context';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { ClassTables } from './ClassTables';

export function ClassProgress({ courseId }: { courseId: string }) {
  const { user } = useSession();
  const progress = useQuery({
    queryKey: queryKeys.courseProgress(courseId),
    queryFn: () => progressApi.course(courseId),
  });
  if (progress.isPending) {
    return <Loading variant="skeleton" label="Loading class progress…" />;
  }
  if (progress.isError) {
    return (
      <ErrorBanner
        error={asApiError(progress.error)}
        onRetry={() => void progress.refetch()}
      />
    );
  }
  return (
    <ClassTables
      progress={progress.data}
      linkStudents={user.role === 'TEACHER'}
    />
  );
}
