import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import type { ApiError } from '../api/errors';
import { BrandMark } from '../ui/BrandMark';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Loading } from '../ui/Loading';

interface SessionCheckProps {
  error: ApiError | null;
  onRetry: () => void;
}

export function SessionCheck({ error, onRetry }: SessionCheckProps) {
  return (
    <Box
      component="main"
      id="main-content"
      tabIndex={-1}
      sx={{ display: 'grid', placeItems: 'center', minHeight: '100vh', p: 4 }}
    >
      <Card
        component="section"
        aria-labelledby="session-title"
        sx={{ width: 'min(100%, 440px)', p: 6, textAlign: 'center' }}
      >
        <BrandMark size={56} />
        <Typography id="session-title" variant="h1" sx={{ mt: 4, mb: 3 }}>
          AI Tutor
        </Typography>
        {error ? (
          <ErrorBanner error={error} onRetry={onRetry} />
        ) : (
          <Loading label="Checking your session…" />
        )}
      </Card>
    </Box>
  );
}
