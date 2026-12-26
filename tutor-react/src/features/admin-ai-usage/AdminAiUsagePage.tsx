import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { aiOpsApi } from '../../api/ai-ops-api';
import { asApiError } from '../../api/errors';
import {
  AI_FEATURES,
  AI_FEATURE_LABELS,
  AI_OUTCOMES,
  AI_OUTCOME_LABELS,
  type AiCallOutcome,
  type AiCallQuery,
  type AiUsageRange,
} from '../../api/models';
import { queryKeys } from '../../api/query-keys';
import { usePagination } from '../../hooks/use-pagination';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { PageHeader } from '../../ui/PageHeader';
import { Pagination } from '../../ui/Pagination';
import { StatusChip, type StatusTone } from '../../ui/StatusChip';
import { radius } from '../../ui/theme';

const PAGE_SIZE = 20;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const OUTCOME_TONES: Record<AiCallOutcome, StatusTone> = {
  OK: 'success',
  INVALID_OUTPUT: 'error',
  TIMEOUT: 'warning',
  ERROR: 'error',
};
const number = new Intl.NumberFormat('en-US');
const mediumDateTime = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'medium',
});

function oneOf<T extends string>(
  options: readonly T[],
  value: string | null,
): T | '' {
  return options.find((option) => option === value) ?? '';
}

function dateParam(value: string | null): string {
  return value && DATE_PATTERN.test(value) ? value : '';
}

function UsageTable({
  labelledBy,
  children,
}: {
  labelledBy: string;
  children: ReactNode;
}) {
  return (
    <Box
      role="region"
      aria-labelledby={labelledBy}
      tabIndex={0}
      sx={{
        overflowX: 'auto',
        bgcolor: 'background.paper',
        border: 1,
        borderColor: 'divider',
        borderRadius: `${radius.card}px`,
      }}
    >
      <Box
        component="table"
        aria-labelledby={labelledBy}
        sx={{
          width: 1,
          borderCollapse: 'collapse',
          '& th, & td': {
            px: 4,
            py: 3,
            textAlign: 'start',
            borderBottom: 1,
            borderColor: 'divider',
            whiteSpace: 'nowrap',
          },
          '& thead th': {
            fontSize: 12,
            fontWeight: 600,
            color: 'text.secondary',
          },
          '& tbody th': { fontWeight: 500 },
          '& tbody tr:last-of-type > *': { borderBottom: 0 },
          '& .numeric': {
            textAlign: 'end',
            fontVariantNumeric: 'tabular-nums',
          },
        }}
      >
        {children}
      </Box>
    </Box>
  );
}

const sectionTitle = { m: 0, mb: 3, fontSize: 18, fontWeight: 600 } as const;

export function AdminAiUsagePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = usePagination();
  const from = dateParam(searchParams.get('from'));
  const to = dateParam(searchParams.get('to'));
  const feature = oneOf(AI_FEATURES, searchParams.get('feature'));
  const outcome = oneOf(AI_OUTCOMES, searchParams.get('outcome'));
  const [draft, setDraft] = useState({ from, to });
  const [dateError, setDateError] = useState(false);
  const [syncedRange, setSyncedRange] = useState({ from, to });
  if (from !== syncedRange.from || to !== syncedRange.to) {
    setSyncedRange({ from, to });
    setDraft({ from, to });
    setDateError(false);
  }

  const range: AiUsageRange = {
    ...(from && { from: `${from}T00:00:00Z` }),
    ...(to && { to: `${to}T23:59:59.999999Z` }),
  };
  const callQuery: AiCallQuery = {
    page,
    size: PAGE_SIZE,
    ...(feature && { feature }),
    ...(outcome && { outcome }),
  };
  const usage = useQuery({
    queryKey: queryKeys.aiUsage(range),
    queryFn: () => aiOpsApi.usage(range),
  });
  const calls = useQuery({
    queryKey: queryKeys.aiCalls(callQuery),
    queryFn: () => aiOpsApi.calls(callQuery),
  });

  const setParams = (changes: Record<string, string>, resetPage: boolean) =>
    setSearchParams((params) => {
      for (const [name, value] of Object.entries(changes)) {
        if (value) {
          params.set(name, value);
        } else {
          params.delete(name);
        }
      }
      if (resetPage) {
        params.delete('page');
      }
      return params;
    });

  const applyDates = () => {
    const invalid =
      draft.from !== '' && draft.to !== '' && draft.from > draft.to;
    setDateError(invalid);
    if (invalid) {
      return;
    }
    if (draft.from === from && draft.to === to) {
      void usage.refetch();
    } else {
      setSyncedRange(draft);
      setParams({ from: draft.from, to: draft.to }, false);
    }
  };

  return (
    <>
      <PageHeader
        title="AI usage"
        subtitle="Model calls by feature, with tokens, latency and failures."
      />
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 4,
          mb: 6,
        }}
      >
        <Box
          component="form"
          aria-label="Usage date range"
          aria-describedby="usage-range-note"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            applyDates();
          }}
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 3,
          }}
        >
          <TextField
            id="usage-from"
            type="date"
            label="From (UTC)"
            value={draft.from}
            onChange={(event) =>
              setDraft((current) => ({ ...current, from: event.target.value }))
            }
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            id="usage-to"
            type="date"
            label="To (UTC)"
            value={draft.to}
            onChange={(event) =>
              setDraft((current) => ({ ...current, to: event.target.value }))
            }
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <Button type="submit" variant="contained" disabled={usage.isFetching}>
            Apply date range
          </Button>
          <Box
            component="p"
            id="usage-range-note"
            sx={{
              flexBasis: '100%',
              m: 0,
              color: 'text.secondary',
              fontSize: 14,
            }}
          >
            Leave the dates blank for usage totals from the last 7 days.
          </Box>
          {dateError && (
            <Box
              component="p"
              role="alert"
              sx={{
                flexBasis: '100%',
                m: 0,
                color: 'error.main',
                fontSize: 14,
              }}
            >
              The start date must be on or before the end date.
            </Box>
          )}
        </Box>
        <Box
          role="group"
          aria-label="Recent calls filters"
          sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}
        >
          <TextField
            select
            id="call-feature"
            label="Feature"
            value={feature}
            onChange={(event) =>
              setParams({ feature: event.target.value }, true)
            }
            sx={{ minWidth: 200 }}
            slotProps={{
              select: { displayEmpty: true },
              inputLabel: { shrink: true },
            }}
          >
            <MenuItem value="">All features</MenuItem>
            {AI_FEATURES.map((option) => (
              <MenuItem key={option} value={option}>
                {AI_FEATURE_LABELS[option]}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            id="call-outcome"
            label="Outcome"
            value={outcome}
            onChange={(event) =>
              setParams({ outcome: event.target.value }, true)
            }
            sx={{ minWidth: 180 }}
            slotProps={{
              select: { displayEmpty: true },
              inputLabel: { shrink: true },
            }}
          >
            <MenuItem value="">All outcomes</MenuItem>
            {AI_OUTCOMES.map((option) => (
              <MenuItem key={option} value={option}>
                {AI_OUTCOME_LABELS[option]}
              </MenuItem>
            ))}
          </TextField>
        </Box>
      </Box>

      <Box component="section" aria-labelledby="usage-title" sx={{ mb: 8 }}>
        <Box component="h2" id="usage-title" sx={sectionTitle}>
          Usage by feature
        </Box>
        {usage.isPending ? (
          <Loading variant="skeleton" label="Loading usage…" />
        ) : usage.isError ? (
          <ErrorBanner
            error={asApiError(usage.error)}
            onRetry={() => void usage.refetch()}
          />
        ) : usage.data.length === 0 ? (
          <EmptyState
            title="No usage in this range"
            message="Select a different date range."
          />
        ) : (
          <UsageTable labelledBy="usage-title">
            <thead>
              <tr>
                <th scope="col">Feature</th>
                <th scope="col" className="numeric">
                  Calls
                </th>
                <th scope="col" className="numeric">
                  Failures
                </th>
                <th scope="col" className="numeric">
                  Prompt tokens
                </th>
                <th scope="col" className="numeric">
                  Completion tokens
                </th>
                <th scope="col" className="numeric">
                  p50 latency (ms)
                </th>
                <th scope="col" className="numeric">
                  p95 latency (ms)
                </th>
              </tr>
            </thead>
            <tbody>
              {usage.data.map((row) => (
                <tr key={row.feature}>
                  <th scope="row">{AI_FEATURE_LABELS[row.feature]}</th>
                  <td className="numeric">{number.format(row.calls)}</td>
                  <td className="numeric">
                    <StatusChip tone={row.failures ? 'error' : 'neutral'}>
                      {number.format(row.failures)}
                    </StatusChip>
                  </td>
                  <td className="numeric">{number.format(row.promptTokens)}</td>
                  <td className="numeric">
                    {number.format(row.completionTokens)}
                  </td>
                  <td className="numeric">{number.format(row.p50LatencyMs)}</td>
                  <td className="numeric">{number.format(row.p95LatencyMs)}</td>
                </tr>
              ))}
            </tbody>
          </UsageTable>
        )}
      </Box>

      <Box component="section" aria-labelledby="calls-title">
        <Box component="h2" id="calls-title" sx={sectionTitle}>
          Recent calls
        </Box>
        {calls.isPending ? (
          <Loading variant="skeleton" label="Loading recent calls…" />
        ) : calls.isError ? (
          <ErrorBanner
            error={asApiError(calls.error)}
            onRetry={() => void calls.refetch()}
          />
        ) : calls.data.content.length === 0 ? (
          <EmptyState
            title="No matching calls"
            message="Change the filters to see more calls."
          />
        ) : (
          <>
            <UsageTable labelledBy="calls-title">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Feature</th>
                  <th scope="col">Provider</th>
                  <th scope="col">Model</th>
                  <th scope="col">Outcome</th>
                  <th scope="col" className="numeric">
                    Latency (ms)
                  </th>
                </tr>
              </thead>
              <tbody>
                {calls.data.content.map((call) => (
                  <tr key={call.id}>
                    <td>
                      <time dateTime={call.createdAt}>
                        {mediumDateTime.format(new Date(call.createdAt))}
                      </time>
                    </td>
                    <td>{AI_FEATURE_LABELS[call.feature]}</td>
                    <td>{call.provider}</td>
                    <td>
                      <code>{call.model}</code>
                    </td>
                    <td>
                      <StatusChip tone={OUTCOME_TONES[call.outcome]}>
                        {AI_OUTCOME_LABELS[call.outcome]}
                      </StatusChip>
                    </td>
                    <td className="numeric">{number.format(call.latencyMs)}</td>
                  </tr>
                ))}
              </tbody>
            </UsageTable>
            <Pagination page={calls.data} onNavigate={setPage} />
          </>
        )}
      </Box>
    </>
  );
}
