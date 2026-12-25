export type NotificationType =
  | 'LESSON_PUBLISHED'
  | 'PRACTICE_ASSIGNED'
  | 'ATTEMPT_GRADED'
  | 'SESSION_GRADED'
  | 'QUESTIONS_GENERATED';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationQuery {
  unread?: boolean;
  page?: number;
  size?: number;
}

export interface NotificationPreferences {
  emailEnabled: boolean;
  mutedTypes: NotificationType[];
}
