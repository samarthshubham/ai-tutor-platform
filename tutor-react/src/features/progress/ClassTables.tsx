import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import type { CourseProgress, StudentSummary } from '../../api/models';
import { EmptyState } from '../../ui/EmptyState';
import { StatusChip } from '../../ui/StatusChip';
import { DEVELOPING_MASTERY, studentInitials } from '../students/student-data';
import { percent } from './mastery-bands';
import { avatar, panel, tile, tiles } from './progress-styles';

type SortKey =
  | 'displayName'
  | 'averageMastery'
  | 'attemptsGraded'
  | 'lastActiveAt';

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'displayName', label: 'Student' },
  { key: 'averageMastery', label: 'Average mastery' },
  { key: 'attemptsGraded', label: 'Graded attempts' },
  { key: 'lastActiveAt', label: 'Last active' },
];

const BAND_FILL = {
  secure: 'success.main',
  developing: 'primary.main',
  beginning: 'error.main',
} as const;
const mediumDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });
const dayMonth = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
});

function band(mastery: number): keyof typeof BAND_FILL {
  if (mastery >= 0.75) {
    return 'secure';
  }
  return mastery >= DEVELOPING_MASTERY ? 'developing' : 'beginning';
}

function compareStudents(
  key: SortKey,
  left: StudentSummary,
  right: StudentSummary,
): number {
  if (key === 'averageMastery' || key === 'attemptsGraded') {
    return left[key] - right[key];
  }
  if (key === 'lastActiveAt') {
    const time = (date: string | null) =>
      date ? Date.parse(date) : Number.MIN_SAFE_INTEGER;
    return time(left.lastActiveAt) - time(right.lastActiveAt);
  }
  return left[key].localeCompare(right[key]);
}

const table = {
  width: 1,
  borderCollapse: 'collapse',
  '& caption': { textAlign: 'start', fontSize: 16, fontWeight: 600, mb: 3 },
  '& th, & td': {
    px: 2,
    py: 3,
    borderBottom: 1,
    borderColor: 'divider',
    textAlign: 'start',
  },
  '& thead th': { color: 'text.secondary' },
  '& tbody th': { fontWeight: 400 },
  '& tbody tr:last-of-type > *': { borderBottom: 0 },
  '& .count': { textAlign: 'end' },
} as const;

interface ClassTablesProps {
  progress: CourseProgress;
  linkStudents: boolean;
}

export function ClassTables({ progress, linkStudents }: ClassTablesProps) {
  const [sort, setSort] = useState<{ key: SortKey; ascending: boolean }>({
    key: 'displayName',
    ascending: true,
  });
  const graded = progress.studentSummaries.filter(
    ({ attemptsGraded }) => attemptsGraded > 0,
  );
  const averageMastery = graded.length
    ? graded.reduce((sum, { averageMastery: mastery }) => sum + mastery, 0) /
      graded.length
    : null;
  const needHelp = graded.filter(
    ({ averageMastery: mastery }) => mastery < DEVELOPING_MASTERY,
  ).length;
  const attention = [...graded]
    .sort(
      (left, right) =>
        left.averageMastery - right.averageMastery ||
        left.displayName.localeCompare(right.displayName),
    )
    .slice(0, 5);
  const students = [...progress.studentSummaries].sort(
    (left, right) =>
      (sort.ascending ? 1 : -1) * compareStudents(sort.key, left, right) ||
      left.displayName.localeCompare(right.displayName),
  );

  const sortBy = (key: SortKey) =>
    setSort((current) => ({
      key,
      ascending:
        current.key === key ? !current.ascending : key === 'displayName',
    }));

  const studentName = (student: StudentSummary) =>
    linkStudents ? (
      <Link
        component={RouterLink}
        to={`/students/${student.studentId}?courseId=${progress.courseId}`}
      >
        {student.displayName}
      </Link>
    ) : (
      student.displayName
    );

  return (
    <Box sx={{ display: 'grid', gap: 6 }}>
      <Box component="dl" aria-label="Class summary" sx={tiles}>
        <Box sx={tile}>
          <dt>Enrolled students</dt>
          <dd>{progress.students}</dd>
        </Box>
        <Box sx={tile}>
          <dt>Average mastery</dt>
          <dd>
            {averageMastery === null ? '—' : percent.format(averageMastery)}
          </dd>
        </Box>
        <Box sx={tile}>
          <dt>Need help</dt>
          <Box
            component="dd"
            sx={{ color: needHelp > 0 ? 'error.main' : undefined }}
          >
            {needHelp}
          </Box>
        </Box>
      </Box>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            md: 'minmax(0, 3fr) minmax(0, 2fr)',
          },
          gap: 6,
          alignItems: 'start',
        }}
      >
        <Box
          component="section"
          aria-label="Topics"
          sx={{ ...panel, minWidth: 0, overflowX: 'auto' }}
        >
          {progress.topics.length ? (
            <Box component="table" sx={table}>
              <caption>Mastery by topic</caption>
              <thead>
                <tr>
                  <th scope="col">Topic</th>
                  <th scope="col">Average mastery</th>
                  <th scope="col" className="count">
                    Students below Developing
                  </th>
                </tr>
              </thead>
              <tbody>
                {progress.topics.map((topic) => (
                  <tr key={topic.topicId}>
                    <th scope="row">{topic.topicName}</th>
                    <td>
                      <Box
                        sx={{ display: 'flex', alignItems: 'center', gap: 3 }}
                      >
                        <Box
                          role="meter"
                          aria-label={`${topic.topicName} average mastery`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.round(topic.averageMastery * 100)}
                          sx={{
                            flex: 1,
                            minWidth: 64,
                            height: 8,
                            overflow: 'hidden',
                            bgcolor: 'action.hover',
                            borderRadius: 4,
                          }}
                        >
                          <Box
                            component="span"
                            sx={{
                              display: 'block',
                              height: 1,
                              width: `${topic.averageMastery * 100}%`,
                              bgcolor: BAND_FILL[band(topic.averageMastery)],
                            }}
                          />
                        </Box>
                        <strong>{percent.format(topic.averageMastery)}</strong>
                      </Box>
                    </td>
                    <td className="count">
                      <StatusChip
                        tone={
                          topic.studentsBelowDeveloping > 0 &&
                          topic.averageMastery < DEVELOPING_MASTERY
                            ? 'warning'
                            : 'neutral'
                        }
                      >
                        {topic.studentsBelowDeveloping}
                      </StatusChip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Box>
          ) : (
            <EmptyState
              title="No assessed topics"
              message="Topics appear here once a grade has been recorded."
            />
          )}
        </Box>
        <Box component="section" aria-labelledby="attention-title" sx={panel}>
          <h2 id="attention-title">Needs attention</h2>
          {attention.length ? (
            <Box
              component="ul"
              sx={{ display: 'grid', gap: 3, m: 0, p: 0, listStyle: 'none' }}
            >
              {attention.map((student) => (
                <Box
                  component="li"
                  key={student.studentId}
                  sx={{ display: 'flex', alignItems: 'center', gap: 3 }}
                >
                  <Box component="span" aria-hidden="true" sx={avatar}>
                    {studentInitials(student.displayName)}
                  </Box>
                  <Box sx={{ display: 'grid', flex: 1, minWidth: 0 }}>
                    <span>{studentName(student)}</span>
                    <Box component="small" sx={{ color: 'text.secondary' }}>
                      {student.lastActiveAt
                        ? `Last active ${dayMonth.format(new Date(student.lastActiveAt))}`
                        : 'No graded activity'}
                    </Box>
                  </Box>
                  <strong>{percent.format(student.averageMastery)}</strong>
                </Box>
              ))}
            </Box>
          ) : (
            <Box component="p" sx={{ m: 0, color: 'text.secondary' }}>
              Students appear here once a grade has been recorded.
            </Box>
          )}
        </Box>
      </Box>
      <Box
        component="section"
        aria-label="Students"
        sx={{ ...panel, overflowX: 'auto' }}
      >
        {students.length ? (
          <Box component="table" sx={table}>
            <caption>Enrolled students</caption>
            <thead>
              <tr>
                {COLUMNS.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={
                      sort.key === column.key
                        ? sort.ascending
                          ? 'ascending'
                          : 'descending'
                        : undefined
                    }
                  >
                    <Button onClick={() => sortBy(column.key)}>
                      {column.label}
                    </Button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.studentId}>
                  <th scope="row">{studentName(student)}</th>
                  <td>{percent.format(student.averageMastery)}</td>
                  <td>{student.attemptsGraded}</td>
                  <td>
                    {student.lastActiveAt
                      ? mediumDate.format(new Date(student.lastActiveAt))
                      : 'No graded activity'}
                  </td>
                </tr>
              ))}
            </tbody>
          </Box>
        ) : (
          <EmptyState
            title="No enrolled students"
            message="Enrolled students will appear here."
          />
        )}
      </Box>
    </Box>
  );
}
