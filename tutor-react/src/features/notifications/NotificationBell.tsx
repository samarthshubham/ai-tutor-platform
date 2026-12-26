import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Icon from '@mui/material/Icon';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Snackbar from '@mui/material/Snackbar';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link as RouterLink, useLocation } from 'react-router';
import { asApiError } from '../../api/errors';
import { notificationApi } from '../../api/notification-api';
import { queryKeys } from '../../api/query-keys';
import { EmptyState } from '../../ui/EmptyState';
import { Loading } from '../../ui/Loading';
import { radius } from '../../ui/theme';
import { visuallyHidden } from '../../ui/visually-hidden';
import { useOpenNotification } from './use-open-notification';

const UNREAD_REFRESH_MS = 60_000;
const BELL_QUERY = { size: 5 };
const shortDateTime = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export function NotificationBell() {
  const { pathname } = useLocation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const unread = useQuery({
    queryKey: queryKeys.unreadCount,
    queryFn: notificationApi.unreadCount,
    refetchInterval: UNREAD_REFRESH_MS,
  });
  const latest = useQuery({
    queryKey: queryKeys.notifications(BELL_QUERY),
    queryFn: () => notificationApi.list(BELL_QUERY),
    enabled: anchor !== null,
  });
  const open = useOpenNotification((error) =>
    setFailure(asApiError(error).message),
  );
  const { refetch } = unread;

  useEffect(() => {
    void refetch();
  }, [pathname, refetch]);

  const count = unread.data?.count ?? 0;
  const badge = count > 9 ? '9+' : String(count);
  const close = () => setAnchor(null);

  return (
    <>
      <IconButton
        aria-label={`Notifications, ${count} unread`}
        aria-haspopup="menu"
        aria-controls={anchor ? 'notifications-menu' : undefined}
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={{
          border: 1,
          borderColor: 'divider',
          borderRadius: `${radius.control}px`,
        }}
      >
        <Badge
          badgeContent={badge}
          color="primary"
          invisible={count === 0}
          aria-hidden="true"
        >
          <Icon aria-hidden="true">notifications</Icon>
        </Badge>
      </IconButton>
      <Menu
        id="notifications-menu"
        anchorEl={anchor}
        open={anchor !== null}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          list: { 'aria-label': 'Notifications' },
          paper: { sx: { width: 340, maxWidth: 'calc(100vw - 32px)' } },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            px: 4,
            pt: 2,
            pb: 3,
            fontWeight: 700,
          }}
        >
          <span>Notifications</span>
          {count > 0 && (
            <Box
              component="span"
              sx={{
                px: 2,
                borderRadius: 4,
                bgcolor: 'rgba(var(--mui-palette-primary-mainChannel) / 0.12)',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {badge} new
            </Box>
          )}
        </Box>
        {latest.isPending ? (
          <Box sx={{ px: 4, py: 2 }}>
            <Loading label="Loading notifications…" />
          </Box>
        ) : latest.isError ? (
          [
            <Box
              component="p"
              key="error"
              role="alert"
              sx={{ m: 0, px: 4, py: 2 }}
            >
              {asApiError(latest.error).message}
            </Box>,
            <MenuItem key="retry" onClick={() => void latest.refetch()}>
              Retry
            </MenuItem>,
          ]
        ) : latest.data.content.length === 0 ? (
          <Box sx={{ px: 4, py: 2 }}>
            <EmptyState
              title="No notifications"
              message="New messages will appear here."
            />
          </Box>
        ) : (
          latest.data.content.map((notification) => {
            const unreadItem = notification.readAt === null;
            return (
              <MenuItem
                key={notification.id}
                disabled={open.isPending}
                onClick={() => {
                  close();
                  open.mutate(notification);
                }}
                sx={{
                  display: 'grid',
                  gridTemplateColumns: '8px 1fr',
                  alignItems: 'baseline',
                  gap: 3,
                  py: 2,
                  borderTop: 1,
                  borderColor: 'divider',
                  whiteSpace: 'normal',
                }}
              >
                <Box
                  component="span"
                  aria-hidden="true"
                  sx={
                    unreadItem
                      ? {
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          bgcolor: 'primary.main',
                        }
                      : undefined
                  }
                />
                <span>
                  <Box
                    component="span"
                    sx={{ fontWeight: unreadItem ? 700 : 400 }}
                  >
                    {notification.title}
                  </Box>
                  {unreadItem && (
                    <Box component="span" sx={visuallyHidden}>
                      , unread
                    </Box>
                  )}
                  <Box
                    component="time"
                    dateTime={notification.createdAt}
                    sx={{
                      display: 'block',
                      color: 'text.secondary',
                      fontSize: 12,
                    }}
                  >
                    {shortDateTime.format(new Date(notification.createdAt))}
                  </Box>
                </span>
              </MenuItem>
            );
          })
        )}
        <MenuItem
          component={RouterLink}
          to="/notifications"
          onClick={close}
          sx={{
            justifyContent: 'center',
            borderTop: 1,
            borderColor: 'divider',
            color: 'primary.main',
            fontWeight: 600,
          }}
        >
          See all
        </MenuItem>
      </Menu>
      <Snackbar
        open={failure !== null}
        autoHideDuration={6000}
        onClose={() => setFailure(null)}
        message={failure}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        action={
          <Button color="inherit" onClick={() => setFailure(null)}>
            Dismiss
          </Button>
        }
      />
    </>
  );
}
