import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink, useParams } from 'react-router';
import { asApiError } from '../../api/errors';
import { lessonApi } from '../../api/lesson-api';
import type { StaffLesson } from '../../api/models';
import { queryKeys } from '../../api/query-keys';
import { useSession } from '../../auth/session-context';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { Markdown } from '../../ui/Markdown';
import { PageHeader } from '../../ui/PageHeader';
import { StatusChip } from '../../ui/StatusChip';
import { radius } from '../../ui/theme';
import { LessonActions } from './LessonActions';
import { LessonIndexChip } from './LessonIndexChip';
import { ReviewerComment } from './ReviewerComment';
import {
  indexedVersion,
  isStaffLesson,
  lessonStatusChip,
} from './lesson-status';
import { readingMinutes } from './word-count';

const eyebrow = {
  m: 0,
  color: 'text.secondary',
  fontSize: 14,
  fontWeight: 600,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
} as const;

export function LessonReaderPage() {
  const { lessonId = '' } = useParams();
  const { user } = useSession();
  const lesson = useQuery({
    queryKey: queryKeys.lesson(lessonId),
    queryFn: () => lessonApi.get(lessonId),
  });

  if (lesson.isPending) {
    return <Loading variant="skeleton" label="Loading lesson…" />;
  }
  if (lesson.isError) {
    return (
      <ErrorBanner
        error={asApiError(lesson.error)}
        onRetry={() => void lesson.refetch()}
      />
    );
  }
  const current = lesson.data;
  const readsCourse = user.role !== 'TUTOR' && user.role !== 'PARENT';

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      {readsCourse && (
        <Button component={RouterLink} to={`/courses/${current.courseId}`}>
          Back to course
        </Button>
      )}
      {isStaffLesson(current) && <StaffBar lesson={current} />}
      <Box sx={{ maxWidth: 720, mx: 'auto' }}>
        {isStaffLesson(current) && current.reviewComment && (
          <ReviewerComment comment={current.reviewComment} />
        )}
        <Box component="p" sx={{ ...eyebrow, mb: 2 }}>
          {readingMinutes(current.bodyMarkdown)} min read
        </Box>
        <PageHeader title={current.title} />
        <Box
          component="article"
          sx={{
            fontSize: 16,
            lineHeight: 1.7,
            '& :is(h2, h3)': { mt: 6, mb: 2 },
            '& blockquote': {
              mx: 0,
              px: 4,
              borderLeft: 3,
              borderColor: 'secondary.main',
              color: 'text.secondary',
            },
          }}
        >
          <Markdown source={current.bodyMarkdown} />
        </Box>
      </Box>
    </Box>
  );
}

function StaffBar({ lesson }: { lesson: StaffLesson }) {
  const { user } = useSession();
  const chip = lessonStatusChip(lesson);
  const staff = user.role === 'ADMIN' || user.role === 'TEACHER';

  return (
    <Box
      component="section"
      aria-label="Staff view"
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: 3,
        rowGap: 2,
        mt: 4,
        mb: 8,
        px: 4,
        py: 3,
        bgcolor: 'action.hover',
        borderRadius: `${radius.card}px`,
      }}
    >
      <Box component="span" sx={eyebrow}>
        Staff only
      </Box>
      <StatusChip tone={chip.tone}>{chip.label}</StatusChip>
      {staff && (
        <LessonIndexChip
          lessonId={lesson.id}
          publishedVersion={indexedVersion(lesson)}
        />
      )}
      <Box sx={{ ml: 'auto' }}>
        <LessonActions lesson={lesson} />
      </Box>
    </Box>
  );
}
