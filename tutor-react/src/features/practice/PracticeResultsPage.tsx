import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router';
import { asApiError } from '../../api/errors';
import type { PracticeAttempt, PracticeItem } from '../../api/models';
import { practiceApi } from '../../api/practice-api';
import { queryKeys } from '../../api/query-keys';
import { useSession } from '../../auth/session-context';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { Markdown } from '../../ui/Markdown';
import { MutationError } from '../../ui/MutationError';
import { PageHeader } from '../../ui/PageHeader';
import { StatusChip } from '../../ui/StatusChip';
import { radius } from '../../ui/theme';
import { plural } from '../lessons/word-count';
import { ChoiceResult } from './ChoiceResult';
import { GradeDetails } from './GradeDetails';
import { bubble, eyebrow } from './practice-styles';
import { GradeOverrideDialog } from './GradeOverrideDialog';
import { awaitsGrade } from './practice-status';
import { GRADE_POLL_INTERVAL } from './use-grade-updates';

const panel = {
  display: 'grid',
  gap: 3,
  p: 5,
  bgcolor: 'background.paper',
  border: 1,
  borderColor: 'divider',
  borderRadius: `${radius.card}px`,
} as const;

export function PracticeResultsPage() {
  const { sessionId = '' } = useParams();
  const { user } = useSession();
  const queryClient = useQueryClient();
  const staff = user.role === 'TEACHER' || user.role === 'TUTOR';
  const [overriding, setOverriding] = useState<PracticeAttempt | null>(null);
  const session = useQuery({
    queryKey: queryKeys.practiceSession(sessionId),
    queryFn: () => practiceApi.session(sessionId),
    refetchInterval: (query) =>
      query.state.data && awaitsGrade(query.state.data)
        ? GRADE_POLL_INTERVAL
        : false,
  });
  const reload = () =>
    queryClient.invalidateQueries({
      queryKey: queryKeys.practiceSession(sessionId),
    });
  const regrade = useMutation({
    mutationFn: (id: string) => practiceApi.regrade(id),
    onSuccess: reload,
  });

  if (session.isPending) {
    return <Loading variant="skeleton" label="Loading results…" />;
  }
  if (session.isError) {
    return (
      <ErrorBanner
        error={asApiError(session.error)}
        onRetry={() => void session.refetch()}
      />
    );
  }
  const practice = session.data;
  const graded = practice.items.filter(
    ({ attempt }) => attempt.status === 'GRADED',
  ).length;
  const grading = practice.items.filter(
    ({ attempt }) => attempt.status === 'GRADING',
  ).length;

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <PageHeader
        title={practice.title}
        subtitle={plural(practice.items.length, 'question')}
      >
        {user.role === 'STUDENT' && (
          <>
            <Button variant="outlined" component={RouterLink} to="/practice">
              Back to practice
            </Button>
            {practice.status === 'IN_PROGRESS' && (
              <Button
                variant="contained"
                component={RouterLink}
                to={`/practice/${practice.id}`}
              >
                Continue practice
              </Button>
            )}
          </>
        )}
      </PageHeader>
      {practice.averageScore !== null && (
        <Box
          component="section"
          aria-label="Score summary"
          sx={{
            ...panel,
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 6,
            mb: 6,
          }}
        >
          <Box
            role="img"
            aria-label={`Average score ${practice.averageScore}%`}
            sx={{
              display: 'grid',
              placeItems: 'center',
              flex: 'none',
              width: 88,
              height: 88,
              borderRadius: '50%',
              background: `conic-gradient(var(--mui-palette-success-main) ${practice.averageScore}%, var(--mui-palette-action-selected) 0)`,
            }}
          >
            <Box
              component="span"
              sx={{
                display: 'grid',
                placeItems: 'center',
                width: 68,
                height: 68,
                borderRadius: '50%',
                bgcolor: 'background.paper',
                fontSize: 22,
                fontWeight: 600,
              }}
            >
              {practice.averageScore}%
            </Box>
          </Box>
          <Box sx={{ display: 'grid', gap: 2 }}>
            <strong>Average score {practice.averageScore}%</strong>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
              <StatusChip tone="success">{graded} graded</StatusChip>
              {grading > 0 && (
                <StatusChip tone="info">{grading} grading…</StatusChip>
              )}
            </Box>
          </Box>
        </Box>
      )}
      <Box sx={{ mb: 4 }}>
        <MutationError mutation={regrade} />
      </Box>
      <Box sx={{ display: 'grid', gap: 4 }}>
        {practice.items.length === 0 ? (
          <EmptyState
            title="No questions in this session"
            message="There are no answers to review."
          />
        ) : (
          practice.items.map((item) => (
            <ResultItem
              key={item.attempt.id}
              item={item}
              staff={staff}
              regrading={regrade.isPending}
              onOverride={() => setOverriding(item.attempt)}
              onRegrade={() => regrade.mutate(item.attempt.id)}
            />
          ))
        )}
      </Box>
      {overriding && (
        <GradeOverrideDialog
          attempt={overriding}
          onClose={() => setOverriding(null)}
          onSaved={() => {
            setOverriding(null);
            void reload();
          }}
        />
      )}
    </Box>
  );
}

interface ResultItemProps {
  item: PracticeItem;
  staff: boolean;
  regrading: boolean;
  onOverride: () => void;
  onRegrade: () => void;
}

function ResultItem({
  item,
  staff,
  regrading,
  onOverride,
  onRegrade,
}: ResultItemProps) {
  const { question, attempt } = item;
  const answer = (
    <div>
      <Box component="h3" sx={eyebrow}>
        {staff ? 'Student answer' : 'Your answer'}
      </Box>
      <Box
        component="p"
        sx={{
          ...bubble,
          m: 0,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
        }}
      >
        {attempt.answerText || 'No answer submitted'}
      </Box>
    </div>
  );
  const graded = attempt.status === 'GRADED' && attempt.grade;

  return (
    <Box
      component="article"
      aria-label={`Question ${item.position}`}
      sx={panel}
    >
      <Box component="h2" sx={{ m: 0, fontSize: 16, fontWeight: 600 }}>
        Question {item.position}
      </Box>
      <Box sx={{ fontSize: 16, overflowWrap: 'anywhere' }}>
        <Markdown source={question.stem} />
      </Box>
      {attempt.status !== 'DRAFT' &&
        (question.type === 'MCQ'
          ? (staff || attempt.status === 'GRADED') && (
              <ChoiceResult item={item} />
            )
          : !graded && answer)}
      {staff && question.referenceAnswer && (
        <div>
          <Box component="h3" sx={{ m: 0, mb: 1, fontSize: 14 }}>
            Reference answer
          </Box>
          <Markdown source={question.referenceAnswer} />
        </div>
      )}
      {staff && question.rubric && question.rubric.length > 0 && (
        <div>
          <Box component="h3" sx={{ m: 0, mb: 1, fontSize: 14 }}>
            Question rubric
          </Box>
          <Box component="ul" sx={{ m: 0 }}>
            {question.rubric.map((criterion, index) => (
              <li key={index}>
                {criterion.criterion} ({criterion.maxPoints} points)
              </li>
            ))}
          </Box>
        </div>
      )}
      {attempt.status === 'DRAFT' && (
        <Box component="p" sx={{ m: 0 }}>
          Awaiting submission
        </Box>
      )}
      {attempt.status === 'GRADING' && (
        <Box component="p" role="status" sx={{ m: 0 }}>
          Grading…
        </Box>
      )}
      {attempt.status === 'GRADING_FAILED' && (
        <Box component="p" role="status" sx={{ m: 0 }}>
          Grading failed
        </Box>
      )}
      {graded && (
        <GradeDetails
          grade={graded}
          {...(question.type !== 'MCQ' && { answer })}
        />
      )}
      {staff && attempt.status === 'GRADED' && (
        <Box sx={{ mt: 2 }}>
          <Button variant="outlined" onClick={onOverride}>
            Override grade
          </Button>
        </Box>
      )}
      {staff && attempt.status === 'GRADING_FAILED' && (
        <Box sx={{ mt: 2 }}>
          <Button variant="outlined" disabled={regrading} onClick={onRegrade}>
            Retry grading
          </Button>
        </Box>
      )}
    </Box>
  );
}
