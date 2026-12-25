import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  children?: ReactNode;
}

export function PageHeader({
  title,
  subtitle,
  leading,
  children,
}: PageHeaderProps) {
  return (
    <Box
      component="header"
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        columnGap: 4,
        rowGap: 3,
        mb: 6,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
        {leading}
        <div>
          <Typography variant="h1">{title}</Typography>
          {subtitle && (
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              {subtitle}
            </Typography>
          )}
        </div>
      </Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, ml: 'auto' }}>
        {children}
      </Box>
    </Box>
  );
}
