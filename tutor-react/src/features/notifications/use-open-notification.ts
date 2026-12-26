import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import type { Notification } from '../../api/models';
import { notificationApi } from '../../api/notification-api';

export const NOTIFICATIONS_PREFIX = ['notifications'] as const;

export function useOpenNotification(onError?: (error: unknown) => void) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (notification: Notification) => {
      if (notification.readAt === null) {
        await notificationApi.markRead(notification.id);
        void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_PREFIX });
      }
      return notification;
    },
    onSuccess: ({ link }) => {
      if (link) {
        void navigate(link);
      }
    },
    ...(onError && { onError }),
  });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: notificationApi.markAllRead,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_PREFIX }),
  });
}
