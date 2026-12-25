import { zodResolver } from '@hookform/resolvers/zod';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { allPages } from '../../api/all-pages';
import { asApiError } from '../../api/errors';
import type { Course, PracticeSession } from '../../api/models';
import { practiceApi } from '../../api/practice-api';
import { questionApi } from '../../api/question-api';
import { queryKeys } from '../../api/query-keys';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { Markdown } from '../../ui/Markdown';
import { MutationError } from '../../ui/MutationError';
import { textField } from '../../ui/form';
import { radius } from '../../ui/theme';
import { TYPE_LABEL, difficultyLabel } from '../questions/question-labels';

const assignSchema = z.object({
  title: z
    .string()
    .max(200)
    .refine((value) => value.trim()),
  courseId: z.string().min(1),
  topicId: z.string(),
  dueAt: z
    .string()
    .refine(
      (value) => !value || !Number.isNaN(new Date(value).valueOf()),
      'Enter a valid date and time.',
    ),
  questionIds: z.array(z.string()).min(1),
});

type AssignForm = z.infer<typeof assignSchema>;

interface AssignPracticeDialogProps {
  studentId: string;
  studentName: string;
  courses: Course[];
  courseId: string;
  onClose: () => void;
  onAssigned: (session: PracticeSession) => void;
}

export function AssignPracticeDialog({
  studentId,
  studentName,
  courses,
  courseId: initialCourseId,
  onClose,
  onAssigned,
}: AssignPracticeDialogProps) {
  const { register, control, handleSubmit, setValue, formState } =
    useForm<AssignForm>({
      mode: 'onChange',
      resolver: zodResolver(assignSchema),
      defaultValues: {
        title: '',
        courseId: initialCourseId,
        topicId: '',
        dueAt: '',
        questionIds: [],
      },
    });
  const [courseId, topicId, questionIds] = useWatch({
    control,
    name: ['courseId', 'topicId', 'questionIds'],
  });
  const topics = courses.find(({ id }) => id === courseId)?.topics ?? [];
  const topicNames = new Map(topics.map(({ id, name }) => [id, name]));
  const filters = { courseId, topicId, status: 'APPROVED' as const };
  const questions = useQuery({
    queryKey: [...queryKeys.questions(filters), 'all'],
    queryFn: () =>
      allPages((page) =>
        questionApi.list({
          courseId,
          status: 'APPROVED',
          page,
          ...(topicId && { topicId }),
        }),
      ),
  });
  const assign = useMutation({
    mutationFn: ({
      title,
      courseId: course,
      questionIds: ids,
      dueAt,
    }: AssignForm) =>
      practiceApi.assign({
        studentId,
        courseId: course,
        title: title.trim(),
        questionIds: ids,
        dueAt: dueAt ? new Date(dueAt).toISOString() : null,
      }),
    onSuccess: onAssigned,
  });
  const submit = handleSubmit((fields) => assign.mutate(fields));

  const toggle = (id: string, checked: boolean) =>
    setValue(
      'questionIds',
      checked
        ? [...questionIds, id]
        : questionIds.filter((selected) => selected !== id),
      {
        shouldValidate: true,
      },
    );

  return (
    <Dialog
      open
      onClose={assign.isPending ? undefined : onClose}
      aria-labelledby="assign-title"
      fullWidth
      maxWidth="sm"
    >
      <form noValidate onSubmit={(event) => void submit(event)}>
        <DialogTitle id="assign-title">
          Assign practice to {studentName}
        </DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" sx={{ mb: 4 }}>
            Choose approved questions. The student will find the assignment
            under Practice.
          </Typography>
          <Box sx={{ display: 'grid', gap: 4, pt: 1 }}>
            <TextField
              label="Title"
              fullWidth
              slotProps={{ htmlInput: { maxLength: 200 } }}
              {...textField(register('title'))}
            />
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 3,
              }}
            >
              <Controller
                control={control}
                name="courseId"
                render={({ field: { ref, onChange, ...field } }) => (
                  <TextField
                    select
                    id="assign-course"
                    label="Course"
                    inputRef={ref}
                    {...field}
                    onChange={(event) => {
                      onChange(event);
                      setValue('topicId', '');
                      setValue('questionIds', [], { shouldValidate: true });
                      assign.reset();
                    }}
                  >
                    {courses.map((course) => (
                      <MenuItem key={course.id} value={course.id}>
                        {course.title}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              <TextField
                label="Due date and time (optional)"
                type="datetime-local"
                slotProps={{ inputLabel: { shrink: true } }}
                error={Boolean(formState.errors.dueAt)}
                helperText={formState.errors.dueAt?.message}
                {...textField(register('dueAt'))}
              />
            </Box>
            <Box
              component="section"
              aria-labelledby="approved-question-heading"
            >
              <Box
                component="header"
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 3,
                  mb: 3,
                }}
              >
                <Box
                  component="h3"
                  id="approved-question-heading"
                  sx={{ m: 0, fontSize: 16 }}
                >
                  Approved questions
                </Box>
                <Controller
                  control={control}
                  name="topicId"
                  render={({ field: { ref, ...field } }) => (
                    <TextField
                      select
                      id="assign-topic"
                      label="Filter by topic"
                      size="small"
                      inputRef={ref}
                      sx={{ minWidth: '12rem' }}
                      slotProps={{
                        select: { displayEmpty: true },
                        inputLabel: { shrink: true },
                      }}
                      {...field}
                    >
                      <MenuItem value="">All topics</MenuItem>
                      {topics.map((topic) => (
                        <MenuItem key={topic.id} value={topic.id}>
                          {topic.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                />
              </Box>
              {questions.isPending ? (
                <Loading label="Loading approved questions…" />
              ) : questions.isError ? (
                <ErrorBanner
                  error={asApiError(questions.error)}
                  onRetry={() => void questions.refetch()}
                />
              ) : questions.data.length === 0 ? (
                <EmptyState
                  title="No approved questions"
                  message="Choose another topic or course."
                />
              ) : (
                <Box
                  component="ul"
                  sx={{
                    display: 'grid',
                    gap: 2,
                    m: 0,
                    p: 0,
                    listStyle: 'none',
                  }}
                >
                  {questions.data.map((question) => {
                    const selected = questionIds.includes(question.id);
                    return (
                      <Box
                        component="li"
                        key={question.id}
                        sx={{
                          px: 3,
                          py: 1,
                          border: 1,
                          borderColor: selected ? 'primary.main' : 'divider',
                          borderRadius: `${radius.control}px`,
                          bgcolor: selected
                            ? 'rgba(var(--mui-palette-primary-mainChannel) / 0.06)'
                            : undefined,
                        }}
                      >
                        <FormControlLabel
                          sx={{ alignItems: 'flex-start', m: 0, width: 1 }}
                          control={
                            <Checkbox
                              checked={selected}
                              onChange={(event) =>
                                toggle(question.id, event.target.checked)
                              }
                            />
                          }
                          label={
                            <Box sx={{ pt: 1, '& p': { m: 0 } }}>
                              <Markdown source={question.stem} />
                              <Box
                                component="small"
                                sx={{ color: 'text.secondary' }}
                              >
                                {topicNames.get(question.topicId)} ·{' '}
                                {difficultyLabel(question.difficulty)} ·{' '}
                                {TYPE_LABEL[question.type]}
                              </Box>
                            </Box>
                          }
                        />
                      </Box>
                    );
                  })}
                </Box>
              )}
            </Box>
            <MutationError mutation={assign} />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 6, pb: 4 }}>
          <Box
            component="p"
            aria-live="polite"
            sx={{ m: 0, mr: 'auto', color: 'text.secondary' }}
          >
            {questionIds.length} selected
          </Box>
          <Button disabled={assign.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={!formState.isValid || assign.isPending}
          >
            Assign practice
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
