import type { NotificationType, Role } from '../../api/models';

export const NOTIFICATION_TYPES: Record<
  NotificationType,
  { label: string; icon: string; color: string }
> = {
  LESSON_PUBLISHED: {
    label: 'Lesson published',
    icon: 'menu_book',
    color: 'primary.main',
  },
  PRACTICE_ASSIGNED: {
    label: 'Practice assigned',
    icon: 'edit',
    color: 'secondary.main',
  },
  ATTEMPT_GRADED: {
    label: 'Answer grade updated',
    icon: 'check',
    color: 'success.main',
  },
  SESSION_GRADED: {
    label: 'Practice graded',
    icon: 'check',
    color: 'success.main',
  },
  QUESTIONS_GENERATED: {
    label: 'Questions generated',
    icon: 'quiz',
    color: 'secondary.main',
  },
};

export const TYPES_BY_ROLE: Record<Role, NotificationType[]> = {
  ADMIN: [],
  TEACHER: ['QUESTIONS_GENERATED'],
  TUTOR: ['SESSION_GRADED'],
  STUDENT: [
    'LESSON_PUBLISHED',
    'PRACTICE_ASSIGNED',
    'ATTEMPT_GRADED',
    'SESSION_GRADED',
  ],
  PARENT: ['SESSION_GRADED'],
};
