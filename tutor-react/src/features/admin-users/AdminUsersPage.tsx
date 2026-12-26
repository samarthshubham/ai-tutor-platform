import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Icon from '@mui/material/Icon';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { asApiError } from '../../api/errors';
import {
  ROLES,
  roleLabel,
  type Role,
  type User,
  type UserQuery,
} from '../../api/models';
import { queryKeys } from '../../api/query-keys';
import { userApi } from '../../api/user-api';
import { usePagination } from '../../hooks/use-pagination';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { PageHeader } from '../../ui/PageHeader';
import { Pagination } from '../../ui/Pagination';
import { StatusChip } from '../../ui/StatusChip';
import { radius } from '../../ui/theme';
import { linkSummary, RELATIONSHIPS_PREFIX } from './link-sections';
import { LINKABLE_ROLES, ROLE_TONES } from './user-roles';
import { UserLinksDialog } from './UserLinksDialog';
import { UserAvatar } from './UserAvatar';

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

const canManageLinks = (user: User) => LINKABLE_ROLES.includes(user.role);

function roleParam(value: string | null): Role | '' {
  return ROLES.find((role) => role === value) ?? '';
}

export function AdminUsersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = usePagination();
  const role = roleParam(searchParams.get('role'));
  const q = searchParams.get('q') ?? '';
  const [search, setSearch] = useState(q);
  const [syncedQ, setSyncedQ] = useState(q);
  if (q !== syncedQ) {
    setSyncedQ(q);
    setSearch(q);
  }
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [linking, setLinking] = useState<User | null>(null);

  const setFilter = (name: 'role' | 'q', value: string) =>
    setSearchParams((params) => {
      if (value) {
        params.set(name, value);
      } else {
        params.delete(name);
      }
      params.delete('page');
      return params;
    });

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  const changeSearch = (value: string) => {
    setSearch(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      const trimmed = value.trim();
      if (trimmed !== q) {
        setSyncedQ(trimmed);
        setFilter('q', trimmed);
      }
    }, SEARCH_DEBOUNCE_MS);
  };

  const query: UserQuery = { q, page, size: PAGE_SIZE, ...(role && { role }) };
  const users = useQuery({
    queryKey: queryKeys.users(query),
    queryFn: () => userApi.list(query),
  });
  const linkable = (users.data?.content ?? []).filter(canManageLinks);
  const summaries = useQuery({
    queryKey: [
      ...RELATIONSHIPS_PREFIX,
      'summaries',
      linkable.map(({ id }) => id),
    ],
    queryFn: async () =>
      Object.fromEntries(
        await Promise.all(
          linkable.map(
            async (user) => [user.id, await linkSummary(user)] as const,
          ),
        ),
      ),
    enabled: linkable.length > 0,
  });

  const summaryOf = (user: User) =>
    canManageLinks(user)
      ? (summaries.data?.[user.id] ??
        (summaries.isError ? 'Unavailable' : 'Loading…'))
      : '—';

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Everyone who has signed in to the school."
      />
      <Box
        component="form"
        role="search"
        onSubmit={(event) => event.preventDefault()}
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 4,
          mb: 6,
        }}
      >
        <TextField
          id="user-search"
          type="search"
          label="Search name or username"
          value={search}
          onChange={(event) => changeSearch(event.target.value)}
          sx={{ minWidth: 280, flex: '1 1 280px', maxWidth: 420 }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Icon aria-hidden="true">search</Icon>
                </InputAdornment>
              ),
            },
          }}
        />
        <Box
          role="group"
          aria-label="Filter by role"
          sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}
        >
          {(['', ...ROLES] as const).map((option) => (
            <Button
              key={option || 'all'}
              variant={role === option ? 'contained' : 'outlined'}
              aria-pressed={role === option}
              onClick={() => role !== option && setFilter('role', option)}
            >
              {option ? roleLabel(option) : 'All roles'}
            </Button>
          ))}
        </Box>
      </Box>
      {users.isPending ? (
        <Loading variant="skeleton" label="Loading users…" />
      ) : users.isError ? (
        <ErrorBanner
          error={asApiError(users.error)}
          onRetry={() => void users.refetch()}
        />
      ) : users.data.content.length === 0 ? (
        <EmptyState
          title="No users found"
          message="Change the filters, or ask people to sign in once so they appear here."
        />
      ) : (
        <>
          {summaries.isError && (
            <ErrorBanner
              error={asApiError(summaries.error)}
              onRetry={() => void summaries.refetch()}
            />
          )}
          <Box
            sx={{
              bgcolor: 'background.paper',
              border: 1,
              borderColor: 'divider',
              borderRadius: `${radius.card}px`,
              overflow: 'hidden',
            }}
          >
            <Box
              role="region"
              aria-label="Users table"
              tabIndex={0}
              sx={{ overflowX: 'auto' }}
            >
              <Box
                component="table"
                aria-label="Users"
                sx={{
                  width: 1,
                  borderCollapse: 'collapse',
                  '& th, & td': {
                    px: 4,
                    py: 3,
                    textAlign: 'start',
                    borderBottom: 1,
                    borderColor: 'divider',
                    whiteSpace: 'nowrap',
                  },
                  '& th': {
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'text.secondary',
                  },
                  '& tbody tr:last-of-type td': { borderBottom: 0 },
                }}
              >
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Username</th>
                    <th scope="col">Role</th>
                    <th scope="col">Links</th>
                    <th scope="col" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {users.data.content.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <Box
                          sx={{ display: 'flex', alignItems: 'center', gap: 3 }}
                        >
                          <UserAvatar
                            name={user.displayName}
                            role={user.role}
                          />
                          <span>{user.displayName}</span>
                        </Box>
                      </td>
                      <td>
                        <code>{user.username}</code>
                      </td>
                      <td>
                        <StatusChip tone={ROLE_TONES[user.role]}>
                          {roleLabel(user.role)}
                        </StatusChip>
                      </td>
                      <Box component="td" sx={{ color: 'text.secondary' }}>
                        {summaryOf(user)}
                      </Box>
                      <Box component="td" sx={{ textAlign: 'end !important' }}>
                        {canManageLinks(user) && (
                          <Button
                            variant="outlined"
                            aria-label={`Manage links of ${user.displayName}`}
                            onClick={() => setLinking(user)}
                          >
                            Manage links
                          </Button>
                        )}
                      </Box>
                    </tr>
                  ))}
                </tbody>
              </Box>
            </Box>
          </Box>
          <Pagination page={users.data} onNavigate={setPage} />
        </>
      )}
      {linking && (
        <UserLinksDialog user={linking} onClose={() => setLinking(null)} />
      )}
    </>
  );
}
