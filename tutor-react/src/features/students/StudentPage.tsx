import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link as RouterLink, useParams, useSearchParams } from 'react-router';
import { allPages } from '../../api/all-pages';
import { courseApi } from '../../api/course-api';
import type { ApiError } from '../../api/errors';
import { asApiError } from '../../api/errors';
import type { PracticeSession, UserSummary } from '../../api/models';
import { practiceApi } from '../../api/practice-api';
import { progressApi } from '../../api/progress-api';
import { queryKeys } from '../../api/query-keys';
import { userApi } from '../../api/user-api';
import { useSession } from '../../auth/session-context';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { PageHeader } from '../../ui/PageHeader';
import { StatusChip, type StatusTone } from '../../ui/StatusChip';
import { MasteryBars } from '../progress/MasteryBars';
import { ProgressSummary } from '../progress/ProgressSummary';
import { decimal } from '../progress/mastery-bands';
import { avatar, panel } from '../progress/progress-styles';
import { AssignPracticeDialog } from './AssignPracticeDialog';
import {
  enrolledMastery,
  lastStudentActivity,
  studentInitials,
} from './student-data';

const SESSION_MODE: Record<PracticeSession['mode'], string> = {
  ASSIGNED: 'Assigned practice',
  ADAPTIVE: 'Adaptive practice',
  SELF: 'Self practice',
};

const mediumDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

function sessionStatus(session: PracticeSession): {
  label: string;
  tone: StatusTone;
} {
  switch (session.status) {
    case 'GRADED':
      return { label: 'Graded', tone: 'success' };
    case 'SUBMITTED':
      return { label: 'Waiting for grades', tone: 'warning' };
    case 'IN_PROGRESS':
      return session.mode === 'ASSIGNED' && !lastStudentActivity([session])
        ? { label: 'Assigned', tone: 'warning' }
        : { label: 'In progress', tone: 'info' };
  }
}

const NOT_FOUND: ApiError = {
  status: 404,
  code: 'NOT_FOUND',
  message: 'Student not found.',
};

export function StudentPage() {
  const { studentId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const { user } = useSession();
  const queryClient = useQueryClient();
  const teacher = user.role === 'TEACHER';
  const [selection, setSelection] = useState<{
    studentId: string;
    courseId: string;
  }>();
  const [assigning, setAssigning] = useState(false);

  const profile = useQuery({
    queryKey: ['students', studentId, 'profile'],
    queryFn: async () => {
      const courses = await allPages((page) => courseApi.list(page));
      const enrollments = await enrolledMastery(studentId, courses);
      const students: UserSummary[] = teacher
        ? (
            await Promise.all(
              enrollments.map(({ course }) => courseApi.students(course.id)),
            )
          ).flat()
        : await userApi.myStudents();
      const student = students.find(({ id }) => id === studentId);
      if (!student) {
        throw NOT_FOUND;
      }
      return {
        student,
        enrollments,
        courses: enrollments.map(({ course }) => course),
      };
    },
  });
  const sessions = useQuery({
    queryKey: queryKeys.practiceSessions({ studentId }),
    queryFn: () => allPages((page) => practiceApi.list({ studentId, page })),
    enabled: profile.isSuccess,
  });

  const preferred =
    selection?.studentId === studentId
      ? selection.courseId
      : searchParams.get('courseId');
  const courses = profile.data?.courses ?? [];
  const courseId =
    courses.find(({ id }) => id === preferred)?.id ?? courses[0]?.id;
  const progress = useQuery({
    queryKey: queryKeys.studentProgress(studentId, courseId ?? ''),
    queryFn: () => progressApi.student(studentId, courseId ?? ''),
    enabled: courseId !== undefined,
  });

  if (profile.isPending) {
    return <Loading variant="skeleton" label="Loading student…" />;
  }
  if (profile.isError) {
    return (
      <ErrorBanner
        error={asApiError(profile.error)}
        onRetry={() => void profile.refetch()}
      />
    );
  }

  const { student, enrollments } = profile.data;
  const assignmentCourses = courses.filter(({ status }) => status === 'ACTIVE');
  const canAssign =
    (teacher || user.role === 'TUTOR') && assignmentCourses.length > 0;
  const mastery =
    enrollments.find(({ course }) => course.id === courseId)?.mastery ?? [];
  const courseSessions =
    sessions.data?.filter((session) => session.courseId === courseId) ?? [];
  const lastPractice = sessions.data
    ? lastStudentActivity(sessions.data)
    : null;
  const subtitle = [
    ...courses.map(({ title }) => title),
    ...(lastPractice
      ? [`Last practice ${mediumDate.format(new Date(lastPractice))}`]
      : []),
  ].join(' · ');
  const selectCourse = (id: string) =>
    setSelection({ studentId, courseId: id });

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 4 }}>
        <Box
          component="span"
          aria-hidden="true"
          sx={{ ...avatar, width: 48, height: 48, mt: 1 }}
        >
          {studentInitials(student.displayName)}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
          <PageHeader title={student.displayName} subtitle={subtitle}>
            {!teacher && (
              <Button component={RouterLink} to="/students">
                {user.role === 'PARENT' ? 'My children' : 'My students'}
              </Button>
            )}
            {canAssign && (
              <Button variant="contained" onClick={() => setAssigning(true)}>
                Assign practice
              </Button>
            )}
          </PageHeader>
        </Box>
      </Box>
      {courseId ? (
        <>
          {teacher && (
            <Button
              component={RouterLink}
              to={`/courses/${courseId}/progress`}
              sx={{ mb: 2 }}
            >
              Back to class progress
            </Button>
          )}
          <Tabs
            value={courseId}
            onChange={(_, next: string) => selectCourse(next)}
            aria-label="Courses"
            variant="scrollable"
            sx={{ borderBottom: 1, borderColor: 'divider', mb: 6 }}
          >
            {courses.map((course) => (
              <Tab key={course.id} label={course.title} value={course.id} />
            ))}
          </Tabs>
          {progress.isPending || sessions.isPending ? (
            <Loading variant="skeleton" label="Loading progress…" />
          ) : progress.isError ? (
            <ErrorBanner
              error={asApiError(progress.error)}
              onRetry={() => void progress.refetch()}
            />
          ) : sessions.isError ? (
            <ErrorBanner
              error={asApiError(sessions.error)}
              onRetry={() => void sessions.refetch()}
            />
          ) : (
            <Box sx={{ display: 'grid', gap: 6 }}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: 'minmax(0, 1fr)',
                    md: 'minmax(0, 2fr) minmax(0, 3fr)',
                  },
                  gap: 6,
                  alignItems: 'start',
                }}
              >
                <Box component="section" aria-label="Topic mastery" sx={panel}>
                  <h2>Topic mastery</h2>
                  {mastery.length ? (
                    <MasteryBars topics={mastery} />
                  ) : (
                    <EmptyState
                      title="No graded practice yet"
                      message="Progress appears after a practice answer is graded."
                    />
                  )}
                </Box>
                <Box
                  component="section"
                  aria-label="Practice sessions"
                  sx={{ ...panel, minWidth: 0 }}
                >
                  <h2>Practice sessions</h2>
                  {courseSessions.length ? (
                    <SessionTable sessions={courseSessions} />
                  ) : (
                    <EmptyState
                      title="No practice sessions"
                      message="Practice sessions for this course will appear here."
                    />
                  )}
                </Box>
              </Box>
              {progress.data.attemptsGraded > 0 && (
                <ProgressSummary
                  progress={progress.data}
                  mastery={mastery}
                  sessions={courseSessions}
                  showMastery={false}
                />
              )}
            </Box>
          )}
        </>
      ) : (
        <EmptyState
          title="No enrolled courses"
          message="Course progress appears after this student enrolls."
        />
      )}
      {assigning && (
        <AssignPracticeDialog
          studentId={student.id}
          studentName={student.displayName}
          courses={assignmentCourses}
          courseId={
            assignmentCourses.find(({ id }) => id === courseId)?.id ??
            assignmentCourses[0]?.id ??
            ''
          }
          onClose={() => setAssigning(false)}
          onAssigned={(session) => {
            setAssigning(false);
            selectCourse(session.courseId);
            void queryClient.invalidateQueries({
              queryKey: queryKeys.practiceSessions({ studentId }),
            });
          }}
        />
      )}
    </Box>
  );
}

function SessionTable({ sessions }: { sessions: PracticeSession[] }) {
  return (
    <Box
      tabIndex={0}
      role="region"
      aria-label="Practice sessions table"
      sx={{ overflowX: 'auto' }}
    >
      <Box
        component="table"
        aria-label="Practice sessions"
        sx={{
          width: 1,
          borderCollapse: 'collapse',
          '& th, & td': {
            px: 2,
            py: 3,
            borderBottom: 1,
            borderColor: 'divider',
            textAlign: 'start',
            verticalAlign: 'top',
          },
          '& thead th': { color: 'text.secondary' },
          '& small': { display: 'block', color: 'text.secondary' },
        }}
      >
        <thead>
          <tr>
            <th scope="col">Session</th>
            <th scope="col">Status</th>
            <th scope="col">Score</th>
            <th scope="col">Details</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((session) => {
            const status = sessionStatus(session);
            const graded = session.status === 'GRADED';
            return (
              <tr key={session.id}>
                <td>
                  {session.title}
                  <small>
                    {SESSION_MODE[session.mode]} ·{' '}
                    {mediumDate.format(new Date(session.createdAt))}
                    {session.dueAt &&
                      ` · Due ${mediumDate.format(new Date(session.dueAt))}`}
                  </small>
                </td>
                <td>
                  <StatusChip tone={status.tone}>{status.label}</StatusChip>
                </td>
                <td>
                  {session.averageScore === null
                    ? '—'
                    : `${decimal.format(session.averageScore)}%`}
                </td>
                <td>
                  <Button
                    component={RouterLink}
                    to={`/practice/${session.id}/results`}
                    aria-label={`${graded ? 'Results for' : 'View'} ${session.title}`}
                  >
                    {graded ? 'Results' : 'View'}
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </Box>
    </Box>
  );
}
