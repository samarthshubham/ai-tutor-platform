import Chip from '@mui/material/Chip';
import type { ReactNode } from 'react';

export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'error';

const tonePalette = {
  info: 'primary',
  success: 'success',
  warning: 'warning',
  error: 'error',
} as const;

function toneBackground(tone: StatusTone): string {
  return tone === 'neutral'
    ? 'var(--mui-palette-action-selected)'
    : `rgba(var(--mui-palette-${tonePalette[tone]}-mainChannel) / 0.16)`;
}

interface StatusChipProps {
  children: ReactNode;
  tone?: StatusTone;
}

export function StatusChip({ children, tone = 'neutral' }: StatusChipProps) {
  return (
    <Chip
      label={children}
      data-tone={tone}
      sx={{
        bgcolor: toneBackground(tone),
        color: tone === 'neutral' ? 'text.secondary' : 'text.primary',
      }}
    />
  );
}
