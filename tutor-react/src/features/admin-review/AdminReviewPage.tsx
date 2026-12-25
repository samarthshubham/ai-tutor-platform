import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import { useQueries, useQuery } from '@tanstack/react-query';
import { courseApi } from '../../api/course-api';
import { asApiError } from '../../api/errors';
import { lessonApi } from '../../api/lesson-api';
import type { Course, StaffLesson } from '../../api/models';
import { queryKeys } from '../../api/query-keys';
import { usePagination } from '../../hooks/use-pagination';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { PageHeader } from '../../ui/PageHeader';
import { Pagination } from '../../ui/Pagination';
import { StatusChip } from '../../ui/StatusChip';
import { radius } from '../../ui/theme';
import { LessonActions } from '../lessons/LessonActions';
import { plural, wordCount } from '../lessons/word-count';

const sentDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

export function AdminReviewPage() {
  const [page, setPage] = usePagination();
  const queue = useQuery({
    queryKey: queryKeys.reviewQueue(page),
    queryFn: () => lessonApi.reviewQueue(page),
  });
  const courseIds = [
    ...new Set(queue.data?.content.map(({ courseId }) => courseId)),
  ];
  const courses = useQueries({
    queries: courseIds.map((id) => ({
      queryKey: queryKeys.course(id),
      queryFn: () => courseApi.get(id),
    })),
    combine: (results) =>
      new Map(
        results.flatMap((result, index) =>
          result.data ? [[courseIds[index], result.data] as const] : [],
        ),
      ),
  });

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <PageHeader
        title="Lesson review"
        subtitle="Lessons teachers sent for review. Publishing makes them visible to students and indexes them for the tutor."
      >
        {queue.data && (
          <StatusChip tone="info">
            {queue.data.totalElements} waiting
          </StatusChip>
        )}
      </PageHeader>
      {queue.isPending ? (
        <Loading variant="skeleton" label="Loading review queue…" />
      ) : queue.isError ? (
        <ErrorBanner
          error={asApiError(queue.error)}
          onRetry={() => void queue.refetch()}
        />
      ) : (
        <>
          {queue.data.content.length === 0 ? (
            <EmptyState
              title="No lessons to review"
              message="Submitted lessons will appear here."
            />
          ) : (
            <Box sx={{ display: 'grid', gap: 6 }}>
              {queue.data.content.map((lesson) => (
                <ReviewCard
                  key={lesson.id}
                  lesson={lesson}
                  course={courses.get(lesson.courseId)}
                  onChanged={() => setPage(0)}
                />
              ))}
            </Box>
          )}
          <Pagination page={queue.data} onNavigate={setPage} />
        </>
      )}
    </Box>
  );
}

interface ReviewCardProps {
  lesson: StaffLesson;
  course: Course | undefined;
  onChanged: () => void;
}

function ReviewCard({ lesson, course, onChanged }: ReviewCardProps) {
  const topic = course?.topics.find(({ id }) => id === lesson.topicId)?.name;
  const details = course
    ? [
        course.title,
        topic,
        course.teacherId === lesson.authorId ? course.teacherName : undefined,
      ].filter(Boolean)
    : [];

  return (
    <Card
      data-testid="review-card"
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 4,
        px: 6,
        py: 5,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          minWidth: 0,
          overflowWrap: 'anywhere',
        }}
      >
        {course && (
          <Box
            component="span"
            aria-hidden="true"
            sx={{
              display: 'grid',
              flex: 'none',
              placeItems: 'center',
              width: 44,
              height: 44,
              borderRadius: `${radius.control}px`,
              bgcolor: 'rgba(var(--mui-palette-primary-mainChannel) / 0.16)',
              color: 'primary.main',
              fontWeight: 600,
            }}
          >
            {course.title.slice(0, 2)}
          </Box>
        )}
        <div>
          <Box component="h2" sx={{ m: 0, fontSize: 16, fontWeight: 600 }}>
            {lesson.title}
          </Box>
          <Box component="p" sx={{ m: 0, color: 'text.secondary' }}>
            {[
              ...details,
              `Sent ${sentDate.format(new Date(lesson.updatedAt))}`,
            ].join(' · ')}
          </Box>
        </div>
      </Box>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 4,
          minWidth: 0,
        }}
      >
        <Box component="span" sx={{ color: 'text.secondary' }}>
          {plural(wordCount(lesson.bodyMarkdown), 'word')}
        </Box>
        <LessonActions lesson={lesson} reviewOnly onChanged={onChanged} />
      </Box>
    </Card>
  );
}
