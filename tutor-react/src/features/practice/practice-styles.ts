import { radius } from '../../ui/theme';

export const eyebrow = {
  m: 0,
  mb: 2,
  color: 'text.secondary',
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
} as const;

export const bubble = {
  px: 4,
  py: 3,
  bgcolor: 'action.hover',
  borderRadius: `${radius.control}px`,
} as const;
