import { zodResolver } from '@hookform/resolvers/zod';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Slider from '@mui/material/Slider';
import TextField from '@mui/material/TextField';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link as RouterLink } from 'react-router';
import { z } from 'zod';
import { allPages } from '../../api/all-pages';
import { contentApi } from '../../api/content-api';
import { asApiError } from '../../api/errors';
import { lessonApi } from '../../api/lesson-api';
import {
  QUESTION_TYPES,
  type QuestionGenerationJob,
  type StaffLesson,
} from '../../api/models';
import { questionApi } from '../../api/question-api';
import { queryKeys } from '../../api/query-keys';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { MutationError } from '../../ui/MutationError';
import { PageHeader } from '../../ui/PageHeader';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { textField } from '../../ui/form';
import { radius } from '../../ui/theme';
import { isStaffLesson } from '../lessons/lesson-status';
import { QuestionCard } from '../questions/QuestionCard';
import { TYPE_LABEL, difficultyLabel } from '../questions/question-labels';
import { useAllCourses } from '../questions/use-all-courses';
import { GenerationSteps } from './GenerationSteps';
import { jobActive } from './job-status';

const POLL_INTERVAL = 2_000;
const POLL_LIMIT = 180_000;
const COUNT_MESSAGE = 'Enter a whole number from 1 to 10.';

const settingsSchema = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().min(1),
  topicId: z.string().min(1),
  type: z.enum(QUESTION_TYPES),
  difficulty: z.number().int().min(1).max(5),
  count: z
    .number({ error: COUNT_MESSAGE })
    .int(COUNT_MESSAGE)
    .min(1, COUNT_MESSAGE)
    .max(10, COUNT_MESSAGE),
});

type Settings = z.infer<typeof settingsSchema>;

const nativeSelect = {
  select: { native: true },
  inputLabel: { shrink: true },
} as const;

function publishedLessons(lessons: StaffLesson[]): StaffLesson[] {
  return lessons.filter(
    (lesson) =>
      lesson.publishedVersion !== null && lesson.status !== 'ARCHIVED',
  );
}

export function QuestionGeneratePage() {
  const courses = useAllCourses();
  const activeCourses = courses.data?.filter(
    ({ status }) => status === 'ACTIVE',
  );

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <PageHeader
        title="Generate questions"
        subtitle="The model writes questions from a published lesson. You review them before students see them."
      >
        <Button variant="outlined" component={RouterLink} to="/questions">
          Question bank
        </Button>
      </PageHeader>
      {courses.isError ? (
        <ErrorBanner
          error={asApiError(courses.error)}
          onRetry={() => void courses.refetch()}
        />
      ) : !activeCourses ? (
        <Loading variant="skeleton" label="Loading courses" />
      ) : activeCourses.length === 0 ? (
        <EmptyState
          title="No courses available"
          message="Add a course and publish an indexed lesson to generate questions."
        />
      ) : (
        <Generator courses={activeCourses} />
      )}
    </Box>
  );
}

function Generator({
  courses,
}: {
  courses: NonNullable<ReturnType<typeof useAllCourses>['data']>;
}) {
  const queryClient = useQueryClient();
  const [jobId, setJobId] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const { register, control, handleSubmit, setValue, formState } =
    useForm<Settings>({
      mode: 'onChange',
      resolver: zodResolver(settingsSchema),
      defaultValues: {
        courseId: '',
        lessonId: '',
        topicId: '',
        type: 'MCQ',
        difficulty: 3,
        count: 5,
      },
    });
  const [courseId, lessonId, difficulty] = useWatch({
    control,
    name: ['courseId', 'lessonId', 'difficulty'],
  });
  const topics = courses.find(({ id }) => id === courseId)?.topics ?? [];
  const lessons = useQuery({
    queryKey: [...queryKeys.courseLessons(courseId), 'all'],
    queryFn: () => allPages((page) => lessonApi.list(courseId, page)),
    enabled: courseId !== '',
    select: (all) => publishedLessons(all.filter(isStaffLesson)),
  });
  const index = useQuery({
    queryKey: queryKeys.indexStatus(lessonId),
    queryFn: () => contentApi.indexStatus(lessonId),
    enabled: lessonId !== '',
  });
  const indexed =
    index.data?.status === 'INDEXED' &&
    index.data.lessonId === lessonId &&
    (lessons.data ?? []).some(
      (lesson) =>
        lesson.id === lessonId &&
        lesson.publishedVersion === index.data?.version,
    );

  const job = useQuery({
    queryKey: queryKeys.generationJob(jobId ?? ''),
    queryFn: () => questionApi.job(jobId ?? ''),
    enabled: jobId !== null,
    staleTime: POLL_INTERVAL,
    refetchInterval: (query) =>
      !timedOut && query.state.data && jobActive(query.state.data)
        ? POLL_INTERVAL
        : false,
  });
  const current = job.data;
  const active = current !== undefined && jobActive(current);

  useEffect(() => {
    if (!jobId) {
      return;
    }
    const timer = window.setTimeout(() => setTimedOut(true), POLL_LIMIT);
    return () => window.clearTimeout(timer);
  }, [jobId]);

  const start = useMutation({
    mutationFn: (settings: Settings) =>
      questionApi.start({
        lessonId: settings.lessonId,
        topicId: settings.topicId,
        type: settings.type,
        difficulty: settings.difficulty,
        count: settings.count,
      }),
    onSuccess: (started: QuestionGenerationJob) => {
      queryClient.setQueryData(queryKeys.generationJob(started.id), started);
      setTimedOut(false);
      setJobId(started.id);
    },
  });
  const busy = active || start.isPending;
  const canStart = formState.isValid && indexed && !busy;
  const submit = handleSubmit((settings) => {
    if (indexed && !active) {
      start.mutate(settings);
    }
  });

  const results = useQuery({
    queryKey: queryKeys.questions({ generationJobId: current?.id ?? '' }),
    queryFn: () => questionApi.list({ generationJobId: current?.id ?? '' }),
    enabled: current?.status === 'DONE' && current.createdCount > 0,
  });

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          md: 'minmax(0, 22rem) minmax(0, 1fr)',
        },
        gap: 6,
        alignItems: 'start',
      }}
    >
      <Box
        component="form"
        noValidate
        onSubmit={(event) => void submit(event)}
        sx={{ display: 'grid', gap: 4 }}
      >
        <Box
          component="fieldset"
          disabled={busy}
          sx={{
            display: 'grid',
            gap: 4,
            m: 0,
            p: 5,
            minWidth: 0,
            bgcolor: 'background.paper',
            border: 1,
            borderColor: 'divider',
            borderRadius: `${radius.card}px`,
            '& legend': { px: 1, fontWeight: 600 },
          }}
        >
          <legend>Question settings</legend>
          <TextField
            select
            label="Course"
            required
            slotProps={nativeSelect}
            {...textField(
              register('courseId', {
                onChange: () => {
                  setValue('lessonId', '', { shouldValidate: true });
                  setValue('topicId', '', { shouldValidate: true });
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
            label="Published lesson"
            required
            slotProps={nativeSelect}
            {...textField(
              register('lessonId', {
                onChange: (event: { target: { value: string } }) => {
                  const lesson = lessons.data?.find(
                    ({ id }) => id === event.target.value,
                  );
                  if (lesson) {
                    setValue('topicId', lesson.topicId, {
                      shouldValidate: true,
                    });
                  }
                },
              }),
            )}
          >
            <option value="">Choose a lesson</option>
            {lessons.data?.map((lesson) => (
              <option key={lesson.id} value={lesson.id}>
                {lesson.title}
              </option>
            ))}
          </TextField>
          <TextField
            select
            label="Topic"
            required
            slotProps={nativeSelect}
            {...textField(register('topicId'))}
          >
            <option value="">Choose a topic</option>
            {topics.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.name}
              </option>
            ))}
          </TextField>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3 }}>
            <TextField
              select
              label="Question type"
              slotProps={nativeSelect}
              {...textField(register('type'))}
            >
              {QUESTION_TYPES.map((value) => (
                <option key={value} value={value}>
                  {TYPE_LABEL[value]}
                </option>
              ))}
            </TextField>
            <TextField
              label="Number"
              type="number"
              required
              slotProps={{ htmlInput: { min: 1, max: 10 } }}
              error={!!formState.errors.count}
              helperText={formState.errors.count?.message}
              {...textField(register('count', { valueAsNumber: true }))}
            />
          </Box>
          <Box>
            <Box
              component="label"
              id="difficulty-label"
              htmlFor="question-difficulty"
              sx={{ fontWeight: 600 }}
            >
              Difficulty · {difficultyLabel(difficulty)}
            </Box>
            <Controller
              control={control}
              name="difficulty"
              render={({ field }) => (
                <Slider
                  min={1}
                  max={5}
                  step={1}
                  marks
                  value={field.value}
                  onChange={(_, value) => field.onChange(value)}
                  onBlur={field.onBlur}
                  getAriaValueText={difficultyLabel}
                  slotProps={{ input: { id: 'question-difficulty' } }}
                  aria-labelledby="difficulty-label"
                />
              )}
            />
          </Box>
        </Box>
        {lessons.isError ? (
          <ErrorBanner
            error={asApiError(lessons.error)}
            onRetry={() => void lessons.refetch()}
          />
        ) : lessons.isFetching ? (
          <Loading variant="skeleton" label="Loading lessons" />
        ) : (
          lessons.data?.length === 0 && (
            <p role="status">This course has no published lessons.</p>
          )
        )}
        {index.isError ? (
          <ErrorBanner
            error={asApiError(index.error)}
            onRetry={() => void index.refetch()}
          />
        ) : index.isFetching ? (
          <Loading label="Checking lesson index" />
        ) : (
          index.data &&
          !indexed && (
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 2,
              }}
            >
              <span role="status">
                The selected lesson must finish indexing before you can generate
                questions.
              </span>
              <Button onClick={() => void index.refetch()}>
                Check index status
              </Button>
            </Box>
          )
        )}
        <Box>
          <Button
            type="submit"
            variant="contained"
            disabled={!canStart}
            startIcon={<SymbolIcon name="auto_awesome" />}
          >
            {busy ? 'Generating…' : 'Start'}
          </Button>
        </Box>
      </Box>
      <Box aria-live="polite" sx={{ display: 'grid', gap: 4 }}>
        <MutationError mutation={start} />
        {start.isPending && <Loading label="Starting generation" />}
        {current ? (
          <>
            <GenerationSteps
              job={current}
              statusError={job.isError ? asApiError(job.error) : null}
              manualCheck={active && timedOut}
              canRetry={formState.isValid && indexed && !start.isPending}
              onCheck={() => void job.refetch()}
              onRetry={() => void submit()}
            />
            {current.status === 'DONE' && !job.isError && (
              <Box
                component="section"
                aria-label="Generated questions"
                sx={{ display: 'grid', gap: 4 }}
              >
                <Box
                  sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 2,
                  }}
                >
                  <div role="status">
                    <Box
                      component="h2"
                      sx={{ m: 0, fontSize: 18, fontWeight: 600 }}
                    >
                      Ready to review
                    </Box>
                    <Box component="p" sx={{ m: 0, color: 'text.secondary' }}>
                      Generation complete.
                      {current.skippedDuplicates > 0 &&
                        ` ${current.skippedDuplicates} ${current.skippedDuplicates === 1 ? 'duplicate' : 'duplicates'} skipped.`}
                    </Box>
                  </div>
                  <Button component={RouterLink} to="/questions">
                    Open in question bank
                  </Button>
                </Box>
                {current.createdCount === 0 ? (
                  <EmptyState
                    title="No new questions"
                    message="Try generating questions for a different topic or difficulty."
                  />
                ) : results.isError ? (
                  <ErrorBanner
                    error={asApiError(results.error)}
                    onRetry={() => void results.refetch()}
                  />
                ) : results.isPending ? (
                  <Loading
                    variant="skeleton"
                    label="Loading generated questions"
                  />
                ) : results.data.content.length === 0 ? (
                  <EmptyState
                    title="No new questions"
                    message="Try generating questions for a different topic or difficulty."
                  />
                ) : (
                  results.data.content.map((question) => (
                    <QuestionCard
                      key={question.id}
                      question={question}
                      editable
                    />
                  ))
                )}
              </Box>
            )}
          </>
        ) : (
          !start.isPending &&
          !start.isError && (
            <EmptyState
              title="Nothing generated yet"
              message="Choose a published, indexed lesson and start. New questions appear here for review."
            />
          )
        )}
      </Box>
    </Box>
  );
}
