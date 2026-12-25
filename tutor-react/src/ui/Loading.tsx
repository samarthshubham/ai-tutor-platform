import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { visuallyHidden } from './visually-hidden';
import { radius } from './theme';

interface LoadingProps {
  label?: string;
  variant?: 'spinner' | 'skeleton';
}

const surface = 'var(--mui-palette-action-hover)';

export function Loading({
  label = 'Loading…',
  variant = 'spinner',
}: LoadingProps) {
  return (
    <Box
      role="status"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 3,
        p: 6,
        color: 'text.secondary',
      }}
    >
      {variant === 'skeleton' ? (
        <>
          <Box aria-hidden="true" sx={{ display: 'grid', gap: 3, width: 1 }}>
            <SkeletonBlock />
            <SkeletonLine width="70%" />
            <SkeletonLine width="50%" />
            <SkeletonBlock spaced />
            <SkeletonLine width="70%" />
          </Box>
          <Box component="span" sx={visuallyHidden}>
            {label}
          </Box>
        </>
      ) : (
        <>
          <CircularProgress size={32} aria-hidden="true" />
          <span>{label}</span>
        </>
      )}
    </Box>
  );
}

function SkeletonBlock({ spaced = false }: { spaced?: boolean }) {
  return (
    <Box
      sx={{
        minHeight: 88,
        mt: spaced ? 4 : 0,
        borderRadius: `${radius.control}px`,
        bgcolor: surface,
      }}
    />
  );
}

function SkeletonLine({ width }: { width: string }) {
  return (
    <Box
      sx={{
        height: 14,
        width,
        borderRadius: `${radius.chip}px`,
        bgcolor: surface,
      }}
    />
  );
}
