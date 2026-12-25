import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Tooltip from '@mui/material/Tooltip';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { contentApi } from '../../api/content-api';
import { asApiError } from '../../api/errors';
import type { LessonIndexStatus } from '../../api/models';
import { queryKeys } from '../../api/query-keys';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { MutationError } from '../../ui/MutationError';
import { StatusChip, type StatusTone } from '../../ui/StatusChip';
import { plural } from './word-count';

const POLL_INTERVAL = 2_000;
const POLL_LIMIT = 120_000;

const TONE: Record<LessonIndexStatus['status'], StatusTone> = {
  NOT_INDEXED: 'neutral',
  INDEXING: 'info',
  INDEXED: 'success',
  FAILED: 'error',
};

function sameFailure(status: LessonIndexStatus, failure: LessonIndexStatus) {
  return (
    status.status === 'FAILED' &&
    status.version === failure.version &&
    status.error === failure.error
  );
}

interface LessonIndexChipProps {
  lessonId: string;
  publishedVersion: number | null;
}

export function LessonIndexChip({
  lessonId,
  publishedVersion,
}: LessonIndexChipProps) {
  const queryClient = useQueryClient();
  const [queuedFailure, setQueuedFailure] = useState<LessonIndexStatus | null>(
    null,
  );
  const pollingSince = useRef<number | null>(null);
  const index = useQuery({
    queryKey: [...queryKeys.indexStatus(lessonId), { publishedVersion }],
    queryFn: () => contentApi.indexStatus(lessonId),
    refetchInterval: (query) => {
      const status = query.state.data;
      if (!status) {
        return false;
      }
      const waiting =
        (queuedFailure !== null && sameFailure(status, queuedFailure)) ||
        status.status === 'INDEXING' ||
        (status.status === 'NOT_INDEXED' && publishedVersion !== null);
      if (!waiting) {
        pollingSince.current = null;
        return false;
      }
      pollingSince.current ??= Date.now();
      return Date.now() - pollingSince.current < POLL_LIMIT
        ? POLL_INTERVAL
        : false;
    },
  });

  if (queuedFailure && index.data && !sameFailure(index.data, queuedFailure)) {
    setQueuedFailure(null);
  }

  const reindex = useMutation({
    mutationFn: (current: LessonIndexStatus) =>
      contentApi.reindex(current.lessonId),
    onSuccess: async (_, current) => {
      setQueuedFailure(current);
      pollingSince.current = null;
      await queryClient.invalidateQueries({
        queryKey: queryKeys.indexStatus(lessonId),
      });
    },
  });

  if (index.isError) {
    return (
      <ErrorBanner
        error={asApiError(index.error)}
        onRetry={() => {
          setQueuedFailure(null);
          void index.refetch();
        }}
      />
    );
  }
  if (!index.data) {
    return <span role="status">Loading index status…</span>;
  }
  const status =
    queuedFailure && sameFailure(index.data, queuedFailure)
      ? { ...index.data, status: 'INDEXING' as const }
      : index.data;

  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <span role="status">
          <StatusChip tone={TONE[status.status]}>
            <IndexLabel status={status} />
          </StatusChip>
        </span>
        {status.status === 'FAILED' && (
          <Tooltip title={status.error ?? ''}>
            <span>
              <Button
                disabled={reindex.isPending}
                onClick={() => reindex.mutate(status)}
              >
                Reindex
              </Button>
            </span>
          </Tooltip>
        )}
      </Box>
      <MutationError mutation={reindex} />
    </>
  );
}

function IndexLabel({ status }: { status: LessonIndexStatus }) {
  switch (status.status) {
    case 'NOT_INDEXED':
      return 'Not indexed';
    case 'INDEXING':
      return (
        <Box
          component="span"
          sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}
        >
          <CircularProgress size={14} aria-hidden="true" />
          Indexing
        </Box>
      );
    case 'INDEXED':
      return `Indexed · ${plural(status.chunkCount, 'chunk')}`;
    case 'FAILED':
      return 'Indexing failed';
  }
}
