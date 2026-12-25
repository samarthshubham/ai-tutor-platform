import Box from '@mui/material/Box';
import { radius } from '../../ui/theme';

export function ReviewerComment({ comment }: { comment: string }) {
  return (
    <Box
      component="section"
      aria-label="Reviewer comment"
      sx={{
        mb: 6,
        px: 5,
        py: 4,
        bgcolor: 'rgba(var(--mui-palette-secondary-mainChannel) / 0.14)',
        borderRadius: `${radius.card}px`,
      }}
    >
      <Box component="h2" sx={{ m: 0, mb: 1, fontSize: 14, fontWeight: 600 }}>
        Reviewer comment
      </Box>
      <Box component="p" sx={{ m: 0, whiteSpace: 'pre-wrap' }}>
        {comment}
      </Box>
    </Box>
  );
}
