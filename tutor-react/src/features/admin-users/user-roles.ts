import type { Role } from '../../api/models';
import type { StatusTone } from '../../ui/StatusChip';

export const ROLE_TONES: Record<Role, StatusTone> = {
  ADMIN: 'error',
  TEACHER: 'info',
  TUTOR: 'warning',
  STUDENT: 'success',
  PARENT: 'neutral',
};

export const LINKABLE_ROLES: readonly Role[] = ['STUDENT', 'PARENT', 'TUTOR'];

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}
