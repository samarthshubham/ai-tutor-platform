import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { allPages } from '../../api/all-pages';
import { asApiError } from '../../api/errors';
import type { Role, User } from '../../api/models';
import { userApi } from '../../api/user-api';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import {
  CANDIDATE_PAGE_SIZE,
  RELATIONSHIPS_PREFIX,
  type LinkSection,
  linkSectionsFor,
} from './link-sections';
import { UserAvatar } from './UserAvatar';

interface UserLinksDialogProps {
  user: User;
  onClose: () => void;
}

export function UserLinksDialog({ user, onClose }: UserLinksDialogProps) {
  const queryClient = useQueryClient();
  const [sections] = useState(() => linkSectionsFor(user));
  const [choices, setChoices] = useState<Partial<Record<string, string>>>({});
  const roles = [
    ...new Set(sections.map(({ candidateRole }) => candidateRole)),
  ];
  const candidates = useQuery({
    queryKey: ['users', 'all', roles],
    queryFn: async () =>
      (
        await Promise.all(
          roles.map((role: Role) =>
            allPages((page) =>
              userApi.list({ role, page, size: CANDIDATE_PAGE_SIZE }),
            ),
          ),
        )
      ).flat(),
  });
  const rows = useQuery({
    queryKey: [...RELATIONSHIPS_PREFIX, user.id],
    queryFn: async () =>
      Object.fromEntries(
        await Promise.all(
          sections.map(
            async (section) => [section.key, await section.list()] as const,
          ),
        ),
      ),
  });
  const change = useMutation({
    mutationFn: (request: () => Promise<unknown>) => request(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: RELATIONSHIPS_PREFIX }),
  });
  const busy = change.isPending || rows.isFetching;
  const nameOf = (id: string) =>
    candidates.data?.find((candidate) => candidate.id === id)?.displayName ??
    id;
  const rowsOf = (section: LinkSection) => rows.data?.[section.key] ?? [];
  const error = candidates.error ?? rows.error ?? change.error;
  const retry = () => {
    change.reset();
    void candidates.refetch();
    void rows.refetch();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="user-links-title"
    >
      <DialogTitle id="user-links-title">
        Links of {user.displayName}
      </DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 5 }}>
        {error && <ErrorBanner error={asApiError(error)} onRetry={retry} />}
        {candidates.isPending || rows.isPending
          ? !error && <Loading label="Loading links…" />
          : sections.map((section) => {
              const linked = rowsOf(section);
              const linkedIds = new Set(
                linked.map(({ counterpartId }) => counterpartId),
              );
              const options = (candidates.data ?? []).filter(
                (candidate) =>
                  candidate.role === section.candidateRole &&
                  !linkedIds.has(candidate.id),
              );
              const choice = choices[section.key] ?? '';
              return (
                <Box
                  component="section"
                  key={section.key}
                  aria-label={section.title}
                  sx={{ display: 'grid', gap: 2 }}
                >
                  <Box
                    component="h3"
                    sx={{ m: 0, fontSize: 14, fontWeight: 600 }}
                  >
                    {section.title}
                  </Box>
                  {linked.length === 0 ? (
                    <Box component="p" sx={{ m: 0, color: 'text.secondary' }}>
                      None yet.
                    </Box>
                  ) : (
                    <Box
                      component="ul"
                      sx={{
                        m: 0,
                        p: 0,
                        listStyle: 'none',
                        display: 'grid',
                        gap: 1,
                      }}
                    >
                      {linked.map((row) => (
                        <Box
                          component="li"
                          key={row.linkId}
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 3,
                          }}
                        >
                          <Box
                            component="span"
                            sx={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <UserAvatar
                              name={nameOf(row.counterpartId)}
                              role={section.candidateRole}
                            />
                            <span>{nameOf(row.counterpartId)}</span>
                          </Box>
                          <Button
                            disabled={busy}
                            aria-label={`Remove ${nameOf(row.counterpartId)}`}
                            onClick={() =>
                              change.mutate(() => section.remove(row.linkId))
                            }
                          >
                            Remove
                          </Button>
                        </Box>
                      ))}
                    </Box>
                  )}
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                    <TextField
                      select
                      id={`link-${section.key}`}
                      label={section.addLabel}
                      size="small"
                      value={choice}
                      onChange={(event) =>
                        setChoices((current) => ({
                          ...current,
                          [section.key]: event.target.value,
                        }))
                      }
                      sx={{ flex: 1 }}
                    >
                      {options.map((option) => (
                        <MenuItem key={option.id} value={option.id}>
                          {option.displayName}
                        </MenuItem>
                      ))}
                    </TextField>
                    <Button
                      variant="outlined"
                      disabled={busy || choice === ''}
                      onClick={() =>
                        change.mutate(() => section.create(choice), {
                          onSuccess: () =>
                            setChoices((current) => ({
                              ...current,
                              [section.key]: '',
                            })),
                        })
                      }
                    >
                      Add
                    </Button>
                  </Box>
                </Box>
              );
            })}
      </DialogContent>
      <DialogActions sx={{ px: 6, pb: 4 }}>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
