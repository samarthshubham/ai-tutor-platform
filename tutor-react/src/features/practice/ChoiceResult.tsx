import Box from '@mui/material/Box';
import type { PracticeItem } from '../../api/models';

export function ChoiceResult({ item }: { item: PracticeItem }) {
  const options = item.question.options;
  if (!options) {
    return null;
  }
  const selected = item.attempt.selectedOption;
  const correct = item.question.correctOption;
  const grade = item.attempt.grade;
  return (
    <Box data-testid="choice-result" sx={{ '& p': { m: 0, mb: 1 } }}>
      <p>
        Selected option:{' '}
        {selected === null ? 'No option selected' : options[selected]}
      </p>
      {correct !== undefined && <p>Correct option: {options[correct]}</p>}
      {grade?.source === 'AUTO' && (
        <p>
          <strong>{grade.score === 100 ? 'Correct' : 'Incorrect'}</strong>
        </p>
      )}
    </Box>
  );
}
