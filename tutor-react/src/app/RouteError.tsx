import Box from '@mui/material/Box';
import { toApiError } from '../api/errors';
import { ErrorBanner } from '../ui/ErrorBanner';

export function RouteError() {
  return (
    <Box sx={{ p: 6 }}>
      <ErrorBanner
        title="This page could not be shown"
        error={toApiError(500, null)}
        onRetry={() => window.location.reload()}
      />
    </Box>
  );
}
