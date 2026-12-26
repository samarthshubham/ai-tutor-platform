import { radius } from '../../ui/theme';

export const panel = {
  p: 5,
  bgcolor: 'background.paper',
  border: 1,
  borderColor: 'divider',
  borderRadius: `${radius.card}px`,
  '& h2': { m: 0, mb: 4, fontSize: 16, fontWeight: 600 },
} as const;

export const tiles = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
  gap: 4,
  m: 0,
} as const;

export const tile = {
  ...panel,
  display: 'grid',
  gap: 1,
  '& dt': { color: 'text.secondary' },
  '& dd': { m: 0, fontSize: 36 },
} as const;

export const avatar = {
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  width: 40,
  height: 40,
  borderRadius: '50%',
  bgcolor: 'rgba(var(--mui-palette-secondary-mainChannel) / 0.16)',
  fontSize: 14,
  fontWeight: 600,
} as const;
