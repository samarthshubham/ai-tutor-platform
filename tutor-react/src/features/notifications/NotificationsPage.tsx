import Box from '@mui/material/Box';
import { PageHeader } from '../../ui/PageHeader';
import { NotificationInbox } from './NotificationInbox';
import { NotificationPreferences } from './NotificationPreferences';

export function NotificationsPage() {
  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Grades, assignments and new lessons, newest first."
      />
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr)',
          '@media (width >= 960px)': {
            gridTemplateColumns: 'minmax(0, 2.2fr) minmax(280px, 1fr)',
          },
          alignItems: 'start',
          gap: 6,
        }}
      >
        <NotificationInbox />
        <NotificationPreferences />
      </Box>
    </>
  );
}
