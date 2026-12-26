import Box from '@mui/material/Box';
import type { ReactNode } from 'react';
import type { PracticeGrade } from '../../api/models';
import { Markdown } from '../../ui/Markdown';
import { radius } from '../../ui/theme';
import { bubble, eyebrow } from './practice-styles';

function graderLabel(grade: PracticeGrade): string {
  switch (grade.source) {
    case 'AUTO':
      return 'Automatically graded';
    case 'AI':
      return 'AI graded';
    case 'HUMAN':
      return grade.graderName
        ? `Graded by ${grade.graderName}`
        : 'Graded by staff';
  }
}

export function GradeDetails({
  grade,
  answer,
}: {
  grade: PracticeGrade;
  answer?: ReactNode;
}) {
  return (
    <Box
      component="section"
      aria-label="Grade"
      sx={{
        display: 'grid',
        gap: 4,
        p: 5,
        bgcolor: 'background.paper',
        border: 1,
        borderColor: 'divider',
        borderRadius: `${radius.card}px`,
      }}
    >
      <Box
        sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 3 }}
      >
        <Box
          component="strong"
          sx={{
            px: 3,
            py: 1,
            borderRadius: `${radius.chip}px`,
            bgcolor: 'rgba(var(--mui-palette-success-mainChannel) / 0.16)',
            fontSize: 18,
          }}
        >
          {grade.score}%
        </Box>
        <span>{graderLabel(grade)}</span>
      </Box>
      {(answer || grade.feedback) && (
        <Box
          sx={{
            display: 'grid',
            gap: 4,
            gridTemplateColumns: {
              md: answer && grade.feedback ? '1fr 1fr' : '1fr',
            },
          }}
        >
          {answer}
          {grade.feedback && (
            <div>
              <Box component="h3" sx={eyebrow}>
                Feedback
              </Box>
              <Box sx={bubble}>
                <Markdown source={grade.feedback} />
              </Box>
            </div>
          )}
        </Box>
      )}
      {grade.perCriterion && grade.perCriterion.length > 0 && (
        <Box sx={{ overflowX: 'auto' }}>
          <Box
            component="table"
            sx={{
              width: 1,
              borderCollapse: 'collapse',
              '& caption': { textAlign: 'start', fontWeight: 600, mb: 2 },
              '& th, & td': {
                px: 3,
                py: 2,
                textAlign: 'start',
                verticalAlign: 'top',
              },
              '& thead th': { color: 'text.secondary' },
              '& tbody tr': { borderTop: 1, borderColor: 'divider' },
              '& .points': { whiteSpace: 'nowrap' },
            }}
          >
            <caption>Rubric scores</caption>
            <thead>
              <tr>
                <th scope="col">Criterion</th>
                <th scope="col">Points</th>
                <th scope="col">Feedback</th>
              </tr>
            </thead>
            <tbody>
              {grade.perCriterion.map((score, index) => (
                <tr key={index}>
                  <th scope="row">{score.criterion}</th>
                  <td className="points">
                    {score.points} / {score.maxPoints}
                  </td>
                  <td>{score.comment}</td>
                </tr>
              ))}
            </tbody>
          </Box>
        </Box>
      )}
      {grade.misconceptions && grade.misconceptions.length > 0 && (
        <div>
          <Box component="h3" sx={eyebrow}>
            Misconceptions
          </Box>
          <Box component="ul" sx={{ m: 0 }}>
            {grade.misconceptions.map((text, index) => (
              <li key={index}>{text}</li>
            ))}
          </Box>
        </div>
      )}
    </Box>
  );
}
