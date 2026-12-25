import Box from '@mui/material/Box';
import type { ReactNode } from 'react';
import { radius } from '../../ui/theme';

interface RowsProps {
  label?: string;
  ordered?: boolean;
  children: ReactNode;
}

export function Rows({ label, ordered = false, children }: RowsProps) {
  return (
    <Box
      component={ordered ? 'ol' : 'ul'}
      aria-label={label}
      sx={{
        display: 'grid',
        m: 0,
        p: 0,
        listStyle: 'none',
        overflow: 'hidden',
        bgcolor: 'background.paper',
        border: 1,
        borderColor: 'divider',
        borderRadius: `${radius.card}px`,
        '& > li': {
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: 3,
          rowGap: 2,
          minHeight: 52,
          px: 4,
          py: 2,
          borderBottom: 1,
          borderColor: 'divider',
        },
        '& > li:last-of-type': { borderBottom: 0 },
      }}
    >
      {children}
    </Box>
  );
}

export function GroupTitle({ children }: { children: ReactNode }) {
  return (
    <Box
      component="h2"
      sx={{
        m: 0,
        mb: 2,
        color: 'text.secondary',
        fontSize: 14,
        fontWeight: 600,
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
      }}
    >
      {children}
    </Box>
  );
}
