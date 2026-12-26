import { zodResolver } from '@hookform/resolvers/zod';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { asApiError } from '../../api/errors';
import type { PracticeAttempt, PracticeGrade } from '../../api/models';
import { practiceApi } from '../../api/practice-api';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { MutationError } from '../../ui/MutationError';
import { textField } from '../../ui/form';

const overrideSchema = z.object({
  score: z.number().min(0).max(100),
  feedback: z.string().refine((value) => value.trim()),
});

type OverrideForm = z.infer<typeof overrideSchema>;

const scoreFormat = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
});

function latestMachineGrade(
  grades: PracticeGrade[] | undefined,
): PracticeGrade | undefined {
  return grades?.reduce<PracticeGrade | undefined>((latest, grade) => {
    if (grade.source === 'HUMAN') {
      return latest;
    }
    return !latest || Date.parse(grade.gradedAt) > Date.parse(latest.gradedAt)
      ? grade
      : latest;
  }, undefined);
}

interface GradeOverrideDialogProps {
  attempt: PracticeAttempt;
  onClose: () => void;
  onSaved: () => void;
}

export function GradeOverrideDialog({
  attempt,
  onClose,
  onSaved,
}: GradeOverrideDialogProps) {
  const needsHistory = attempt.grade?.source === 'HUMAN' && !attempt.grades;
  const history = useQuery({
    queryKey: ['attempts', attempt.id],
    queryFn: () => practiceApi.attempt(attempt.id),
    enabled: needsHistory,
  });
  const baseline =
    attempt.grade && attempt.grade.source !== 'HUMAN'
      ? attempt.grade
      : latestMachineGrade(history.data?.grades ?? attempt.grades);
  const { register, handleSubmit, formState } = useForm<OverrideForm>({
    mode: 'onChange',
    resolver: zodResolver(overrideSchema),
    defaultValues: { score: attempt.grade?.score ?? 0, feedback: '' },
  });
  const save = useMutation({
    mutationFn: ({ score, feedback }: OverrideForm) =>
      practiceApi.override(attempt.id, { score, feedback: feedback.trim() }),
    onSuccess: onSaved,
  });
  const submit = handleSubmit((fields) => save.mutate(fields));

  return (
    <Dialog
      open
      onClose={save.isPending ? undefined : onClose}
      aria-labelledby="override-title"
      fullWidth
      maxWidth="sm"
    >
      <form noValidate onSubmit={(event) => void submit(event)}>
        <DialogTitle id="override-title">Override grade</DialogTitle>
        <DialogContent>
          {baseline ? (
            <Typography color="text.secondary" sx={{ mb: 4 }}>
              {baseline.source === 'AI' ? 'Model score' : 'Automatic score'}{' '}
              {scoreFormat.format(baseline.score)}. Your grade replaces it for
              the student.
            </Typography>
          ) : history.isFetching ? (
            <Loading label="Loading original grade…" />
          ) : (
            history.isError && (
              <ErrorBanner
                error={asApiError(history.error)}
                onRetry={() => void history.refetch()}
              />
            )
          )}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                sm: 'minmax(0, 1fr) minmax(0, 2.5fr)',
              },
              gap: 3,
              pt: 1,
            }}
          >
            <TextField
              label="Score"
              type="number"
              slotProps={{ htmlInput: { min: 0, max: 100, step: 0.01 } }}
              {...textField(register('score', { valueAsNumber: true }))}
            />
            <TextField
              label="Feedback"
              multiline
              minRows={4}
              required
              {...textField(register('feedback'))}
            />
          </Box>
          <Box sx={{ mt: 3 }}>
            <MutationError mutation={save} />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 6, pb: 4 }}>
          <Button disabled={save.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={!formState.isValid || save.isPending}
          >
            Save grade
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
