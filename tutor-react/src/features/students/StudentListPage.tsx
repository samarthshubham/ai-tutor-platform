import Box from '@mui/material/Box';
import { useQuery } from '@tanstack/react-query';
import { allPages } from '../../api/all-pages';
import { courseApi } from '../../api/course-api';
import { asApiError } from '../../api/errors';
import { practiceApi } from '../../api/practice-api';
import { queryKeys } from '../../api/query-keys';
import { userApi } from '../../api/user-api';
import { useSession } from '../../auth/session-context';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { PageHeader } from '../../ui/PageHeader';
import { StudentCard, type StudentCardData } from './StudentCard';
import { enrolledMastery, lastStudentActivity } from './student-data';

async function loadStudentCards(): Promise<StudentCardData[]> {
  const [students, courses, sessions] = await Promise.all([
    userApi.myStudents(),
    allPages((page) => courseApi.list(page)),
    allPages((page) => practiceApi.list({ page })),
  ]);
  return Promise.all(
    students.map(async ({ id, displayName }) => {
      const enrollments = await enrolledMastery(id, courses);
      const topics = enrollments.flatMap(({ mastery }) => mastery);
      const weakest = topics.reduce<(typeof topics)[number] | null>(
        (lowest, topic) =>
          !lowest || topic.mastery < lowest.mastery ? topic : lowest,
        null,
      );
      return {
        id,
        displayName,
        courses: enrollments.map(({ course }) => course.title),
        averageMastery: topics.length
          ? topics.reduce((sum, topic) => sum + topic.mastery, 0) /
            topics.length
          : null,
        weakestTopic: weakest?.topicName ?? null,
        lastActiveAt: lastStudentActivity(
          sessions.filter((session) => session.studentId === id),
        ),
      };
    }),
  );
}

export function StudentListPage() {
  const { user } = useSession();
  const parent = user.role === 'PARENT';
  const cards = useQuery({
    queryKey: [...queryKeys.myStudents, 'cards'],
    queryFn: loadStudentCards,
  });

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <PageHeader
        title={parent ? 'My children' : 'My students'}
        subtitle={
          parent
            ? 'Open a child’s card to see their progress.'
            : 'Open a student’s card to see their progress and assign practice.'
        }
      />
      {cards.isPending ? (
        <Loading variant="skeleton" label="Loading students…" />
      ) : cards.isError ? (
        <ErrorBanner
          error={asApiError(cards.error)}
          onRetry={() => void cards.refetch()}
        />
      ) : cards.data.length === 0 ? (
        <EmptyState
          title="No students yet"
          message="Students linked to your account will appear here."
        />
      ) : (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns:
              'repeat(auto-fill, minmax(min(280px, 100%), 1fr))',
            gap: 6,
          }}
        >
          {cards.data.map((student) => (
            <StudentCard key={student.id} student={student} />
          ))}
        </Box>
      )}
    </Box>
  );
}
