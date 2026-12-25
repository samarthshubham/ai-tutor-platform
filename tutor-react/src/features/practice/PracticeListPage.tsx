import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { allPages } from '../../api/all-pages';
import { asApiError } from '../../api/errors';
import type { PracticeSession } from '../../api/models';
import { practiceApi } from '../../api/practice-api';
import { queryKeys } from '../../api/query-keys';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { PageHeader } from '../../ui/PageHeader';
import { StatusChip } from '../../ui/StatusChip';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { radius } from '../../ui/theme';
import { StartPracticeDialog } from './StartPracticeDialog';
import { ProgressBar } from './ProgressBar';
import {
  SESSION_GROUPS,
  answeredCount,
  shortDate,
  type SessionGroup,
} from './practice-status';

function sessionMeta(session: PracticeSession): string {
  const parts =
    session.mode === 'ASSIGNED'
      ? [
          'Assigned',
          ...(session.dueAt
            ? [`Due ${shortDate.format(new Date(session.dueAt))}`]
            : []),
        ]
      : [
          session.mode === 'ADAPTIVE' ? 'Adaptive' : 'Topic practice',
          shortDate.format(new Date(session.createdAt)),
        ];
  if (session.averageScore !== null) {
    parts.push(`${session.averageScore}%`);
  }
  return parts.join(' · ');
}

export function PracticeListPage() {
  const [starting, setStarting] = useState(false);
  const sessions = useQuery({
    queryKey: [...queryKeys.practiceSessions({}), 'all'],
    queryFn: () => allPages((page) => practiceApi.list({ page })),
  });

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <PageHeader
        title="Practice"
        subtitle="Sessions you started and practice your tutor assigned."
      >
        {sessions.data?.length !== 0 && (
          <Button
            variant="contained"
            startIcon={<SymbolIcon name="add" />}
            onClick={() => setStarting(true)}
          >
            Start practice
          </Button>
        )}
      </PageHeader>
      {sessions.isPending ? (
        <Loading variant="skeleton" label="Loading practice…" />
      ) : sessions.isError ? (
        <ErrorBanner
          error={asApiError(sessions.error)}
          onRetry={() => void sessions.refetch()}
        />
      ) : sessions.data.length === 0 ? (
        <EmptyState
          title="No practice sessions yet"
          message="Start practice to choose a course and topic."
          icon="edit"
          actionLabel="Start practice"
          onAction={() => setStarting(true)}
        />
      ) : (
        <Box sx={{ display: 'grid', gap: 6 }}>
          {SESSION_GROUPS.map((group) => (
            <SessionGroupList
              key={group.status}
              group={group}
              sessions={sessions.data.filter(
                ({ status }) => status === group.status,
              )}
            />
          ))}
        </Box>
      )}
      {starting && <StartPracticeDialog onClose={() => setStarting(false)} />}
    </Box>
  );
}

function SessionGroupList({
  group,
  sessions,
}: {
  group: SessionGroup;
  sessions: PracticeSession[];
}) {
  return (
    <section aria-label={group.title}>
      <Box
        component="h2"
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          m: 0,
          mb: 3,
          fontSize: 22,
          fontWeight: 600,
        }}
      >
        {group.title}
        <Box
          component="span"
          sx={{
            px: 2,
            py: '2px',
            bgcolor: 'action.hover',
            borderRadius: `${radius.chip}px`,
            color: 'text.secondary',
            fontSize: 12,
          }}
        >
          {sessions.length}
        </Box>
      </Box>
      <Box
        component="ul"
        sx={{
          display: 'grid',
          m: 0,
          p: 0,
          listStyle: 'none',
          overflow: 'hidden',
          bgcolor: 'background.paper',
          border: 1,
          borderColor: 'divider',
          borderRadius: `${radius.card}px`,
          '& > li': {
            display: 'grid',
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr) auto',
              sm: 'minmax(0, 1fr) minmax(8rem, 14rem) auto 5rem',
            },
            alignItems: 'center',
            gap: 4,
            px: 5,
            py: 4,
            borderTop: 1,
            borderColor: 'divider',
          },
          '& > li:first-of-type': { borderTop: 0 },
        }}
      >
        {sessions.length === 0 ? (
          <Box
            component="li"
            sx={{ display: 'block !important', color: 'text.secondary' }}
          >
            No sessions
          </Box>
        ) : (
          sessions.map((session) => {
            const done = answeredCount(session);
            const to =
              group.status === 'IN_PROGRESS'
                ? `/practice/${session.id}`
                : `/practice/${session.id}/results`;
            return (
              <li key={session.id}>
                <Box
                  sx={{
                    display: 'grid',
                    gap: '2px',
                    minWidth: 0,
                    overflowWrap: 'anywhere',
                  }}
                >
                  <Link
                    component={RouterLink}
                    to={to}
                    color="text.primary"
                    underline="hover"
                    sx={{ fontWeight: 600 }}
                  >
                    {session.title}
                  </Link>
                  <Box component="span" sx={{ color: 'text.secondary' }}>
                    {sessionMeta(session)}
                  </Box>
                </Box>
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 2,
                    gridColumn: { xs: '1 / -1', sm: 'auto' },
                    order: { xs: 3, sm: 0 },
                  }}
                >
                  <ProgressBar
                    label="Answered questions"
                    value={done}
                    max={session.items.length}
                  />
                  <Box
                    component="span"
                    sx={{
                      color: 'text.secondary',
                      fontSize: 12,
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {done} of {session.items.length}
                  </Box>
                </Box>
                <StatusChip tone={group.tone}>{group.chip}</StatusChip>
                <Link
                  component={RouterLink}
                  to={to}
                  aria-label={`${group.action} ${session.title}`}
                  underline="hover"
                  sx={{ fontWeight: 600, textAlign: 'end' }}
                >
                  {group.action}
                </Link>
              </li>
            );
          })
        )}
      </Box>
    </section>
  );
}
