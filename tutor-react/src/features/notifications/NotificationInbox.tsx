import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Icon from '@mui/material/Icon';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { asApiError } from '../../api/errors';
import { notificationApi } from '../../api/notification-api';
import { queryKeys } from '../../api/query-keys';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { MutationError } from '../../ui/MutationError';
import { Pagination } from '../../ui/Pagination';
import { StatusChip } from '../../ui/StatusChip';
import { radius } from '../../ui/theme';
import { visuallyHidden } from '../../ui/visually-hidden';
import { NOTIFICATION_TYPES } from './notification-types';
import { useMarkAllRead, useOpenNotification } from './use-open-notification';

const PAGE_SIZE = 20;
const mediumDateTime = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'medium',
});

export function NotificationInbox() {
  const [page, setPage] = useState(0);
  const query = { page, size: PAGE_SIZE };
  const notifications = useQuery({
    queryKey: queryKeys.notifications(query),
    queryFn: () => notificationApi.list(query),
  });
  const unread = useQuery({
    queryKey: queryKeys.unreadCount,
    queryFn: notificationApi.unreadCount,
  });
  const open = useOpenNotification();
  const markAll = useMarkAllRead();
  const busy = open.isPending || markAll.isPending;
  const items = notifications.data?.content ?? [];
  const count = unread.data?.count ?? 0;

  return (
    <Box
      component="section"
      aria-labelledby="inbox-heading"
      sx={{ display: 'grid', gap: 4, minWidth: 0 }}
    >
      <Box
        component="header"
        sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 3 }}
      >
        <Box
          component="h2"
          id="inbox-heading"
          sx={{ m: 0, mr: 'auto', fontSize: 18, fontWeight: 600 }}
        >
          Inbox
        </Box>
        {items.length > 0 && (
          <>
            {count > 0 && <StatusChip tone="info">{count} unread</StatusChip>}
            <Button disabled={busy} onClick={() => markAll.mutate()}>
              Mark all read
            </Button>
          </>
        )}
      </Box>
      <MutationError mutation={markAll} />
      <MutationError mutation={open} />
      {notifications.isPending ? (
        <Loading variant="skeleton" label="Loading notifications…" />
      ) : notifications.isError ? (
        <ErrorBanner
          error={asApiError(notifications.error)}
          onRetry={() => void notifications.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No notifications"
          message="New messages will appear here."
        />
      ) : (
        <>
          <Box
            component="ul"
            aria-label="Inbox"
            sx={{
              m: 0,
              p: 0,
              listStyle: 'none',
              overflow: 'hidden',
              bgcolor: 'background.paper',
              border: 1,
              borderColor: 'divider',
              borderRadius: `${radius.card}px`,
            }}
          >
            {items.map((notification) => {
              const type = NOTIFICATION_TYPES[notification.type];
              const unreadItem = notification.readAt === null;
              return (
                <Box
                  component="li"
                  key={notification.id}
                  sx={{ '& + &': { borderTop: 1, borderColor: 'divider' } }}
                >
                  <Box
                    component="button"
                    type="button"
                    disabled={busy}
                    aria-labelledby={`notification-title-${notification.id}`}
                    aria-describedby={`notification-detail-${notification.id}`}
                    onClick={() => open.mutate(notification)}
                    sx={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 4,
                      width: 1,
                      px: 5,
                      py: 4,
                      border: 0,
                      font: 'inherit',
                      color: 'inherit',
                      textAlign: 'start',
                      cursor: 'pointer',
                      bgcolor: unreadItem
                        ? 'rgba(var(--mui-palette-primary-mainChannel) / 0.05)'
                        : 'transparent',
                      '&:hover': { bgcolor: 'action.hover' },
                      '&:focus-visible': {
                        outline: 2,
                        outlineColor: 'primary.main',
                        outlineOffset: -2,
                      },
                    }}
                  >
                    <Icon aria-hidden="true" sx={{ color: type.color }}>
                      {type.icon}
                    </Icon>
                    <Box
                      component="span"
                      sx={{
                        display: 'grid',
                        gap: 1,
                        flex: 1,
                        minWidth: 0,
                        overflowWrap: 'anywhere',
                      }}
                    >
                      <Box
                        component="span"
                        id={`notification-title-${notification.id}`}
                        sx={{ fontWeight: unreadItem ? 700 : 500 }}
                      >
                        {notification.title}
                        {unreadItem && (
                          <Box component="span" sx={visuallyHidden}>
                            , unread
                          </Box>
                        )}
                      </Box>
                      <Box
                        component="span"
                        id={`notification-detail-${notification.id}`}
                        sx={{
                          display: 'grid',
                          gap: 1,
                          color: 'text.secondary',
                        }}
                      >
                        <span>{notification.body}</span>
                        <Box component="span" sx={{ fontSize: 12 }}>
                          {type.label} ·{' '}
                          <time dateTime={notification.createdAt}>
                            {mediumDateTime.format(
                              new Date(notification.createdAt),
                            )}
                          </time>
                        </Box>
                      </Box>
                    </Box>
                    {unreadItem && (
                      <Box
                        component="span"
                        aria-hidden="true"
                        sx={{
                          flex: 'none',
                          mt: 2,
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          bgcolor: 'primary.main',
                        }}
                      />
                    )}
                  </Box>
                </Box>
              );
            })}
          </Box>
          <Pagination page={notifications.data} onNavigate={setPage} />
        </>
      )}
    </Box>
  );
}
