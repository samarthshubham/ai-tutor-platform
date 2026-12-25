import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink } from 'react-router';
import { asApiError } from '../../api/errors';
import { lessonApi } from '../../api/lesson-api';
import type { Course, Lesson } from '../../api/models';
import { queryKeys } from '../../api/query-keys';
import { usePagination } from '../../hooks/use-pagination';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { Pagination } from '../../ui/Pagination';
import { StatusChip } from '../../ui/StatusChip';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { LessonIndexChip } from '../lessons/LessonIndexChip';
import {
  indexedVersion,
  isStaffLesson,
  lessonStatusChip,
} from '../lessons/lesson-status';
import { GroupTitle, Rows } from './Rows';

const editedDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
});

interface LessonGroup {
  id: string;
  heading: string;
  lessons: Lesson[];
}

function groupLessons(course: Course, lessons: Lesson[]): LessonGroup[] {
  const topics = [...course.topics].sort(
    (left, right) => left.position - right.position,
  );
  const known = new Set(topics.map(({ id }) => id));
  return [
    ...topics.map((topic) => ({
      id: topic.id,
      heading: `${topic.position}. ${topic.name}`,
      lessons: lessons.filter(({ topicId }) => topicId === topic.id),
    })),
    {
      id: 'other',
      heading: 'Other lessons',
      lessons: lessons.filter(({ topicId }) => !known.has(topicId)),
    },
  ].filter((group) => group.lessons.length > 0);
}

export function LessonsTab({
  course,
  staff,
}: {
  course: Course;
  staff: boolean;
}) {
  const [page, setPage] = usePagination();
  const lessons = useQuery({
    queryKey: queryKeys.lessons(course.id, page),
    queryFn: () => lessonApi.list(course.id, page),
  });

  if (lessons.isPending) {
    return <Loading variant="skeleton" label="Loading lessons…" />;
  }
  if (lessons.isError) {
    return (
      <ErrorBanner
        error={asApiError(lessons.error)}
        onRetry={() => void lessons.refetch()}
      />
    );
  }
  return (
    <>
      {lessons.data.content.length === 0 ? (
        <EmptyState
          title="No lessons"
          message={
            staff && course.topics.length === 0
              ? 'Add a topic before creating a lesson.'
              : 'Available lessons will appear here.'
          }
        />
      ) : (
        groupLessons(course, lessons.data.content).map((group) => (
          <section key={group.id} aria-label={group.heading}>
            <GroupTitle>{group.heading}</GroupTitle>
            <Rows>
              {group.lessons.map((lesson) => (
                <LessonRow key={lesson.id} lesson={lesson} />
              ))}
            </Rows>
          </section>
        ))
      )}
      <Pagination page={lessons.data} onNavigate={setPage} />
    </>
  );
}

function LessonRow({ lesson }: { lesson: Lesson }) {
  return (
    <li>
      <Box component="span" sx={{ display: 'flex', color: 'text.secondary' }}>
        <SymbolIcon name="description" />
      </Box>
      <Link
        component={RouterLink}
        to={`/lessons/${lesson.id}`}
        color="text.primary"
        underline="hover"
        sx={{ flex: '1 1 12rem', minWidth: 0, overflowWrap: 'anywhere' }}
      >
        {lesson.title}
      </Link>
      {isStaffLesson(lesson) && (
        <>
          <Box component="span" sx={{ color: 'text.secondary' }}>
            Edited {editedDate.format(new Date(lesson.updatedAt))}
          </Box>
          <LessonIndexChip
            lessonId={lesson.id}
            publishedVersion={indexedVersion(lesson)}
          />
          <StatusChip tone={lessonStatusChip(lesson).tone}>
            {lessonStatusChip(lesson).label}
          </StatusChip>
        </>
      )}
    </li>
  );
}
