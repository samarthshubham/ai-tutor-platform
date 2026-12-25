import Box from '@mui/material/Box';
import { Link as RouterLink } from 'react-router';
import { StatusChip } from '../../ui/StatusChip';
import { radius } from '../../ui/theme';
import { percent } from '../progress/mastery-bands';
import { avatar } from '../progress/progress-styles';
import { DEVELOPING_MASTERY, studentInitials } from './student-data';

export interface StudentCardData {
  id: string;
  displayName: string;
  courses: string[];
  averageMastery: number | null;
  lastActiveAt: string | null;
  weakestTopic: string | null;
}

const mediumDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

export function StudentCard({ student }: { student: StudentCardData }) {
  const mastery = student.averageMastery;
  return (
    <Box
      component="article"
      data-testid="student-card"
      sx={{
        position: 'relative',
        height: 1,
        display: 'grid',
        alignContent: 'start',
        gap: 4,
        p: 5,
        bgcolor: 'background.paper',
        border: 1,
        borderColor: 'divider',
        borderRadius: `${radius.card}px`,
        '& dl, & .mastery': {
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '4px 8px',
          m: 0,
        },
        '& dt, & .mastery > span': { color: 'text.secondary', fontSize: 12 },
        '& dd': { m: 0, overflowWrap: 'anywhere' },
      }}
    >
      <Box
        component="header"
        sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 3 }}
      >
        <Box
          component="span"
          aria-hidden="true"
          sx={{ ...avatar, width: 48, height: 48 }}
        >
          {studentInitials(student.displayName)}
        </Box>
        <Box sx={{ flex: '1 1 7rem', minWidth: 0, overflowWrap: 'anywhere' }}>
          <Box component="h2" sx={{ m: 0, fontSize: 16, fontWeight: 600 }}>
            <Box
              component={RouterLink}
              to={`/students/${student.id}`}
              sx={{
                color: 'inherit',
                textDecoration: 'none',
                '&::after': {
                  content: '""',
                  position: 'absolute',
                  inset: 0,
                  borderRadius: `${radius.card}px`,
                },
                '&:focus-visible::after': {
                  outline: 2,
                  outlineColor: 'primary.main',
                  outlineOffset: 2,
                },
              }}
            >
              {student.displayName}
            </Box>
          </Box>
          <Box component="p" sx={{ m: 0, color: 'text.secondary' }}>
            {student.courses.join(' · ') || 'No enrolled courses'}
          </Box>
        </Box>
        {mastery !== null && mastery < DEVELOPING_MASTERY && (
          <StatusChip tone="warning">Needs help</StatusChip>
        )}
      </Box>
      <div className="mastery">
        <span>Average mastery</span>
        <Box component="strong" sx={{ textAlign: 'end', fontSize: 12 }}>
          {mastery === null ? 'No grades yet' : percent.format(mastery)}
        </Box>
        {mastery !== null && (
          <Box
            role="meter"
            aria-label="Average mastery"
            aria-valuemin={0}
            aria-valuemax={1}
            aria-valuenow={mastery}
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
                width: `${mastery * 100}%`,
                bgcolor: 'primary.main',
              }}
            />
          </Box>
        )}
      </div>
      <Box component="dl" sx={{ pt: 3, borderTop: 1, borderColor: 'divider' }}>
        <div>
          <dt>Last practice</dt>
          <dd>
            {student.lastActiveAt
              ? mediumDate.format(new Date(student.lastActiveAt))
              : 'No practice activity yet'}
          </dd>
        </div>
        <div>
          <dt>Weakest topic</dt>
          <dd>{student.weakestTopic ?? 'No graded topics yet'}</dd>
        </div>
      </Box>
    </Box>
  );
}
