import Box from '@mui/material/Box';

export function ProgressBar({
  label,
  value,
  max,
}: {
  label: string;
  value: number;
  max: number;
}) {
  return (
    <Box
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      sx={{
        flex: 1,
        minWidth: 64,
        height: 6,
        overflow: 'hidden',
        bgcolor: 'action.hover',
        borderRadius: 3,
      }}
    >
      <Box
        component="span"
        sx={{
          display: 'block',
          height: 1,
          width: `${max ? (value / max) * 100 : 0}%`,
          bgcolor: 'primary.main',
          borderRadius: 'inherit',
        }}
      />
    </Box>
  );
}
