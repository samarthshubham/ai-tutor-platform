import { zodResolver } from '@hookform/resolvers/zod';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { asApiError } from '../../api/errors';
import { practiceApi } from '../../api/practice-api';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { MutationError } from '../../ui/MutationError';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { textField } from '../../ui/form';
import { radius } from '../../ui/theme';
import { useAllCourses } from '../questions/use-all-courses';

const startSchema = z
  .object({
    courseId: z.string().min(1),
    mode: z.enum(['SELF', 'ADAPTIVE']),
    topicId: z.string(),
    questionCount: z.number().int().min(1).max(10),
  })
  .refine((value) => value.mode === 'ADAPTIVE' || value.topicId !== '', {
    path: ['topicId'],
  });

type StartForm = z.infer<typeof startSchema>;

const MODES = [
  { value: 'SELF', title: 'Choose a topic', note: 'You pick what to work on' },
  {
    value: 'ADAPTIVE',
    title: 'Adaptive',
    note: 'The tutor picks your weak spots',
  },
] as const;

export function StartPracticeButton({
  variant = 'contained',
}: {
  variant?: 'contained' | 'outlined';
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant={variant}
        startIcon={<SymbolIcon name="add" />}
        onClick={() => setOpen(true)}
      >
        Start practice
      </Button>
      {open && <StartPracticeDialog onClose={() => setOpen(false)} />}
    </>
  );
}

export function StartPracticeDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const courses = useAllCourses();
  const { register, control, handleSubmit, setValue, formState } =
    useForm<StartForm>({
      mode: 'onChange',
      resolver: zodResolver(startSchema),
      defaultValues: {
        courseId: '',
        mode: 'SELF',
        topicId: '',
        questionCount: 5,
      },
    });
  const [courseId, mode] = useWatch({ control, name: ['courseId', 'mode'] });
  const topics = courses.data?.find(({ id }) => id === courseId)?.topics ?? [];
  const start = useMutation({
    mutationFn: ({
      courseId: course,
      mode: chosen,
      topicId,
      questionCount,
    }: StartForm) =>
      practiceApi.start(
        chosen === 'ADAPTIVE'
          ? { courseId: course, mode: chosen, questionCount }
          : { courseId: course, mode: chosen, topicId, questionCount },
      ),
    onSuccess: (session) => navigate(`/practice/${session.id}`),
  });
  const submit = handleSubmit((fields) => start.mutate(fields));

  return (
    <Dialog
      open
      onClose={start.isPending ? undefined : onClose}
      aria-labelledby="start-practice-title"
      fullWidth
      maxWidth="sm"
    >
      <form noValidate onSubmit={(event) => void submit(event)}>
        <DialogTitle id="start-practice-title">Start practice</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" sx={{ mb: 4 }}>
            The tutor writes a fresh set from approved questions.
          </Typography>
          {courses.isPending ? (
            <Loading />
          ) : courses.isError ? (
            <ErrorBanner
              error={asApiError(courses.error)}
              onRetry={() => void courses.refetch()}
            />
          ) : courses.data.length === 0 ? (
            <EmptyState
              title="No courses available"
              message="An enrolled course is needed to start practice."
            />
          ) : (
            <Box sx={{ display: 'grid', gap: 4, pt: 1 }}>
              <Controller
                control={control}
                name="courseId"
                render={({ field: { ref, onChange, ...field } }) => (
                  <TextField
                    select
                    id="practice-course"
                    label="Course"
                    inputRef={ref}
                    {...field}
                    onChange={(event) => {
                      onChange(event);
                      setValue('topicId', '', { shouldValidate: true });
                    }}
                  >
                    {courses.data.map((course) => (
                      <MenuItem key={course.id} value={course.id}>
                        {course.title}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              <Box
                component="fieldset"
                sx={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 3,
                  m: 0,
                  p: 0,
                  border: 0,
                }}
              >
                <Box component="legend" sx={{ mb: 2, fontWeight: 600 }}>
                  Practice type
                </Box>
                {MODES.map((option) => (
                  <Box
                    component="label"
                    key={option.value}
                    sx={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 2,
                      p: 3,
                      cursor: 'pointer',
                      border: 1,
                      borderColor:
                        mode === option.value ? 'primary.main' : 'divider',
                      borderRadius: `${radius.control}px`,
                      bgcolor:
                        mode === option.value
                          ? 'rgba(var(--mui-palette-primary-mainChannel) / 0.08)'
                          : undefined,
                    }}
                  >
                    <input
                      type="radio"
                      value={option.value}
                      {...register('mode', { deps: ['topicId'] })}
                    />
                    <Box component="span" sx={{ display: 'grid' }}>
                      <strong>{option.title}</strong>
                      <Box component="small" sx={{ color: 'text.secondary' }}>
                        {option.note}
                      </Box>
                    </Box>
                  </Box>
                ))}
              </Box>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: mode === 'SELF' ? '2fr 1fr' : '1fr',
                  gap: 3,
                }}
              >
                {mode === 'SELF' && (
                  <Controller
                    control={control}
                    name="topicId"
                    render={({ field: { ref, ...field } }) => (
                      <TextField
                        select
                        id="practice-topic"
                        label="Topic"
                        inputRef={ref}
                        {...field}
                      >
                        {topics.length === 0 ? (
                          <MenuItem disabled value="">
                            No topics available
                          </MenuItem>
                        ) : (
                          topics.map((topic) => (
                            <MenuItem key={topic.id} value={topic.id}>
                              {topic.name}
                            </MenuItem>
                          ))
                        )}
                      </TextField>
                    )}
                  />
                )}
                <TextField
                  label="Number of questions"
                  type="number"
                  slotProps={{ htmlInput: { min: 1, max: 10 } }}
                  {...textField(
                    register('questionCount', { valueAsNumber: true }),
                  )}
                />
              </Box>
            </Box>
          )}
          <Box sx={{ mt: 4 }}>
            <MutationError mutation={start} />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 6, pb: 4 }}>
          <Button disabled={start.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={!formState.isValid || start.isPending}
          >
            Start
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
