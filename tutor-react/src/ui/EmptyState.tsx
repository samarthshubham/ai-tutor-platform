import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Icon from '@mui/material/Icon';
import Typography from '@mui/material/Typography';
import { radius } from './theme';

interface EmptyStateProps {
  title: string;
  message: string;
  icon?: string | null;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  message,
  icon = 'inbox',
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <Box
      component="section"
      aria-label={title}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 3,
        px: 6,
        py: 12,
        textAlign: 'center',
        color: 'text.secondary',
      }}
    >
      {icon && (
        <Icon
          aria-hidden="true"
          sx={{
            display: 'grid',
            placeItems: 'center',
            width: 72,
            height: 72,
            fontSize: 32,
            borderRadius: `${radius.dialog}px`,
            bgcolor: 'primary.main',
            color: 'primary.contrastText',
          }}
        >
          {icon}
        </Icon>
      )}
      <Typography variant="h2" component="h2" color="text.primary">
        {title}
      </Typography>
      <Typography sx={{ maxWidth: '34ch' }}>{message}</Typography>
      {actionLabel && (
        <Button variant="contained" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </Box>
  );
}
