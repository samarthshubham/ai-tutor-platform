import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router';
import { courseApi } from '../../api/course-api';
import { asApiError } from '../../api/errors';
import { queryKeys } from '../../api/query-keys';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { PageHeader } from '../../ui/PageHeader';
import { useAllCourses } from '../questions/use-all-courses';
import { ClassProgress } from './ClassProgress';
import { CoursePicker } from './CoursePicker';

export function ClassProgressPage() {
  const { courseId } = useParams();
  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      {courseId ? (
        <CourseClassProgress courseId={courseId} />
      ) : (
        <PickedClassProgress />
      )}
    </Box>
  );
}

function CourseClassProgress({ courseId }: { courseId: string }) {
  const course = useQuery({
    queryKey: queryKeys.course(courseId),
    queryFn: () => courseApi.get(courseId),
  });
  if (course.isPending) {
    return <Loading variant="skeleton" label="Loading courses…" />;
  }
  if (course.isError) {
    return (
      <ErrorBanner
        error={asApiError(course.error)}
        onRetry={() => void course.refetch()}
      />
    );
  }
  return (
    <>
      <PageHeader title="Class progress" subtitle={course.data.title}>
        <Button
          variant="outlined"
          component={RouterLink}
          to={`/courses/${course.data.id}`}
        >
          Back to course
        </Button>
      </PageHeader>
      <ClassProgress courseId={course.data.id} />
    </>
  );
}

function PickedClassProgress() {
  const courses = useAllCourses();
  const [selected, setSelected] = useState<string>();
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
  const courseId = selected ?? courses.data[0]?.id;
  if (!courseId) {
    return (
      <>
        <PageHeader title="Class progress" />
        <EmptyState
          title="No courses yet"
          message="Class progress appears when courses are available."
        />
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Class progress"
        subtitle="Where the class is strong and who needs help."
      >
        <CoursePicker
          courses={courses.data}
          courseId={courseId}
          onChange={setSelected}
        />
      </PageHeader>
      <ClassProgress courseId={courseId} />
    </>
  );
}
