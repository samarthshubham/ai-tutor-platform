import Button from '@mui/material/Button';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink, useParams } from 'react-router';
import { asApiError } from '../../api/errors';
import { practiceApi } from '../../api/practice-api';
import { queryKeys } from '../../api/query-keys';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { WritingBoard } from './WritingBoard';

export function WritingBoardPage() {
  const { sessionId = '' } = useParams();
  const session = useQuery({
    queryKey: queryKeys.practiceSession(sessionId),
    queryFn: () => practiceApi.session(sessionId),
    staleTime: Infinity,
    refetchOnMount: 'always',
  });

  if (session.isPending) {
    return <Loading variant="skeleton" label="Loading practice…" />;
  }
  if (session.isError) {
    return (
      <ErrorBanner
        error={asApiError(session.error)}
        onRetry={() => void session.refetch()}
      />
    );
  }
  if (session.data.items.length === 0) {
    return (
      <>
        <EmptyState
          title="No questions in this session"
          message="Return to practice to select another session."
        />
        <Button component={RouterLink} to="/practice">
          Back to practice
        </Button>
      </>
    );
  }
  return <WritingBoard key={session.data.id} initial={session.data} />;
}
