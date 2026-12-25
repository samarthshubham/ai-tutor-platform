import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Icon from '@mui/material/Icon';
import type { ApiError } from '../api/errors';

interface ErrorBannerProps {
  error: ApiError;
  onRetry: () => void;
  title?: string;
}

export function ErrorBanner({ error, onRetry, title }: ErrorBannerProps) {
  return (
    <Alert
      severity="error"
      icon={<Icon aria-hidden="true">error_outline</Icon>}
      sx={{ alignItems: 'flex-start' }}
    >
      {title && <strong>{title}</strong>}
      <p style={{ margin: 0 }}>{error.message}</p>
      <Button
        variant="outlined"
        color="inherit"
        onClick={onRetry}
        sx={{ mt: 2 }}
      >
        Retry
      </Button>
    </Alert>
  );
}
