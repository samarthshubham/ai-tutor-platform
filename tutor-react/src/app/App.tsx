import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { radius } from '../ui/theme';

export function App() {
  return (
    <Box
      component="main"
      sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 6 }}
    >
      <Card sx={{ p: 8, maxWidth: 440, textAlign: 'center' }}>
        <Box
          aria-hidden="true"
          className="material-symbols-outlined"
          sx={{
            display: 'inline-grid',
            placeItems: 'center',
            width: 56,
            height: 56,
            borderRadius: `${radius.card}px`,
            bgcolor: 'primary.main',
            color: 'primary.contrastText',
            mb: 4,
          }}
        >
          school
        </Box>
        <Typography variant="h1" gutterBottom>
          AI Tutor
        </Typography>
        <Typography color="text.secondary">
          The React app is ready. Sign-in and pages arrive in the next stories.
        </Typography>
      </Card>
    </Box>
  );
}
