import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink } from 'react-router';
import { lessonApi } from '../../api/lesson-api';
import type { Course } from '../../api/models';
import { progressApi } from '../../api/progress-api';
import { queryKeys } from '../../api/query-keys';
import { useSession } from '../../auth/session-context';
import { radius } from '../../ui/theme';
import { plural } from '../lessons/word-count';
import { courseInitials } from './course-initials';

const tones = ['primary', 'secondary', 'success'] as const;

export function StudentCourseCard({
  course,
  tone,
}: {
  course: Course;
  tone: number;
}) {
  const { user } = useSession();
  const palette = tones[tone % tones.length] ?? 'primary';
  const mastery = useQuery({
    queryKey: queryKeys.mastery(user.id, course.id),
    queryFn: () => progressApi.mastery(user.id, course.id),
  });
  const lessons = useQuery({
    queryKey: queryKeys.lessons(course.id, 0),
    queryFn: () => lessonApi.list(course.id),
  });

  const topics = mastery.data ?? [];
  const average = topics.length
    ? topics.reduce((sum, topic) => sum + topic.mastery, 0) / topics.length
    : null;
  const weakest = [...topics].sort(
    (left, right) => left.mastery - right.mastery,
  )[0];
  const lessonList = lessons.data?.content ?? [];
  const nextLesson =
    lessonList.find(({ topicId }) => topicId === weakest?.topicId) ??
    lessonList[0];
  const percent = average === null ? 0 : Math.round(average * 100);

  return (
    <Box
      component="article"
      data-tone={tone % tones.length}
      sx={{
        display: 'grid',
        gridTemplateRows: 'auto 1fr auto',
        height: 1,
        overflow: 'hidden',
        bgcolor: 'background.paper',
        border: 1,
        borderColor: 'divider',
        borderRadius: `${radius.card}px`,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          p: 5,
          bgcolor: `rgba(var(--mui-palette-${palette}-mainChannel) / 0.16)`,
        }}
      >
        <Box
          component="span"
          aria-hidden="true"
          sx={{
            display: 'grid',
            placeItems: 'center',
            minWidth: 44,
            height: 44,
            px: 2,
            bgcolor: 'background.paper',
            borderRadius: `${radius.control}px`,
            color: `${palette}.main`,
            fontSize: 16,
            fontWeight: 600,
          }}
        >
          {courseInitials(course.title)}
        </Box>
      </Box>
      <Box sx={{ display: 'grid', gap: 2, alignContent: 'start', p: 5, pb: 4 }}>
        <Box component="h2" sx={{ m: 0, fontSize: 16, fontWeight: 600 }}>
          <Link
            component={RouterLink}
            to={`/courses/${course.id}`}
            color="text.primary"
            underline="hover"
          >
            {course.title}
          </Link>
        </Box>
        <Box component="p" sx={{ m: 0, color: 'text.secondary' }}>
          {[
            course.teacherName,
            lessons.data && plural(lessons.data.totalElements, 'lesson'),
            plural(course.topics.length, 'topic'),
          ]
            .filter(Boolean)
            .join(' · ')}
        </Box>
        {average !== null && (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: '1fr auto',
              gap: '4px 8px',
              color: 'text.secondary',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            <span>Mastery</span>
            <Box component="strong" sx={{ color: 'text.primary' }}>
              {percent}%
            </Box>
            <Box
              role="meter"
              aria-label="Course mastery"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              sx={{
                gridColumn: '1 / -1',
                height: 6,
                overflow: 'hidden',
                bgcolor: 'action.hover',
                borderRadius: 3,
              }}
            >
              <Box
                component="span"
                sx={{
                  display: 'block',
                  height: 1,
                  width: `${average * 100}%`,
                  bgcolor: `${palette}.main`,
                  borderRadius: 'inherit',
                }}
              />
            </Box>
          </Box>
        )}
      </Box>
      <Box
        component="footer"
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 3,
          mx: 5,
          py: 3,
          borderTop: 1,
          borderColor: 'divider',
          fontSize: 12,
          fontWeight: 600,
        }}
      >
        <Box
          component="span"
          sx={{
            minWidth: 0,
            overflow: 'hidden',
            color: 'text.secondary',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {nextLesson
            ? `Next: ${nextLesson.title}`
            : `${course.subject} · Grade ${course.gradeLevel}`}
        </Box>
        <Link
          component={RouterLink}
          to={
            nextLesson ? `/lessons/${nextLesson.id}` : `/courses/${course.id}`
          }
          aria-label={`Open ${nextLesson ? nextLesson.title : course.title}`}
          underline="hover"
        >
          Open
        </Link>
      </Box>
    </Box>
  );
}
