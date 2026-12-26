import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { Link as RouterLink, useNavigate } from 'react-router';
import type {
  PracticeSession,
  StudentProgress,
  TopicMastery,
} from '../../api/models';
import { EmptyState } from '../../ui/EmptyState';
import { Markdown } from '../../ui/Markdown';
import { radius } from '../../ui/theme';
import { MasteryBars } from './MasteryBars';
import { ScoreTrend } from './ScoreTrend';
import { decimal, percent } from './mastery-bands';

const mediumDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

const panel = {
  p: 5,
  bgcolor: 'background.paper',
  border: 1,
  borderColor: 'divider',
  borderRadius: `${radius.card}px`,
  '& h2': { m: 0, mb: 4, fontSize: 16, fontWeight: 600 },
} as const;

interface ProgressSummaryProps {
  progress: StudentProgress;
  mastery: TopicMastery[];
  sessions: PracticeSession[];
  student?: boolean;
  showMastery?: boolean;
  starting?: boolean;
  onPractise?: (topicId: string) => void;
}

export function ProgressSummary({
  progress,
  mastery,
  sessions,
  student = false,
  showMastery = true,
  starting = false,
  onPractise,
}: ProgressSummaryProps) {
  const navigate = useNavigate();
  const sessionOfAttempt = new Map(
    sessions.flatMap((session) =>
      session.items.map(({ attempt }) => [attempt.id, session.id] as const),
    ),
  );

  if (progress.attemptsGraded === 0) {
    return (
      <EmptyState
        title="No graded practice yet"
        message={
          student
            ? 'Start a practice session to build your mastery.'
            : 'Progress appears after a practice answer is graded.'
        }
        {...(student && {
          actionLabel: 'Go to practice',
          onAction: () => void navigate('/practice'),
        })}
      />
    );
  }

  return (
    <Box sx={{ display: 'grid', gap: 6 }}>
      <Box
        component="dl"
        aria-label="Practice totals"
        sx={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
          gap: 4,
          m: 0,
        }}
      >
        {[
          ['Completed sessions', progress.sessionsCompleted],
          ['Graded attempts', progress.attemptsGraded],
          ['Average score', `${decimal.format(progress.averageScore)}%`],
        ].map(([label, value]) => (
          <Box key={label} sx={{ ...panel, display: 'grid', gap: 1 }}>
            <Box component="dt" sx={{ color: 'text.secondary' }}>
              {label}
            </Box>
            <Box component="dd" sx={{ m: 0, fontSize: 36 }}>
              {value}
            </Box>
          </Box>
        ))}
      </Box>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            md: showMastery
              ? 'minmax(0, 3fr) minmax(0, 2fr)'
              : 'minmax(0, 1fr)',
          },
          gap: 6,
          alignItems: 'start',
        }}
      >
        {showMastery && (
          <Box component="section" aria-label="Topic mastery" sx={panel}>
            <h2>Topic mastery</h2>
            <MasteryBars topics={mastery} />
          </Box>
        )}
        <Box sx={{ display: 'grid', gap: 4, minWidth: 0 }}>
          <Box component="section" aria-label="Score trend" sx={panel}>
            <h2>Score trend</h2>
            {progress.scoreByDay.length ? (
              <ScoreTrend scores={progress.scoreByDay} />
            ) : (
              <Box component="p" sx={{ m: 0 }}>
                No graded attempts in the last 14 days.
              </Box>
            )}
          </Box>
          <Box
            component="section"
            aria-label="Weak topics"
            sx={{
              ...panel,
              bgcolor: 'rgba(var(--mui-palette-secondary-mainChannel) / 0.12)',
              borderColor: 'transparent',
            }}
          >
            <h2>Weak topics</h2>
            <Box
              component="ul"
              sx={{ display: 'grid', gap: 2, m: 0, p: 0, listStyle: 'none' }}
            >
              {progress.weakTopics.length === 0 ? (
                <li>No weak topics among graded attempts.</li>
              ) : (
                progress.weakTopics.map((topic) => (
                  <Box
                    component="li"
                    key={topic.topicId}
                    sx={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 2,
                    }}
                  >
                    <span>
                      {topic.topicName} · {percent.format(topic.mastery)}
                    </span>
                    {student && (
                      <Button
                        variant="outlined"
                        disabled={starting}
                        aria-label={`Practise this: ${topic.topicName}`}
                        onClick={() => onPractise?.(topic.topicId)}
                      >
                        Practise this
                      </Button>
                    )}
                  </Box>
                ))
              )}
            </Box>
          </Box>
        </Box>
      </Box>
      <Box
        component="section"
        aria-label="Recent attempts"
        sx={{ ...panel, px: 0, '& h2': { ...panel['& h2'], px: 5 } }}
      >
        <h2>Recent attempts</h2>
        <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
          {progress.recentAttempts.length === 0 ? (
            <Box component="li" sx={{ px: 5 }}>
              No recent results available.
            </Box>
          ) : (
            progress.recentAttempts.map((attempt) => {
              const sessionId = sessionOfAttempt.get(attempt.attemptId);
              return (
                <Box
                  component="li"
                  key={attempt.attemptId}
                  sx={{ px: 5, py: 3, borderTop: 1, borderColor: 'divider' }}
                >
                  <Markdown source={attempt.questionStem} />
                  <Box
                    sx={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 2,
                    }}
                  >
                    <Box component="span" sx={{ color: 'text.secondary' }}>
                      {attempt.topicName} · {decimal.format(attempt.score)}% ·{' '}
                      {mediumDate.format(new Date(attempt.gradedAt))}
                    </Box>
                    {sessionId && (
                      <Button
                        component={RouterLink}
                        to={`/practice/${sessionId}/results`}
                        aria-label={`View ${attempt.topicName} result`}
                      >
                        View results
                      </Button>
                    )}
                  </Box>
                </Box>
              );
            })
          )}
        </Box>
      </Box>
    </Box>
  );
}
