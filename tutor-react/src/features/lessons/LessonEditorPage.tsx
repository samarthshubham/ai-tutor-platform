import { zodResolver } from '@hookform/resolvers/zod';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { courseApi } from '../../api/course-api';
import { asApiError } from '../../api/errors';
import { lessonApi } from '../../api/lesson-api';
import type { Course, Lesson, StaffLesson } from '../../api/models';
import { queryKeys } from '../../api/query-keys';
import { useUnsavedChangesBlocker } from '../../hooks/use-unsaved-changes-blocker';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { Markdown } from '../../ui/Markdown';
import { MutationError } from '../../ui/MutationError';
import { PageHeader } from '../../ui/PageHeader';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { textField } from '../../ui/form';
import { radius } from '../../ui/theme';
import { visuallyHidden } from '../../ui/visually-hidden';
import { ReviewerComment } from './ReviewerComment';
import { isStaffLesson } from './lesson-status';
import { useLessonTransition } from './use-lesson-transition';
import { plural, wordCount } from './word-count';

const lessonSchema = z.object({
  title: z
    .string()
    .max(200)
    .refine((value) => value.trim()),
  topicId: z.string().min(1),
  bodyMarkdown: z.string().min(1).max(50_000),
});

type LessonForm = z.infer<typeof lessonSchema>;

const LEAVE_PROMPT = {
  title: 'Discard unsaved changes?',
  message: 'Leave this lesson and discard unsaved changes?',
  cancelLabel: 'Keep editing',
  confirmLabel: 'Discard',
};

export function LessonEditorPage() {
  const { lessonId, courseId } = useParams();
  const lesson = useQuery({
    queryKey: queryKeys.lesson(lessonId ?? ''),
    queryFn: () => lessonApi.get(lessonId ?? ''),
    enabled: lessonId !== undefined,
  });
  const targetCourseId = lessonId ? lesson.data?.courseId : courseId;
  const course = useQuery({
    queryKey: queryKeys.course(targetCourseId ?? ''),
    queryFn: () => courseApi.get(targetCourseId ?? ''),
    enabled: targetCourseId !== undefined,
  });
  const failed = lesson.error ?? course.error;
  const editedLesson = lessonId ? lesson.data : null;

  if (failed) {
    return (
      <>
        <PageHeader title={lessonId ? 'Edit lesson' : 'New lesson'} />
        <ErrorBanner
          error={asApiError(failed)}
          onRetry={() =>
            void (lesson.error ? lesson.refetch() : course.refetch())
          }
        />
      </>
    );
  }
  if (!course.data || editedLesson === undefined) {
    return (
      <>
        <PageHeader title={lessonId ? 'Edit lesson' : 'New lesson'} />
        <Loading variant="skeleton" label="Loading lesson editor…" />
      </>
    );
  }
  return (
    <LessonEditor
      key={editedLesson?.id ?? 'new'}
      course={course.data}
      lesson={editedLesson}
    />
  );
}

interface LessonEditorProps {
  course: Course;
  lesson: Lesson | null;
}

function LessonEditor({ course, lesson }: LessonEditorProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const title = lesson ? 'Edit lesson' : 'New lesson';
  const notDraft =
    lesson !== null && (!isStaffLesson(lesson) || lesson.status !== 'DRAFT');
  const back = lesson
    ? { to: `/lessons/${lesson.id}`, label: 'Back to lesson' }
    : { to: `/courses/${course.id}`, label: `Back to ${course.title}` };

  if (notDraft || course.topics.length === 0) {
    return (
      <>
        <PageHeader title={title} />
        <Button component={RouterLink} to={back.to}>
          {back.label}
        </Button>
        {notDraft ? (
          <EmptyState
            title="This lesson cannot be edited"
            message="Only draft lessons can be edited."
          />
        ) : (
          <EmptyState
            title="No topics"
            message="Add a course topic before writing a lesson."
          />
        )}
      </>
    );
  }
  return (
    <DraftForm
      course={course}
      lesson={lesson as StaffLesson | null}
      back={back}
      onCreated={(created) => {
        queryClient.setQueryData(queryKeys.lesson(created.id), created);
        void navigate(`/lessons/${created.id}/edit`, { replace: true });
      }}
    />
  );
}

interface DraftFormProps {
  course: Course;
  lesson: StaffLesson | null;
  back: { to: string; label: string };
  onCreated: (lesson: StaffLesson) => void;
}

function DraftForm({ course, lesson, back, onCreated }: DraftFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { register, control, handleSubmit, formState, reset } =
    useForm<LessonForm>({
      mode: 'onChange',
      resolver: zodResolver(lessonSchema),
      defaultValues: {
        title: lesson?.title ?? '',
        topicId: lesson?.topicId ?? '',
        bodyMarkdown: lesson?.bodyMarkdown ?? '',
      },
    });
  const dirty = formState.isDirty;
  const body = useWatch({ control, name: 'bodyMarkdown' });
  const words = wordCount(body);
  useUnsavedChangesBlocker(dirty, LEAVE_PROMPT);

  const save = useMutation({
    mutationFn: (fields: LessonForm) =>
      lesson
        ? lessonApi.update(lesson.id, fields)
        : lessonApi.create(course.id, fields),
    onSuccess: async (saved, fields) => {
      flushSync(() => reset(fields));
      queryClient.setQueryData(queryKeys.lesson(saved.id), saved);
      if (!lesson) {
        onCreated(saved);
      }
      await queryClient.invalidateQueries({
        queryKey: queryKeys.courseLessons(course.id),
      });
    },
  });
  const submit = useLessonTransition((submitted) => {
    void navigate(`/lessons/${submitted.id}`);
  });
  const busy = save.isPending || submit.isPending;

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <PageHeader title={lesson ? 'Edit lesson' : 'New lesson'}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 2,
          }}
        >
          {save.isSuccess && !dirty && (
            <Box
              component="span"
              role="status"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 1,
                color: 'secondary.main',
                fontWeight: 600,
              }}
            >
              <SymbolIcon name="check" />
              Draft saved
            </Box>
          )}
          {dirty && lesson && (
            <Box
              component="span"
              sx={{ color: 'text.secondary', fontWeight: 600 }}
            >
              Save changes before submitting.
            </Box>
          )}
          <Button variant="outlined" component={RouterLink} to={back.to}>
            {back.label}
          </Button>
          <Button
            type="submit"
            form="lesson-form"
            variant={lesson ? 'outlined' : 'contained'}
            disabled={!formState.isValid || busy}
          >
            Save draft
          </Button>
          {lesson && (
            <Button
              variant="contained"
              disabled={dirty || !formState.isValid || busy}
              onClick={() => submit.mutate({ id: lesson.id, action: 'submit' })}
            >
              Submit for review
            </Button>
          )}
        </Box>
      </PageHeader>
      {lesson?.reviewComment && (
        <ReviewerComment comment={lesson.reviewComment} />
      )}
      <form
        id="lesson-form"
        noValidate
        onSubmit={(event) =>
          void handleSubmit((fields) => save.mutate(fields))(event)
        }
      >
        <Box
          component="fieldset"
          disabled={busy}
          sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}
        >
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                md: 'minmax(0, 2fr) minmax(0, 1fr)',
              },
              gap: 4,
              mb: 4,
            }}
          >
            <TextField
              label="Lesson title"
              required
              slotProps={{ htmlInput: { maxLength: 200 } }}
              {...textField(register('title'))}
            />
            <Controller
              control={control}
              name="topicId"
              render={({ field: { ref, ...field } }) => (
                <TextField
                  select
                  label="Topic"
                  required
                  inputRef={ref}
                  {...field}
                >
                  {course.topics.map((topic) => (
                    <MenuItem key={topic.id} value={topic.id}>
                      {topic.name}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
          </Box>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                md: 'repeat(2, minmax(0, 1fr))',
              },
              gap: 4,
            }}
          >
            <Panel
              heading="Lesson Markdown"
              aside={plural(words, 'word')}
              decorative
            >
              <TextField
                label="Lesson Markdown"
                multiline
                minRows={14}
                required
                fullWidth
                slotProps={{
                  inputLabel: { sx: visuallyHidden },
                  input: {
                    notched: false,
                    sx: { fontFamily: 'ui-monospace, monospace' },
                  },
                  htmlInput: { maxLength: 50_000 },
                }}
                {...textField(register('bodyMarkdown'))}
              />
            </Panel>
            <Panel heading="Preview" headingId="preview-title">
              <Markdown source={body} />
            </Panel>
          </Box>
          <Box sx={{ mt: 4 }}>
            <MutationError mutation={save} />
            <MutationError mutation={submit} />
          </Box>
        </Box>
      </form>
    </Box>
  );
}

interface PanelProps {
  heading: string;
  headingId?: string;
  aside?: string;
  decorative?: boolean;
  children: ReactNode;
}

function Panel({
  heading,
  headingId,
  aside,
  decorative = false,
  children,
}: PanelProps) {
  return (
    <Box
      component="section"
      {...(headingId && { 'aria-labelledby': headingId })}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        overflow: 'hidden',
        bgcolor: 'background.paper',
        border: 1,
        borderColor: 'divider',
        borderRadius: `${radius.card}px`,
      }}
    >
      <Box
        component="header"
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          px: 4,
          py: 2,
          bgcolor: 'action.hover',
          fontWeight: 600,
        }}
      >
        <Box
          component="h2"
          id={headingId}
          {...(decorative && { 'aria-hidden': true })}
          sx={{ m: 0, fontSize: 14, fontWeight: 600 }}
        >
          {heading}
        </Box>
        {aside && (
          <Box component="span" sx={{ color: 'text.secondary' }}>
            {aside}
          </Box>
        )}
      </Box>
      <Box sx={{ flex: 1, minHeight: '20rem', p: 4, overflow: 'auto' }}>
        {children}
      </Box>
    </Box>
  );
}
