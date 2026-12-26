import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import Icon from '@mui/material/Icon';
import IconButton from '@mui/material/IconButton';
import { NotificationBell } from '../features/notifications/NotificationBell';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Toolbar from '@mui/material/Toolbar';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { roleLabel } from '../api/models';
import { useSession } from '../auth/session-context';
import { BrandMark } from '../ui/BrandMark';
import { SymbolIcon } from '../ui/SymbolIcon';
import { visuallyHidden } from '../ui/visually-hidden';
import { initials, ROLE_NAVIGATION, type NavigationItem } from './navigation';
import { usePageTitle } from './page-title';

const DRAWER_WIDTH = 248;

export function AppShell() {
  const { user, signOut } = useSession();
  const compact = useMediaQuery('(width < 768px)', { noSsr: true });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const navigation = ROLE_NAVIGATION[user.role];
  const { pathname } = useLocation();
  const routeTitle = usePageTitle();
  const pageLabel =
    navigation.find((item) => item.path === pathname)?.label ?? routeTitle;
  const role = roleLabel(user.role);
  const closeDrawer = () => setDrawerOpen(false);

  const identity = (
    <Box
      component="span"
      sx={{ display: 'grid', textAlign: 'start', minWidth: 0 }}
    >
      <strong>{user.displayName}</strong>
      <Box component="small" sx={{ color: 'text.secondary' }}>
        {role}
      </Box>
    </Box>
  );

  const drawer = (
    <Box
      sx={{
        width: DRAWER_WIDTH,
        display: 'flex',
        flexDirection: 'column',
        height: 1,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 3,
          p: 4,
          fontWeight: 700,
        }}
      >
        <BrandMark />
        <span>AI Tutor</span>
        {compact && (
          <IconButton
            aria-label="Close navigation"
            onClick={closeDrawer}
            sx={{ ml: 'auto' }}
          >
            <Icon aria-hidden="true">close</Icon>
          </IconButton>
        )}
      </Box>
      <List component="nav" aria-label="Main navigation" sx={{ px: 2 }}>
        {navigation.map((item) => (
          <NavigationLink
            key={item.path}
            item={item}
            onNavigate={closeDrawer}
          />
        ))}
      </List>
      {compact && (
        <Box
          sx={{
            mt: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 3,
            p: 4,
          }}
        >
          <Avatar name={user.displayName} />
          {identity}
          <IconButton
            aria-label="Sign out"
            onClick={signOut}
            sx={{ ml: 'auto' }}
          >
            <Icon aria-hidden="true">logout</Icon>
          </IconButton>
        </Box>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <Box
        component="a"
        href="#main-content"
        sx={{
          ...visuallyHidden,
          '&:focus': {
            position: 'fixed',
            top: 8,
            left: 8,
            zIndex: 'tooltip',
            width: 'auto',
            height: 'auto',
            clip: 'auto',
            p: 2,
            bgcolor: 'background.paper',
          },
        }}
      >
        Skip to main content
      </Box>
      <Drawer
        id="side-navigation"
        variant={compact ? 'temporary' : 'permanent'}
        open={compact ? drawerOpen : true}
        onClose={closeDrawer}
        sx={{ width: compact ? 0 : DRAWER_WIDTH, flexShrink: 0 }}
      >
        {drawer}
      </Drawer>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <AppBar
          position="sticky"
          color="inherit"
          elevation={0}
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          <Toolbar sx={{ gap: 2 }}>
            {compact && (
              <IconButton
                aria-label="Toggle navigation"
                aria-controls="side-navigation"
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen((open) => !open)}
              >
                <Icon aria-hidden="true">menu</Icon>
              </IconButton>
            )}
            <Box
              component="nav"
              aria-label="Breadcrumb"
              sx={{
                display: 'flex',
                gap: 2,
                flex: 1,
                minWidth: 0,
                color: 'text.secondary',
                '& a': { color: 'inherit', textDecoration: 'none' },
                '& a:hover': { textDecoration: 'underline' },
                '& strong': { color: 'text.primary' },
              }}
            >
              {pageLabel !== 'Home' && (
                <>
                  <Link to="/home">Home</Link>
                  <span aria-hidden="true">/</span>
                </>
              )}
              <strong aria-current="page">{pageLabel}</strong>
            </Box>
            <NotificationBell />
            <Button
              variant="outlined"
              color="inherit"
              data-testid="user-menu"
              aria-label={`${user.displayName}, ${role}`}
              aria-haspopup="menu"
              aria-controls={menuAnchor ? 'account-menu' : undefined}
              aria-expanded={menuAnchor ? true : undefined}
              onClick={(event) => setMenuAnchor(event.currentTarget)}
              sx={{ gap: 2 }}
            >
              <Avatar name={user.displayName} />
              {!compact && identity}
            </Button>
            <Menu
              id="account-menu"
              anchorEl={menuAnchor}
              open={menuAnchor !== null}
              onClose={() => setMenuAnchor(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              slotProps={{ list: { 'aria-label': 'Account' } }}
            >
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 3,
                  px: 4,
                  py: 2,
                }}
              >
                <Avatar name={user.displayName} />
                <Box component="span" sx={{ display: 'grid' }}>
                  <strong>{user.displayName}</strong>
                  <Box
                    component="small"
                    data-testid="user-role"
                    sx={{ color: 'text.secondary' }}
                  >
                    {role}
                  </Box>
                </Box>
              </Box>
              <MenuItem
                component={Link}
                to="/notifications"
                onClick={() => setMenuAnchor(null)}
              >
                <ListItemIcon>
                  <Icon aria-hidden="true">notifications_none</Icon>
                </ListItemIcon>
                Notification settings
              </MenuItem>
              <MenuItem onClick={signOut}>
                <ListItemIcon>
                  <Icon aria-hidden="true">logout</Icon>
                </ListItemIcon>
                Sign out
              </MenuItem>
            </Menu>
          </Toolbar>
        </AppBar>
        <Box
          component="main"
          id="main-content"
          tabIndex={-1}
          sx={{ p: { xs: 4, md: 8 }, outline: 'none' }}
        >
          <title>{`${routeTitle} · AI Tutor`}</title>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}

function NavigationLink({
  item,
  onNavigate,
}: {
  item: NavigationItem;
  onNavigate: () => void;
}) {
  return (
    <ListItemButton
      component={NavLink}
      to={item.path}
      end
      onClick={onNavigate}
      sx={{
        borderRadius: 3,
        '&.active': {
          bgcolor: 'rgba(var(--mui-palette-primary-mainChannel) / 0.12)',
          color: 'primary.main',
        },
      }}
    >
      <ListItemIcon sx={{ minWidth: 40, color: 'inherit' }}>
        <SymbolIcon name={item.icon} />
      </ListItemIcon>
      <ListItemText primary={item.label} />
    </ListItemButton>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <Box
      component="span"
      aria-hidden="true"
      sx={{
        display: 'inline-grid',
        placeItems: 'center',
        width: 34,
        height: 34,
        flexShrink: 0,
        borderRadius: '50%',
        bgcolor: 'secondary.main',
        color: 'secondary.contrastText',
        fontSize: 12,
        fontWeight: 600,
      }}
    >
      {initials(name)}
    </Box>
  );
}
