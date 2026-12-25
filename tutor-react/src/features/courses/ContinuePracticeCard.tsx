import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink } from 'react-router';
import { allPages } from '../../api/all-pages';
import type { Course } from '../../api/models';
import { practiceApi } from '../../api/practice-api';
import { queryKeys } from '../../api/query-keys';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { radius } from '../../ui/theme';

const IN_PROGRESS = { status: 'IN_PROGRESS' } as const;

export function ContinuePracticeCard({ courses }: { courses: Course[] }) {
  const sessions = useQuery({
    queryKey: [...queryKeys.practiceSessions(IN_PROGRESS), 'all'],
    queryFn: () =>
      allPages((page) => practiceApi.list({ ...IN_PROGRESS, page })),
  });
  const session = sessions.data
    ?.filter(({ status }) => status === 'IN_PROGRESS')
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .at(0);
  if (!session) {
    return null;
  }
  const answered = session.items.filter(
    ({ attempt }) => attempt.status !== 'DRAFT',
  ).length;
  const courseTitle = courses.find(({ id }) => id === session.courseId)?.title;

  return (
    <Box
      component="section"
      aria-label="Continue practice"
      sx={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 4,
        mb: 6,
        px: 6,
        py: 5,
        bgcolor: 'background.paper',
        border: 1,
        borderColor: 'divider',
        borderRadius: `${radius.card}px`,
      }}
    >
      <Box
        component="span"
        sx={{
          display: 'grid',
          placeItems: 'center',
          flex: '0 0 48px',
          height: 48,
          bgcolor: 'rgba(var(--mui-palette-primary-mainChannel) / 0.16)',
          borderRadius: `${radius.control}px`,
          color: 'primary.main',
        }}
      >
        <SymbolIcon name="play_arrow" />
      </Box>
      <Box sx={{ display: 'grid', flex: 1, minWidth: '12rem', gap: '2px' }}>
        <Box
          component="span"
          sx={{
            color: 'text.secondary',
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
          }}
        >
          Continue
        </Box>
        <Box component="strong" sx={{ fontSize: 16 }}>
          {session.title}
        </Box>
        <Box component="span" sx={{ color: 'text.secondary' }}>
          {courseTitle && `${courseTitle} · `}
          {answered} of {session.items.length} answered
        </Box>
      </Box>
      <Button
        variant="outlined"
        component={RouterLink}
        to={`/practice/${session.id}`}
      >
        Resume
      </Button>
    </Box>
  );
}
