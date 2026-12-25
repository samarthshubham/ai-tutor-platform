import Box from '@mui/material/Box';
import type { TopicMastery } from '../../api/models';
import { StatusChip } from '../../ui/StatusChip';
import { BAND_LABEL, BAND_TONE, percent } from './mastery-bands';

const BAND_FILL: Record<TopicMastery['band'], string> = {
  BEGINNING: 'error.main',
  DEVELOPING: 'primary.main',
  SECURE: 'success.main',
};

export function MasteryBars({ topics }: { topics: TopicMastery[] }) {
  return (
    <Box
      component="ul"
      aria-label="Mastery by topic"
      sx={{ display: 'grid', gap: 4, m: 0, p: 0, listStyle: 'none' }}
    >
      {topics.map((topic) => (
        <Box
          component="li"
          key={topic.topicId}
          data-band={topic.band}
          sx={{
            display: 'grid',
            gridTemplateColumns: '1fr auto',
            gap: '4px 8px',
            alignItems: 'center',
          }}
        >
          <span>{topic.topicName}</span>
          <span>
            <StatusChip tone={BAND_TONE[topic.band]}>
              {BAND_LABEL[topic.band]} · {percent.format(topic.mastery)}
            </StatusChip>
          </span>
          <Box
            role="meter"
            aria-label={`${topic.topicName} mastery`}
            aria-valuemin={0}
            aria-valuemax={1}
            aria-valuenow={topic.mastery}
            sx={{
              gridColumn: '1 / -1',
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
                width: `${topic.mastery * 100}%`,
                bgcolor: BAND_FILL[topic.band],
                borderRadius: 'inherit',
              }}
            />
          </Box>
        </Box>
      ))}
    </Box>
  );
}
