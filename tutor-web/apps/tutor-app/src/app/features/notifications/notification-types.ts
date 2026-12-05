import { NotificationType } from '@tutor-web/api';

export const notificationTypes = {
  LESSON_PUBLISHED: { label: 'Lesson published', icon: 'book', tone: 'lesson' },
  PRACTICE_ASSIGNED: {
    label: 'Practice assigned',
    icon: 'edit',
    tone: 'practice',
  },
  ATTEMPT_GRADED: {
    label: 'Answer grade updated',
    icon: 'check',
    tone: 'grade',
  },
  SESSION_GRADED: { label: 'Practice graded', icon: 'check', tone: 'grade' },
  QUESTIONS_GENERATED: {
    label: 'Questions generated',
    icon: 'quiz',
    tone: 'practice',
  },
} satisfies Record<
  NotificationType,
  { label: string; icon: string; tone: string }
>;
