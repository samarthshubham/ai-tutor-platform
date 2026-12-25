import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import type { ReactNode } from 'react';
import type { ApiError } from '../../api/errors';
import type { QuestionGenerationJob } from '../../api/models';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { radius } from '../../ui/theme';

const queuedTime = new Intl.DateTimeFormat('en-US', { timeStyle: 'short' });

type StepState = 'done' | 'active' | 'failed' | 'waiting';

interface GenerationStepsProps {
  job: QuestionGenerationJob;
  statusError: ApiError | null;
  manualCheck: boolean;
  canRetry: boolean;
  onCheck: () => void;
  onRetry: () => void;
}

export function GenerationSteps({
  job,
  statusError,
  manualCheck,
  canRetry,
  onCheck,
  onRetry,
}: GenerationStepsProps) {
  const writing: StepState =
    job.status === 'DONE'
      ? 'done'
      : job.status === 'FAILED'
        ? 'failed'
        : job.status === 'RUNNING'
          ? 'active'
          : 'waiting';

  return (
    <Box
      component="section"
      aria-label="Generation progress"
      sx={{
        display: 'grid',
        gap: 4,
        p: 5,
        bgcolor: 'background.paper',
        border: 1,
        borderColor: 'divider',
        borderRadius: `${radius.card}px`,
      }}
    >
      <Box
        component="ol"
        sx={{ display: 'grid', gap: 4, m: 0, p: 0, listStyle: 'none' }}
      >
        <Step
          state="done"
          marker="1"
          name="Checking lesson index"
          note="Indexed"
        />
        <Step
          state={job.status === 'PENDING' ? 'active' : 'done'}
          marker="2"
          name="Generation queued"
          note={queuedTime.format(new Date(job.createdAt))}
        />
        <Step
          state={writing}
          marker="3"
          name={
            job.status === 'FAILED'
              ? 'Generation failed'
              : 'Generating questions'
          }
          note={`${job.createdCount} of ${job.count} written`}
        >
          {(job.status === 'RUNNING' || job.status === 'DONE') && (
            <Box
              role="progressbar"
              aria-label="Questions written"
              aria-valuemin={0}
              aria-valuemax={job.count}
              aria-valuenow={job.createdCount}
              sx={{
                gridColumn: '2 / -1',
                height: 6,
                overflow: 'hidden',
                bgcolor: 'action.hover',
                borderRadius: 3,
              }}
            >
              <Box
                component="span"
                sx={{
                  display: 'block',
                  height: 1,
                  width: `${(job.createdCount / job.count) * 100}%`,
                  bgcolor: 'primary.main',
                }}
              />
            </Box>
          )}
        </Step>
      </Box>
      {statusError ? (
        <ErrorBanner error={statusError} onRetry={onCheck} />
      ) : manualCheck ? (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 2,
          }}
        >
          <Box component="p" role="status" sx={{ m: 0 }}>
            Generation is still in progress. Check its status again when ready.
          </Box>
          <Button onClick={onCheck}>Check job status</Button>
        </Box>
      ) : (
        job.status === 'FAILED' && (
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <Box component="p" role="alert" sx={{ m: 0 }}>
              {job.error || 'Question generation failed.'}
            </Box>
            <Button disabled={!canRetry} onClick={onRetry}>
              Try again
            </Button>
          </Box>
        )
      )}
    </Box>
  );
}

const markerColor: Record<StepState, { bg: string; fg: string }> = {
  done: { bg: 'success.main', fg: 'success.contrastText' },
  active: { bg: 'primary.main', fg: 'primary.contrastText' },
  failed: { bg: 'error.main', fg: 'error.contrastText' },
  waiting: { bg: 'action.hover', fg: 'text.secondary' },
};

function Step({
  state,
  marker,
  name,
  note,
  children,
}: {
  state: StepState;
  marker: string;
  name: string;
  note: string;
  children?: ReactNode;
}) {
  return (
    <Box
      component="li"
      data-state={state}
      sx={{
        display: 'grid',
        gridTemplateColumns: '28px 1fr auto',
        alignItems: 'center',
        columnGap: 3,
        rowGap: 2,
      }}
    >
      <Box
        component="span"
        aria-hidden="true"
        sx={{
          display: 'grid',
          placeItems: 'center',
          width: 28,
          height: 28,
          borderRadius: '50%',
          bgcolor: markerColor[state].bg,
          color: markerColor[state].fg,
          fontWeight: 600,
        }}
      >
        {state === 'done' ? (
          <SymbolIcon name="check" />
        ) : state === 'failed' ? (
          <SymbolIcon name="priority_high" />
        ) : (
          marker
        )}
      </Box>
      <Box component="span" sx={{ fontWeight: 600 }}>
        {name}
      </Box>
      <Box component="span" sx={{ color: 'text.secondary' }}>
        {note}
      </Box>
      {children}
    </Box>
  );
}
