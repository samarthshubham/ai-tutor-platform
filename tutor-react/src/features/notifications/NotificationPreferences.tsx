import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { asApiError } from '../../api/errors';
import type {
  NotificationPreferences as Preferences,
  NotificationType,
} from '../../api/models';
import { notificationApi } from '../../api/notification-api';
import { queryKeys } from '../../api/query-keys';
import { useSession } from '../../auth/session-context';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { NOTIFICATION_TYPES, TYPES_BY_ROLE } from './notification-types';

export function NotificationPreferences() {
  const preferences = useQuery({
    queryKey: queryKeys.notificationPreferences,
    queryFn: notificationApi.preferences,
  });

  return (
    <Box
      component="section"
      aria-labelledby="preferences-heading"
      sx={{ display: 'grid', gap: 4, alignContent: 'start' }}
    >
      <Box
        component="h2"
        id="preferences-heading"
        sx={{ m: 0, fontSize: 18, fontWeight: 600 }}
      >
        Preferences
      </Box>
      {preferences.isPending ? (
        <Loading variant="skeleton" label="Loading preferences…" />
      ) : preferences.isError ? (
        <ErrorBanner
          error={asApiError(preferences.error)}
          onRetry={() => void preferences.refetch()}
        />
      ) : (
        <PreferencesForm saved={preferences.data} />
      )}
    </Box>
  );
}

function PreferencesForm({ saved }: { saved: Preferences }) {
  const { user } = useSession();
  const queryClient = useQueryClient();
  const types = TYPES_BY_ROLE[user.role];
  const [emailEnabled, setEmailEnabled] = useState(saved.emailEnabled);
  const [muted, setMuted] = useState(() => new Set(saved.mutedTypes));
  const [justSaved, setJustSaved] = useState(false);
  const save = useMutation({
    mutationFn: notificationApi.savePreferences,
    onSuccess: (value) => {
      queryClient.setQueryData(queryKeys.notificationPreferences, value);
      setJustSaved(true);
    },
  });

  const toggle = (type: NotificationType, checked: boolean) => {
    setMuted((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(type);
      } else {
        next.delete(type);
      }
      return next;
    });
    setJustSaved(false);
  };

  return (
    <Box
      component="form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setJustSaved(false);
        save.mutate({ emailEnabled, mutedTypes: [...muted] });
      }}
      sx={{
        display: 'grid',
        gap: 4,
        p: 5,
        bgcolor: 'background.paper',
        border: 1,
        borderColor: 'divider',
        borderRadius: 4,
      }}
    >
      {save.isError && (
        <ErrorBanner
          error={asApiError(save.error)}
          onRetry={() => save.mutate({ emailEnabled, mutedTypes: [...muted] })}
        />
      )}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 4,
        }}
      >
        <div>
          <strong id="email-notifications-label">Email notifications</strong>
          <Box
            component="p"
            id="email-notifications-help"
            sx={{ m: 0, color: 'text.secondary', fontSize: 14 }}
          >
            Also send these to your email
          </Box>
        </div>
        <Switch
          checked={emailEnabled}
          disabled={save.isPending}
          onChange={(event) => {
            setEmailEnabled(event.target.checked);
            setJustSaved(false);
          }}
          slotProps={{
            input: {
              role: 'switch',
              'aria-labelledby': 'email-notifications-label',
              'aria-describedby': 'email-notifications-help',
            },
          }}
        />
      </Box>
      {types.length > 0 && (
        <Box
          component="fieldset"
          sx={{ display: 'grid', m: 0, p: 0, border: 0 }}
        >
          <Box
            component="legend"
            sx={{
              p: 0,
              mb: 2,
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              color: 'text.secondary',
            }}
          >
            Mute notification types
          </Box>
          {types.map((type) => (
            <FormControlLabel
              key={type}
              label={NOTIFICATION_TYPES[type].label}
              disabled={save.isPending}
              control={
                <Checkbox
                  checked={muted.has(type)}
                  onChange={(event) => toggle(type, event.target.checked)}
                />
              }
            />
          ))}
        </Box>
      )}
      <Box
        sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 3 }}
      >
        <Button type="submit" variant="contained" disabled={save.isPending}>
          Save preferences
        </Button>
        {justSaved && <span role="status">Preferences saved.</span>}
      </Box>
    </Box>
  );
}
