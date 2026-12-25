import Box from '@mui/material/Box';
import { radius } from './theme';

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <Box
      component="span"
      className="material-symbols-outlined"
      aria-hidden="true"
      sx={{
        display: 'inline-grid',
        placeItems: 'center',
        width: size,
        height: size,
        fontSize: size * 0.6,
        borderRadius: `${radius.card}px`,
        bgcolor: 'primary.main',
        color: 'primary.contrastText',
      }}
    >
      school
    </Box>
  );
}
