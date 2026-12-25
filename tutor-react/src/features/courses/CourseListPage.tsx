import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { courseApi } from '../../api/course-api';
import { asApiError } from '../../api/errors';
import type { Course } from '../../api/models';
import { queryKeys } from '../../api/query-keys';
import { useSession } from '../../auth/session-context';
import { usePagination } from '../../hooks/use-pagination';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { PageHeader } from '../../ui/PageHeader';
import { Pagination } from '../../ui/Pagination';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { radius } from '../../ui/theme';
import { ContinuePracticeCard } from './ContinuePracticeCard';
import { NewCourseForm } from './NewCourseForm';
import { StudentCourseCard } from './StudentCourseCard';

const cardGrid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))',
  gap: 4,
} as const;

export function CourseListPage() {
  const { user } = useSession();
  const staff = user.role === 'ADMIN' || user.role === 'TEACHER';
  const [page, setPage] = usePagination();
  const [creating, setCreating] = useState(false);
  const courses = useQuery({
    queryKey: queryKeys.courses(page),
    queryFn: () => courseApi.list(page),
  });

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <PageHeader
        title={staff ? 'Courses' : 'My courses'}
        {...(!staff && {
          subtitle:
            'Pick up where you left off, or start a new practice session.',
        })}
      >
        {staff && !creating && (
          <Button variant="contained" onClick={() => setCreating(true)}>
            New course
          </Button>
        )}
        {!staff && (
          <Button
            variant="contained"
            component={RouterLink}
            to="/practice"
            startIcon={<SymbolIcon name="add" />}
          >
            Start practice
          </Button>
        )}
      </PageHeader>
      {creating && (
        <NewCourseForm
          admin={user.role === 'ADMIN'}
          onCancel={() => setCreating(false)}
        />
      )}
      {courses.isPending ? (
        <Loading variant="skeleton" label="Loading courses…" />
      ) : courses.isError ? (
        <ErrorBanner
          error={asApiError(courses.error)}
          onRetry={() => void courses.refetch()}
        />
      ) : (
        <>
          {courses.data.content.length === 0 ? (
            <EmptyState
              title="No courses"
              message={
                staff
                  ? 'Create a course to add topics and lessons.'
                  : 'Your enrolled courses will appear here.'
              }
            />
          ) : staff ? (
            <Box sx={cardGrid}>
              {courses.data.content.map((course) => (
                <StaffCourseCard key={course.id} course={course} />
              ))}
            </Box>
          ) : (
            <>
              <ContinuePracticeCard courses={courses.data.content} />
              <Box
                component="h2"
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2,
                  m: 0,
                  mb: 4,
                  fontSize: 22,
                  fontWeight: 600,
                }}
              >
                Your courses
                <Box
                  component="span"
                  sx={{
                    px: 2,
                    py: '2px',
                    bgcolor: 'action.hover',
                    borderRadius: `${radius.chip}px`,
                    color: 'text.secondary',
                    fontSize: 12,
                  }}
                >
                  {courses.data.totalElements}
                </Box>
              </Box>
              <Box sx={cardGrid}>
                {courses.data.content.map((course, index) => (
                  <StudentCourseCard
                    key={course.id}
                    course={course}
                    tone={index}
                  />
                ))}
              </Box>
            </>
          )}
          <Pagination page={courses.data} onNavigate={setPage} />
        </>
      )}
    </Box>
  );
}

function StaffCourseCard({ course }: { course: Course }) {
  return (
    <Card>
      <CardContent sx={{ display: 'grid', gap: 2 }}>
        <Typography variant="h2" component="h2">
          <Link component={RouterLink} to={`/courses/${course.id}`}>
            {course.title}
          </Link>
        </Typography>
        <Typography>
          {course.subject} · Grade {course.gradeLevel} · {course.teacherName}
        </Typography>
        {course.description && <Typography>{course.description}</Typography>}
        {course.status === 'ARCHIVED' && <Typography>Archived</Typography>}
      </CardContent>
    </Card>
  );
}
