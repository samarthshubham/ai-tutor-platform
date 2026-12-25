import type { Role } from '../api/models';

export interface NavigationItem {
  label: string;
  path: string;
  icon: string;
}

export const ROLE_NAVIGATION: Record<Role, NavigationItem[]> = {
  ADMIN: [
    { label: 'Users', path: '/admin/users', icon: 'group' },
    { label: 'Lesson review', path: '/admin/review', icon: 'fact_check' },
    { label: 'Courses', path: '/courses', icon: 'book' },
    { label: 'AI usage', path: '/admin/ai-usage', icon: 'monitoring' },
  ],
  TEACHER: [
    { label: 'Courses', path: '/courses', icon: 'book' },
    { label: 'Question bank', path: '/questions', icon: 'quiz' },
    { label: 'Class progress', path: '/class-progress', icon: 'monitoring' },
  ],
  TUTOR: [
    { label: 'My students', path: '/students', icon: 'group' },
    { label: 'Question bank', path: '/questions', icon: 'quiz' },
  ],
  STUDENT: [
    { label: 'My courses', path: '/courses', icon: 'book' },
    { label: 'Practice', path: '/practice', icon: 'edit' },
    { label: 'Progress', path: '/progress', icon: 'bar_chart' },
    { label: 'Tutor chat', path: '/chat', icon: 'chat_bubble' },
  ],
  PARENT: [
    { label: 'My children', path: '/students', icon: 'family_restroom' },
  ],
};

export function landingPath(role: Role): string {
  return ROLE_NAVIGATION[role][0]?.path ?? '/home';
}

export function initials(displayName: string): string {
  return displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? '')
    .join('')
    .toLocaleUpperCase();
}
