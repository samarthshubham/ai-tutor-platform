import Box from '@mui/material/Box';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isApiError, toApiError } from '../../api/errors';
import { healthApi } from '../../api/health-api';
import { queryKeys } from '../../api/query-keys';
import { useSession } from '../../auth/session-context';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { PageHeader } from '../../ui/PageHeader';
import { StatusChip } from '../../ui/StatusChip';

export function HomePage() {
  const { user } = useSession();
  const health = useQuery({
    queryKey: queryKeys.health,
    queryFn: healthApi.get,
  });

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.displayName}`}
        subtitle="Your role’s pages will appear in the menu. Until then, here is the system status."
      />
      {health.error ? (
        <ErrorBanner
          error={
            isApiError(health.error) ? health.error : toApiError(500, null)
          }
          onRetry={() => void health.refetch()}
        />
      ) : health.data ? (
        <StatusRow label="API">
          <span data-testid="api-status">
            <StatusChip
              tone={health.data.status === 'UP' ? 'success' : 'error'}
            >
              {health.data.status === 'UP' ? 'Up' : health.data.status}
            </StatusChip>
          </span>
        </StatusRow>
      ) : (
        <Loading label="Checking the API…" />
      )}
      <StatusRow label="Signed in as">
        <span>{user.username}</span>
      </StatusRow>
    </>
  );
}

function StatusRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, py: 2 }}>
      <strong>{label}</strong>
      {children}
    </Box>
  );
}
