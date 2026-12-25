import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Link from '@mui/material/Link';
import TextField from '@mui/material/TextField';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link as RouterLink } from 'react-router';
import type { Question, QuestionReviewAction } from '../../api/models';
import { questionApi } from '../../api/question-api';
import { MutationError } from '../../ui/MutationError';
import { StatusChip } from '../../ui/StatusChip';
import { radius } from '../../ui/theme';
import { visuallyHidden } from '../../ui/visually-hidden';
import { plural } from '../lessons/word-count';
import { QuestionDialog } from './QuestionDialog';
import {
  STATUS_LABEL,
  STATUS_TONE,
  TYPE_LABEL,
  difficultyLabel,
} from './question-labels';
import { useQuestionSaved } from './use-question-saved';

const LETTERS = ['A', 'B', 'C', 'D'];
const REASON_LIMIT = 500;

const shortcutHint = {
  '&::after': {
    content: 'attr(aria-keyshortcuts)',
    display: 'inline-grid',
    placeItems: 'center',
    minWidth: 20,
    height: 20,
    ml: 2,
    border: '1px solid currentColor',
    borderRadius: `${radius.chip}px`,
    fontSize: 11,
    opacity: 0.8,
  },
} as const;

const tinted = (palette: string, alpha = 0.14) =>
  `rgba(var(--mui-palette-${palette}-mainChannel) / ${alpha})`;

interface QuestionCardProps {
  question: Question;
  editable: boolean;
}

export function QuestionCard({ question, editable }: QuestionCardProps) {
  const saved = useQuestionSaved();
  const [rejecting, setRejecting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState('');
  const reasonInput = useRef<HTMLTextAreaElement>(null);
  const review = useMutation({
    mutationFn: ({
      action,
      reason,
    }: {
      action: QuestionReviewAction;
      reason?: string;
    }) => questionApi.review(question.id, action, reason),
    onSuccess: async (result) => {
      setRejecting(false);
      await saved(result);
    },
  });
  const draft = editable && question.status === 'DRAFT';
  const busy = review.isPending;
  const marks = (question.rubric ?? []).reduce(
    (total, { maxPoints }) => total + maxPoints,
    0,
  );
  const headingId = `question-${question.id}`;

  useEffect(() => {
    if (rejecting) {
      reasonInput.current?.focus();
    }
  }, [rejecting]);

  const showReject = () => {
    setReason('');
    review.reset();
    setRejecting(true);
  };

  const shortcuts = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.target !== event.currentTarget ||
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      !draft ||
      busy
    ) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'a') {
      event.preventDefault();
      review.mutate({ action: 'approve' });
    } else if (key === 'r') {
      event.preventDefault();
      showReject();
    }
  };

  return (
    <Card
      data-testid="question-card"
      aria-labelledby={headingId}
      {...(draft && { tabIndex: 0, 'aria-keyshortcuts': 'A R' })}
      onKeyDown={shortcuts}
      sx={{
        overflowWrap: 'anywhere',
        '&:focus-visible': {
          outline: 2,
          outlineColor: 'primary.main',
          outlineOffset: 2,
        },
      }}
    >
      <Box sx={{ display: 'grid', gap: 4, p: { xs: 4, sm: 5 } }}>
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 2,
          }}
        >
          <StatusChip tone={STATUS_TONE[question.status]}>
            {STATUS_LABEL[question.status]}
          </StatusChip>
          {question.source === 'AI' && (
            <StatusChip tone="info">AI generated</StatusChip>
          )}
          <StatusChip>
            {TYPE_LABEL[question.type]}
            {marks > 0 && ` · ${plural(marks, 'mark')}`}
          </StatusChip>
          <StatusChip>{difficultyLabel(question.difficulty)}</StatusChip>
          {question.lessonId && (
            <Link
              component={RouterLink}
              to={`/lessons/${question.lessonId}`}
              sx={{ fontWeight: 600 }}
            >
              Source lesson
            </Link>
          )}
        </Box>
        <Box
          component="h2"
          id={headingId}
          sx={{ m: 0, fontSize: 16, fontWeight: 600, whiteSpace: 'pre-wrap' }}
        >
          {question.stem}
        </Box>
        {question.options && (
          <Box
            component="ol"
            sx={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))',
              gap: 2,
              m: 0,
              p: 0,
              listStyle: 'none',
            }}
          >
            {question.options.map((option, index) => {
              const correct = index === question.correctOption;
              return (
                <Box
                  component="li"
                  key={index}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3,
                    px: 3,
                    py: 2,
                    border: 1,
                    borderColor: correct ? 'success.main' : 'divider',
                    borderRadius: `${radius.control}px`,
                    bgcolor: correct ? tinted('success') : undefined,
                  }}
                >
                  <Box
                    component="span"
                    aria-hidden="true"
                    sx={{
                      display: 'grid',
                      flex: 'none',
                      placeItems: 'center',
                      width: 24,
                      height: 24,
                      bgcolor: 'action.hover',
                      borderRadius: `${radius.chip}px`,
                      fontWeight: 600,
                    }}
                  >
                    {LETTERS[index]}
                  </Box>
                  <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
                    {option}
                  </Box>
                  {correct && <strong>Correct</strong>}
                </Box>
              );
            })}
          </Box>
        )}
        {question.referenceAnswer && (
          <Box
            component="section"
            sx={{
              px: 4,
              py: 3,
              bgcolor: tinted('success'),
              borderRadius: `${radius.control}px`,
            }}
          >
            <Box
              component="h3"
              sx={{
                m: 0,
                mb: 1,
                fontSize: 14,
                fontWeight: 600,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
              }}
            >
              Reference answer
            </Box>
            <Box component="p" sx={{ m: 0, whiteSpace: 'pre-wrap' }}>
              {question.referenceAnswer}
            </Box>
          </Box>
        )}
        {question.rubric && question.rubric.length > 0 && (
          <Box
            component="table"
            sx={{
              width: 1,
              borderCollapse: 'collapse',
              '& th, & td': { px: 3, py: 2, textAlign: 'start' },
              '& th': { color: 'text.secondary', fontWeight: 600 },
              '& tbody tr': { borderTop: 1, borderColor: 'divider' },
              '& .points': { width: '6rem', textAlign: 'end' },
            }}
          >
            <Box component="caption" sx={visuallyHidden}>
              Rubric
            </Box>
            <thead>
              <tr>
                <th scope="col">Rubric criterion</th>
                <th scope="col" className="points">
                  Marks
                </th>
              </tr>
            </thead>
            <tbody>
              {question.rubric.map((criterion, index) => (
                <tr key={index}>
                  <td>{criterion.criterion}</td>
                  <td className="points">{criterion.maxPoints}</td>
                </tr>
              ))}
            </tbody>
          </Box>
        )}
        {question.rejectReason && (
          <Box component="p" sx={{ m: 0 }}>
            <strong>Rejection reason</strong> {question.rejectReason}
          </Box>
        )}
        <MutationError mutation={review} />
        {draft && rejecting && (
          <Box
            component="form"
            onSubmit={(event) => {
              event.preventDefault();
              const trimmed = reason.trim();
              if (trimmed) {
                review.mutate({ action: 'reject', reason: trimmed });
              }
            }}
            sx={{
              display: 'grid',
              gap: 2,
              p: 4,
              bgcolor: tinted('error'),
              borderRadius: `${radius.control}px`,
            }}
          >
            <TextField
              label="Rejection reason"
              multiline
              minRows={2}
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              inputRef={reasonInput}
              slotProps={{ htmlInput: { maxLength: REASON_LIMIT } }}
              sx={{ bgcolor: 'background.paper' }}
            />
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
              <Button
                disabled={busy}
                onClick={() => {
                  setRejecting(false);
                  review.reset();
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="contained"
                color="error"
                disabled={!reason.trim() || busy}
              >
                Reject question
              </Button>
            </Box>
          </Box>
        )}
      </Box>
      {editable &&
        (question.status === 'DRAFT' || question.status === 'APPROVED') && (
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 2,
              px: { xs: 4, sm: 5 },
              pb: 5,
            }}
          >
            {question.status === 'DRAFT' ? (
              <Button
                variant="contained"
                aria-keyshortcuts="A"
                disabled={busy || rejecting}
                onClick={() => review.mutate({ action: 'approve' })}
                sx={shortcutHint}
              >
                Approve
              </Button>
            ) : (
              <Button
                variant="outlined"
                disabled={busy}
                onClick={() => review.mutate({ action: 'retire' })}
              >
                Retire
              </Button>
            )}
            <Button
              variant="outlined"
              disabled={busy || rejecting}
              onClick={() => setEditing(true)}
            >
              Edit
            </Button>
            {question.status === 'DRAFT' && (
              <Button
                variant="outlined"
                color="error"
                aria-keyshortcuts="R"
                disabled={busy || rejecting}
                onClick={showReject}
                sx={shortcutHint}
              >
                Reject
              </Button>
            )}
          </Box>
        )}
      {editing && (
        <QuestionDialog
          question={question}
          onClose={() => setEditing(false)}
          onSaved={(result) => {
            setEditing(false);
            void saved(result);
          }}
        />
      )}
    </Card>
  );
}
