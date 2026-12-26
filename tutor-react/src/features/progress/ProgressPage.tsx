import Box from '@mui/material/Box';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { asApiError } from '../../api/errors';
import { practiceApi } from '../../api/practice-api';
import { progressApi } from '../../api/progress-api';
import { queryKeys } from '../../api/query-keys';
import { useSession } from '../../auth/session-context';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { MutationError } from '../../ui/MutationError';
import { PageHeader } from '../../ui/PageHeader';
import { useMySessions } from '../practice/use-my-sessions';
import { useAllCourses } from '../questions/use-all-courses';
import { CoursePicker } from './CoursePicker';
import { ProgressSummary } from './ProgressSummary';

export function ProgressPage() {
  const { user } = useSession();
  const navigate = useNavigate();
  const courses = useAllCourses();
  const [selected, setSelected] = useState<string>();
  const courseId = selected ?? courses.data?.[0]?.id;
  const summary = useQuery({
    queryKey: queryKeys.studentProgress(user.id, courseId ?? ''),
    queryFn: async () => {
      const id = courseId ?? '';
      const [progress, mastery] = await Promise.all([
        progressApi.student(user.id, id),
        progressApi.mastery(user.id, id),
      ]);
      return { progress, mastery };
    },
    enabled: courseId !== undefined,
  });
  const sessions = useMySessions();
  const start = useMutation({
    mutationFn: (topicId: string) =>
      practiceApi.start({
        courseId: courseId ?? '',
        topicId,
        mode: 'SELF',
        questionCount: 5,
      }),
    onSuccess: (session) => navigate(`/practice/${session.id}`),
  });

  const selectCourse = (id: string) => {
    start.reset();
    setSelected(id);
  };

  const body = () => {
    if (courses.isPending) {
      return <Loading variant="skeleton" label="Loading courses…" />;
    }
    if (courses.isError) {
      return (
        <ErrorBanner
          error={asApiError(courses.error)}
          onRetry={() => void courses.refetch()}
        />
      );
    }
    if (!courseId) {
      return (
        <EmptyState
          title="No enrolled courses"
          message="Course progress appears after you enroll."
        />
      );
    }
    if (summary.isPending || sessions.isPending) {
      return <Loading variant="skeleton" label="Loading progress…" />;
    }
    if (summary.isError) {
      return (
        <ErrorBanner
          error={asApiError(summary.error)}
          onRetry={() => void summary.refetch()}
        />
      );
    }
    if (sessions.isError) {
      return (
        <ErrorBanner
          error={asApiError(sessions.error)}
          onRetry={() => void sessions.refetch()}
        />
      );
    }
    return (
      <>
        <Box sx={{ mb: start.isError ? 4 : 0 }}>
          <MutationError mutation={start} />
        </Box>
        <ProgressSummary
          progress={summary.data.progress}
          mastery={summary.data.mastery}
          sessions={sessions.data}
          student
          starting={start.isPending}
          onPractise={(topicId) => start.mutate(topicId)}
        />
      </>
    );
  };

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <PageHeader
        title="Progress"
        subtitle="How your mastery is growing in each course."
      >
        {courses.data && courseId && (
          <CoursePicker
            courses={courses.data}
            courseId={courseId}
            onChange={selectCourse}
          />
        )}
      </PageHeader>
      {body()}
    </Box>
  );
}
