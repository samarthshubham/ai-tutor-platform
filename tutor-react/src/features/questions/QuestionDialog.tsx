import { zodResolver } from '@hookform/resolvers/zod';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { allPages } from '../../api/all-pages';
import { asApiError } from '../../api/errors';
import { lessonApi } from '../../api/lesson-api';
import {
  QUESTION_TYPES,
  type Course,
  type Question,
  type QuestionContent,
} from '../../api/models';
import { questionApi } from '../../api/question-api';
import { queryKeys } from '../../api/query-keys';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { StatusChip } from '../../ui/StatusChip';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { textField } from '../../ui/form';
import { radius } from '../../ui/theme';
import { plural } from '../lessons/word-count';
import { DIFFICULTY_LABELS, TYPE_LABEL } from './question-labels';
import {
  RUBRIC_LIMIT,
  questionSchema,
  type QuestionForm,
} from './question-schema';

const nativeSelect = {
  select: { native: true },
  inputLabel: { shrink: true },
} as const;

const fieldGrid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))',
  gap: 3,
} as const;

type QuestionDialogProps = {
  onClose: () => void;
  onSaved: (question: Question) => void;
} & (
  | { question: Question }
  | {
      question?: undefined;
      courses: Course[];
      courseId: string;
      topicId: string;
    }
);

function defaults(props: QuestionDialogProps): QuestionForm {
  const { question } = props;
  return {
    courseId: question ? question.courseId : props.courseId,
    topicId: question ? question.topicId : props.topicId,
    lessonId: question?.lessonId ?? '',
    type: question?.type ?? 'MCQ',
    difficulty: question?.difficulty ?? 3,
    stem: question?.stem ?? '',
    options: Array.from(
      { length: 4 },
      (_, index) => question?.options?.[index] ?? '',
    ),
    correctOption: question?.correctOption ?? -1,
    referenceAnswer: question?.referenceAnswer ?? '',
    rubric: question?.rubric?.length
      ? question.rubric.map(({ criterion, maxPoints }) => ({
          criterion,
          maxPoints,
        }))
      : [{ criterion: '', maxPoints: 1 }],
  };
}

function toContent(fields: QuestionForm): QuestionContent {
  const mcq = fields.type === 'MCQ';
  return {
    type: fields.type,
    difficulty: fields.difficulty,
    stem: fields.stem,
    options: mcq ? fields.options.map((option) => option.trim()) : null,
    correctOption: mcq ? fields.correctOption : null,
    referenceAnswer: fields.referenceAnswer.trim() || null,
    rubric: mcq ? null : fields.rubric,
  };
}

export function QuestionDialog(props: QuestionDialogProps) {
  const { question, onClose, onSaved } = props;
  const courses = question ? [] : props.courses;
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<QuestionForm>({
    resolver: zodResolver(questionSchema(!question)),
    defaultValues: defaults(props),
  });
  const rubric = useFieldArray({ control, name: 'rubric' });
  const [type, courseId, rubricRows] = useWatch({
    control,
    name: ['type', 'courseId', 'rubric'],
  });
  const marks = rubricRows.reduce(
    (total, row) => total + (Number(row.maxPoints) || 0),
    0,
  );
  const topics = courses.find(({ id }) => id === courseId)?.topics ?? [];
  const lessons = useQuery({
    queryKey: [...queryKeys.courseLessons(courseId), 'all'],
    queryFn: () => allPages((page) => lessonApi.list(courseId, page)),
    enabled: !question && courseId !== '',
  });
  const save = useMutation({
    mutationFn: (fields: QuestionForm) =>
      question
        ? questionApi.edit(question.id, toContent(fields))
        : questionApi.create({
            courseId: fields.courseId,
            topicId: fields.topicId,
            lessonId: fields.lessonId || null,
            ...toContent(fields),
          }),
    onSuccess: onSaved,
  });
  const serverFields = save.error ? asApiError(save.error).fields : undefined;
  const message = (field: keyof QuestionForm) =>
    serverFields?.[field] ??
    errors[field]?.message ??
    errors[field]?.root?.message;
  const submit = handleSubmit((fields) => save.mutate(fields));
  const busy = save.isPending;

  return (
    <Dialog
      open
      onClose={busy ? undefined : onClose}
      aria-labelledby="question-dialog-title"
      fullWidth
      maxWidth="md"
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, pr: 3 }}>
        <DialogTitle id="question-dialog-title" sx={{ flex: 1 }}>
          {question ? 'Edit question' : 'New question'}
        </DialogTitle>
        {question?.source === 'AI' && (
          <StatusChip tone="info">AI generated</StatusChip>
        )}
        <IconButton aria-label="Close" disabled={busy} onClick={onClose}>
          <SymbolIcon name="close" />
        </IconButton>
      </Box>
      <DialogContent>
        <Box
          component="form"
          id="question-editor"
          noValidate
          onSubmit={(event) => void submit(event)}
          onChange={() => {
            if (save.error) {
              save.reset();
            }
          }}
          sx={{ display: 'grid', gap: 4, pt: 1 }}
        >
          {!question && (
            <>
              <Box sx={fieldGrid}>
                <TextField
                  select
                  label="Course"
                  required
                  slotProps={nativeSelect}
                  error={!!message('courseId')}
                  helperText={message('courseId')}
                  {...textField(
                    register('courseId', {
                      onChange: () => {
                        setValue('topicId', '');
                        setValue('lessonId', '');
                      },
                    }),
                  )}
                >
                  <option value="">Choose a course</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </TextField>
                <TextField
                  select
                  label="Topic"
                  required
                  slotProps={nativeSelect}
                  error={!!message('topicId')}
                  helperText={message('topicId')}
                  {...textField(register('topicId'))}
                >
                  <option value="">Choose a topic</option>
                  {topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.name}
                    </option>
                  ))}
                </TextField>
                <TextField
                  select
                  label="Source lesson (optional)"
                  slotProps={nativeSelect}
                  error={!!message('lessonId')}
                  helperText={message('lessonId')}
                  {...textField(register('lessonId'))}
                >
                  <option value="">No source lesson</option>
                  {lessons.data?.map((lesson) => (
                    <option key={lesson.id} value={lesson.id}>
                      {lesson.title}
                    </option>
                  ))}
                </TextField>
              </Box>
              {lessons.isError ? (
                <ErrorBanner
                  error={asApiError(lessons.error)}
                  onRetry={() => void lessons.refetch()}
                />
              ) : (
                lessons.isFetching && <Loading label="Loading lessons" />
              )}
            </>
          )}
          <Box sx={fieldGrid}>
            <TextField
              select
              label="Question type"
              slotProps={nativeSelect}
              error={!!message('type')}
              helperText={message('type')}
              {...textField(register('type'))}
            >
              {QUESTION_TYPES.map((value) => (
                <option key={value} value={value}>
                  {TYPE_LABEL[value]}
                </option>
              ))}
            </TextField>
            <TextField
              select
              label="Difficulty"
              slotProps={nativeSelect}
              error={!!message('difficulty')}
              helperText={message('difficulty')}
              {...textField(register('difficulty', { setValueAs: Number }))}
            >
              {DIFFICULTY_LABELS.map((label, index) => (
                <option key={label} value={index + 1}>
                  {label}
                </option>
              ))}
            </TextField>
          </Box>
          <TextField
            label="Question stem"
            multiline
            minRows={3}
            required
            slotProps={{ htmlInput: { maxLength: 2000 } }}
            error={!!message('stem')}
            helperText={message('stem')}
            {...textField(register('stem'))}
          />
          {type === 'MCQ' && (
            <Group legend="Answer options · select the correct one">
              {[0, 1, 2, 3].map((index) => (
                <Controller
                  key={index}
                  control={control}
                  name="correctOption"
                  render={({ field }) => (
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 2,
                        p: 1,
                        borderRadius: `${radius.control}px`,
                        bgcolor:
                          field.value === index
                            ? 'rgba(var(--mui-palette-success-mainChannel) / 0.14)'
                            : undefined,
                      }}
                    >
                      <input
                        type="radio"
                        name={field.name}
                        checked={field.value === index}
                        onChange={() => field.onChange(index)}
                        aria-label={`Option ${index + 1} is correct`}
                      />
                      <TextField
                        label={`Option ${index + 1}`}
                        fullWidth
                        {...textField(register(`options.${index}`))}
                      />
                    </Box>
                  )}
                />
              ))}
              <FieldError message={message('options')} />
              <FieldError message={message('correctOption')} />
            </Group>
          )}
          <TextField
            label="Reference answer"
            multiline
            minRows={3}
            required={type !== 'MCQ'}
            error={!!message('referenceAnswer')}
            helperText={message('referenceAnswer')}
            {...textField(register('referenceAnswer'))}
          />
          {type !== 'MCQ' && (
            <Group legend="Rubric criteria">
              {rubric.fields.map((row, index) => (
                <Box
                  key={row.id}
                  sx={{ display: 'flex', alignItems: 'center', gap: 2 }}
                >
                  <TextField
                    label={`Criterion ${index + 1}`}
                    required
                    sx={{ flex: 1 }}
                    {...textField(register(`rubric.${index}.criterion`))}
                  />
                  <TextField
                    label={`Maximum points for criterion ${index + 1}`}
                    type="number"
                    required
                    slotProps={{ htmlInput: { min: 1, max: 10 } }}
                    sx={{ width: '14rem' }}
                    {...textField(
                      register(`rubric.${index}.maxPoints`, {
                        valueAsNumber: true,
                      }),
                    )}
                  />
                  <IconButton
                    aria-label={`Remove criterion ${index + 1}`}
                    disabled={rubric.fields.length === 1}
                    onClick={() => rubric.remove(index)}
                  >
                    <SymbolIcon name="close" />
                  </IconButton>
                </Box>
              ))}
              <FieldError message={message('rubric')} />
              <Box>
                <Button
                  startIcon={<SymbolIcon name="add" />}
                  disabled={rubric.fields.length >= RUBRIC_LIMIT}
                  onClick={() => rubric.append({ criterion: '', maxPoints: 1 })}
                >
                  Add criterion
                </Button>
              </Box>
            </Group>
          )}
          {save.error && !serverFields && (
            <ErrorBanner
              error={asApiError(save.error)}
              onRetry={() => void submit()}
            />
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 6, pb: 4 }}>
        <Box component="span" sx={{ flex: 1, color: 'text.secondary' }}>
          {type !== 'MCQ'
            ? `Total ${plural(marks, 'mark')}`
            : !question && 'Saved as approved straight away.'}
        </Box>
        <Button disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="question-editor"
          variant="contained"
          disabled={busy}
        >
          {busy ? 'Saving…' : question ? 'Save question' : 'Create question'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <Box
      component="fieldset"
      sx={{
        display: 'grid',
        gap: 2,
        m: 0,
        p: 4,
        border: 1,
        borderColor: 'divider',
        borderRadius: `${radius.control}px`,
        '& legend': { px: 1, fontWeight: 600 },
      }}
    >
      <legend>{legend}</legend>
      {children}
    </Box>
  );
}

function FieldError({ message }: { message: string | undefined }) {
  if (!message) {
    return null;
  }
  return (
    <Box component="p" role="alert" sx={{ m: 0, color: 'error.main' }}>
      {message}
    </Box>
  );
}
