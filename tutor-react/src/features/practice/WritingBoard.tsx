import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import {
  useEffect,
  useEffectEvent,
  useReducer,
  useRef,
  type RefObject,
} from 'react';
import { Link as RouterLink } from 'react-router';
import { isApiError, toApiError } from '../../api/errors';
import type { PracticeItem, PracticeSession } from '../../api/models';
import { practiceApi } from '../../api/practice-api';
import { useUnsavedChangesBlocker } from '../../hooks/use-unsaved-changes-blocker';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Markdown } from '../../ui/Markdown';
import { PageHeader } from '../../ui/PageHeader';
import { StatusChip } from '../../ui/StatusChip';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { radius } from '../../ui/theme';
import { plural } from '../lessons/word-count';
import { TYPE_LABEL } from '../questions/question-labels';
import { ChoiceResult } from './ChoiceResult';
import { ProgressBar } from './ProgressBar';
import { GradeDetails } from './GradeDetails';
import { bubble, eyebrow } from './practice-styles';
import {
  boardReducer,
  draftStatus,
  initialBoard,
  type DraftState,
} from './board-reducer';
import {
  answeredCount,
  awaitsGrade,
  shortTime,
  submittedStatus,
} from './practice-status';
import { useDraftAutosave } from './use-draft-autosave';
import { useGradeUpdates } from './use-grade-updates';

const LEAVE_PROMPT = {
  title: 'Leave without saving?',
  message: 'Your answer has unsaved changes. Leave anyway?',
  cancelLabel: 'Stay',
  confirmLabel: 'Leave',
};

const panel = {
  p: 5,
  bgcolor: 'background.paper',
  border: 1,
  borderColor: 'divider',
  borderRadius: `${radius.card}px`,
} as const;

function words(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function excerpt({ question }: PracticeItem): string {
  return question.stem.replace(/[*_`#>]/g, '').trim();
}

export function WritingBoard({ initial }: { initial: PracticeSession }) {
  const [state, dispatch] = useReducer(boardReducer, initial, initialBoard);
  const drafts = useDraftAutosave(state.drafts, dispatch);
  const heading = useRef<HTMLHeadingElement>(null);
  const { session, index, busy, error } = state;
  const active = session.items[index];
  const unsaved = Object.values(state.drafts).some((draft) => draft.dirty);
  const hasDrafts = session.items.some(
    ({ attempt }) => attempt.status === 'DRAFT',
  );
  const answered = answeredCount(session);

  useGradeUpdates(session.id, !busy && awaitsGrade(session), (updated) =>
    dispatch({ type: 'session', session: updated }),
  );

  useUnsavedChangesBlocker(unsaved || busy, LEAVE_PROMPT, async () => {
    if (busy) {
      return 'stay';
    }
    return (await drafts.flushAll()) ? 'leave' : 'ask';
  });

  const saveAll = useEffectEvent(() => void drafts.flushAll());
  useEffect(() => {
    const saveWhenHidden = () => {
      if (document.visibilityState === 'hidden') {
        saveAll();
      }
    };
    document.addEventListener('visibilitychange', saveWhenHidden);
    return () =>
      document.removeEventListener('visibilitychange', saveWhenHidden);
  }, []);

  const refresh = async () => {
    try {
      dispatch({
        type: 'session',
        session: await practiceApi.session(session.id),
      });
      dispatch({ type: 'error', error: null });
    } catch (failure) {
      dispatch({
        type: 'error',
        error: isApiError(failure) ? failure : toApiError(500, null),
      });
    }
  };

  const select = (next: number) => {
    const previous = active?.attempt;
    if (previous?.status === 'DRAFT') {
      void drafts.flush(previous.id);
    }
    dispatch({ type: 'select', index: next });
    heading.current?.focus();
  };

  const submit = async (item?: PracticeItem) => {
    if (busy || (item && item.attempt.status !== 'DRAFT')) {
      return;
    }
    dispatch({ type: 'submitting' });
    try {
      if (item) {
        const id = item.attempt.id;
        const draft = state.drafts[id];
        if (!draft || !(await drafts.flush(id))) {
          return;
        }
        const attempt = await practiceApi.submit(
          id,
          drafts.answer(id) ?? draft.answer,
        );
        dispatch({ type: 'attempt', attempt });
        if (attempt.status === 'GRADED') {
          await refresh();
        }
      } else if (await drafts.flushAll()) {
        dispatch({
          type: 'session',
          session: await practiceApi.submitAll(session.id),
        });
      }
    } catch (failure) {
      const apiError = isApiError(failure) ? failure : toApiError(500, null);
      if (apiError.status === 409 || apiError.status === 0) {
        await refresh();
      }
      dispatch({ type: 'error', error: apiError });
    } finally {
      dispatch({ type: 'submitted' });
    }
  };

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <PageHeader
        title={session.title}
        subtitle={plural(session.items.length, 'question')}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            minWidth: '12rem',
            mr: 2,
          }}
        >
          <ProgressBar
            label="Answered questions"
            value={answered}
            max={session.items.length}
          />
          <Box
            component="span"
            sx={{
              color: 'text.secondary',
              whiteSpace: 'nowrap',
              fontWeight: 600,
              fontSize: 12,
            }}
          >
            {answered} of {session.items.length} answered
          </Box>
        </Box>
        <Button variant="outlined" component={RouterLink} to="/practice">
          Back to practice
        </Button>
        {hasDrafts && (
          <Button
            variant="outlined"
            disabled={busy}
            onClick={() => void submit()}
          >
            Submit all
          </Button>
        )}
        {(!hasDrafts || session.items.length > 1) && (
          <Button component={RouterLink} to={`/practice/${session.id}/results`}>
            View results
          </Button>
        )}
      </PageHeader>
      {error && <ErrorBanner error={error} onRetry={() => void refresh()} />}
      {active && (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              md: 'minmax(14rem, 18rem) minmax(0, 1fr)',
            },
            gap: 6,
            alignItems: 'start',
            mt: error ? 4 : 0,
          }}
        >
          <Box component="nav" aria-label="Questions" sx={{ ...panel, p: 2 }}>
            <Box
              component="ol"
              sx={{ display: 'grid', gap: 1, m: 0, p: 0, listStyle: 'none' }}
            >
              {session.items.map((item, position) => {
                const status =
                  item.attempt.status === 'DRAFT'
                    ? draftStatus(state.drafts[item.attempt.id])
                    : submittedStatus(item.attempt);
                const current = position === index;
                return (
                  <li key={item.attempt.id}>
                    <Button
                      aria-current={current ? 'step' : undefined}
                      onClick={() => select(position)}
                      sx={{
                        width: 1,
                        minHeight: 52,
                        justifyContent: 'space-between',
                        gap: 2,
                        textAlign: 'start',
                        color: 'text.primary',
                        bgcolor: current
                          ? 'rgba(var(--mui-palette-primary-mainChannel) / 0.14)'
                          : undefined,
                      }}
                    >
                      <Box
                        component="span"
                        sx={{
                          display: 'grid',
                          flex: 1,
                          minWidth: 0,
                          gap: '2px',
                        }}
                      >
                        <Box component="span" sx={{ fontSize: 14 }}>
                          Question {item.position}
                        </Box>{' '}
                        <Box
                          component="span"
                          sx={{
                            overflow: 'hidden',
                            color: 'text.secondary',
                            fontSize: 12,
                            fontWeight: 400,
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {excerpt(item)}
                        </Box>
                      </Box>
                      <StatusChip tone={status.tone}>{status.label}</StatusChip>
                    </Button>
                  </li>
                );
              })}
            </Box>
          </Box>
          <Box sx={{ display: 'grid', gap: 4, minWidth: 0 }}>
            <Box
              component="section"
              aria-labelledby="question-heading"
              sx={panel}
            >
              <QuestionPanel
                item={active}
                draft={state.drafts[active.attempt.id]}
                busy={busy}
                headingRef={heading}
                hasPrevious={index > 0}
                onPrevious={() => select(index - 1)}
                onEdit={(answer) => drafts.edit(active.attempt.id, answer)}
                onRetrySave={() => void drafts.flush(active.attempt.id)}
                onSubmit={() => void submit(active)}
              />
            </Box>
            {active.attempt.status === 'GRADED' && active.attempt.grade && (
              <div aria-live="polite">
                <GradeDetails grade={active.attempt.grade} />
              </div>
            )}
          </Box>
        </Box>
      )}
    </Box>
  );
}

interface QuestionPanelProps {
  item: PracticeItem;
  draft: DraftState | undefined;
  busy: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
  hasPrevious: boolean;
  onPrevious: () => void;
  onEdit: (answer: {
    draftText: string | null;
    selectedOption: number | null;
  }) => void;
  onRetrySave: () => void;
  onSubmit: () => void;
}

function QuestionPanel({
  item,
  draft,
  busy,
  headingRef,
  hasPrevious,
  onPrevious,
  onEdit,
  onRetrySave,
  onSubmit,
}: QuestionPanelProps) {
  const { question, attempt } = item;
  const status =
    attempt.status === 'DRAFT' ? draftStatus(draft) : submittedStatus(attempt);
  const text = draft?.answer.draftText ?? '';
  const count = words(text);

  return (
    <>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 2,
          mb: 3,
        }}
      >
        <Box
          component="h2"
          id="question-heading"
          ref={headingRef}
          tabIndex={-1}
          sx={{ ...eyebrow, m: 0, mr: 'auto', fontSize: 12, outline: 'none' }}
        >
          Question {item.position}{' '}
          <Box component="span" sx={{ fontWeight: 700 }}>
            · {TYPE_LABEL[question.type]}
          </Box>
        </Box>
        <StatusChip tone={status.tone}>{status.label}</StatusChip>
        {question.awaitingReview && (
          <StatusChip>AI generated, not yet reviewed</StatusChip>
        )}
      </Box>
      <Box sx={{ mb: 4, fontSize: 22, overflowWrap: 'anywhere' }}>
        <Markdown source={question.stem} />
      </Box>
      {attempt.status === 'DRAFT' ? (
        <>
          {question.options ? (
            <Box
              component="fieldset"
              disabled={busy}
              sx={{ m: 0, mb: 4, p: 0, border: 0 }}
            >
              <Box component="legend" sx={{ mb: 2, fontWeight: 600 }}>
                Choose one option
              </Box>
              {question.options.map((option, optionIndex) => (
                <Box
                  component="label"
                  key={optionIndex}
                  sx={{ display: 'block', my: 2 }}
                >
                  <input
                    type="radio"
                    name="choice"
                    value={optionIndex}
                    checked={draft?.answer.selectedOption === optionIndex}
                    onChange={() =>
                      onEdit({ draftText: null, selectedOption: optionIndex })
                    }
                  />{' '}
                  {option}
                </Box>
              ))}
            </Box>
          ) : (
            <TextField
              label="Your answer"
              multiline
              minRows={8}
              fullWidth
              disabled={busy}
              value={text}
              onChange={(event) =>
                onEdit({ draftText: event.target.value, selectedOption: null })
              }
              slotProps={{ htmlInput: { maxLength: 10_000 } }}
              sx={{ mb: 4 }}
            />
          )}
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 3,
            }}
          >
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 3,
                color: 'text.secondary',
              }}
            >
              {draft && <SaveIndicator draft={draft} onRetry={onRetrySave} />}
              {!question.options && (
                <Box component="p" aria-live="polite" sx={{ m: 0 }}>
                  {plural(count, 'word')}
                </Box>
              )}
            </Box>
            <Box sx={{ display: 'flex', gap: 3 }}>
              {hasPrevious && <Button onClick={onPrevious}>Previous</Button>}
              <Button variant="contained" disabled={busy} onClick={onSubmit}>
                Submit answer
              </Button>
            </Box>
          </Box>
        </>
      ) : (
        <>
          {question.type === 'MCQ' ? (
            <ChoiceResult item={item} />
          ) : (
            <>
              <Box component="h3" sx={eyebrow}>
                Your answer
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
            </>
          )}
          {attempt.status === 'GRADING' && (
            <Box component="p" aria-live="polite" sx={{ mb: 0 }}>
              Grading…
            </Box>
          )}
          {attempt.status === 'GRADING_FAILED' && (
            <Box component="p" role="status" sx={{ mb: 0 }}>
              Grading failed. Your answer is saved.
            </Box>
          )}
        </>
      )}
    </>
  );
}

function SaveIndicator({
  draft,
  onRetry,
}: {
  draft: DraftState;
  onRetry: () => void;
}) {
  const failed = draft.failed && !draft.saving;
  return (
    <>
      <Box
        component="p"
        aria-live="polite"
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 1,
          m: 0,
          color: failed ? 'error.main' : undefined,
        }}
      >
        {draft.saving ? (
          <span>Saving…</span>
        ) : draft.failed ? (
          <span>Not saved.</span>
        ) : !draft.dirty && draft.savedAt ? (
          <>
            <Box
              component="span"
              sx={{ display: 'inline-flex', color: 'secondary.main' }}
            >
              <SymbolIcon name="check" />
            </Box>
            <span>Saved {shortTime.format(new Date(draft.savedAt))}</span>
          </>
        ) : draft.dirty ? (
          <span>Waiting to save…</span>
        ) : null}
      </Box>
      {failed && <Button onClick={onRetry}>Retry</Button>}
    </>
  );
}
