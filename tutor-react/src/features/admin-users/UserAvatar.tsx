import Box from '@mui/material/Box';
import type { Role } from '../../api/models';
import { ROLE_TONES, initialsOf } from './user-roles';

const TONE_COLOR = {
  error: 'error',
  info: 'primary',
  warning: 'secondary',
  success: 'success',
} as const;

export function UserAvatar({ name, role }: { name: string; role: Role }) {
  const tone = ROLE_TONES[role];
  return (
    <Box
      component="span"
      aria-hidden="true"
      data-tone={tone}
      sx={{
        display: 'inline-grid',
        flex: 'none',
        placeItems: 'center',
        width: 32,
        height: 32,
        borderRadius: '50%',
        fontSize: 11,
        fontWeight: 600,
        bgcolor:
          tone === 'neutral'
            ? 'action.selected'
            : `rgba(var(--mui-palette-${TONE_COLOR[tone]}-mainChannel) / 0.16)`,
        color: 'text.primary',
      }}
    >
      {initialsOf(name)}
    </Box>
  );
}
