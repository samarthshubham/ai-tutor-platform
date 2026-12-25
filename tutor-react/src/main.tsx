import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { configureHttp } from './api/http';
import { createQueryClient } from './api/query-client';
import { AppErrorBoundary } from './app/AppErrorBoundary';
import { routes } from './app/routes';
import { AuthProvider } from './auth/AuthProvider';
import { accessToken, currentPath, signIn } from './auth/sign-in';
import { ConfirmProvider } from './ui/ConfirmProvider';
import { tutorTheme } from './ui/theme';

const root = document.getElementById('root');
if (!root) {
  throw new Error('Missing #root element');
}

configureHttp({
  accessToken,
  onUnauthorized: () => signIn(currentPath()),
});
const router = createBrowserRouter(routes);

createRoot(root).render(
  <StrictMode>
    <ThemeProvider theme={tutorTheme}>
      <CssBaseline enableColorScheme />
      <AppErrorBoundary>
        <QueryClientProvider client={createQueryClient()}>
          <AuthProvider>
            <ConfirmProvider>
              <RouterProvider router={router} />
            </ConfirmProvider>
          </AuthProvider>
        </QueryClientProvider>
      </AppErrorBoundary>
    </ThemeProvider>
  </StrictMode>,
);
