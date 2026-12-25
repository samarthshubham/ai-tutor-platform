import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { AuthProvider as OidcProvider, useAuth } from 'react-oidc-context';
import { isApiError, toApiError, type ApiError } from '../api/errors';
import { queryKeys } from '../api/query-keys';
import { userApi } from '../api/user-api';
import { SessionCheck } from './SessionCheck';
import { SessionContext } from './session-context';
import {
  allowSignInAgain,
  currentPath,
  removeSignInParams,
  signIn,
  userManager,
} from './sign-in';

export function AuthProvider({ children }: { children: ReactNode }) {
  return (
    <OidcProvider
      userManager={userManager}
      onSigninCallback={removeSignInParams}
    >
      <SessionGate>{children}</SessionGate>
    </OidcProvider>
  );
}

function SessionGate({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const me = useQuery({
    queryKey: queryKeys.me,
    queryFn: userApi.me,
    enabled: auth.isAuthenticated,
  });
  const needsSignIn =
    !auth.isLoading &&
    !auth.isAuthenticated &&
    !auth.activeNavigator &&
    !auth.error;

  useEffect(() => {
    if (needsSignIn) {
      signIn(currentPath());
    }
  }, [needsSignIn]);

  useEffect(() => {
    const reloadRestoredPage = (event: PageTransitionEvent) => {
      if (event.persisted) {
        window.location.reload();
      }
    };
    window.addEventListener('pageshow', reloadRestoredPage);
    return () => window.removeEventListener('pageshow', reloadRestoredPage);
  }, []);

  if (auth.isAuthenticated && me.data) {
    const signOut = () => {
      queryClient.clear();
      void auth.signoutRedirect();
    };
    return (
      <SessionContext value={{ user: me.data, signOut }}>
        {children}
      </SessionContext>
    );
  }

  if (auth.error) {
    return (
      <SessionCheck
        error={toApiError(500, null)}
        onRetry={() => {
          allowSignInAgain();
          signIn(currentPath());
        }}
      />
    );
  }
  return (
    <SessionCheck
      error={sessionError(me.error)}
      onRetry={() => void me.refetch()}
    />
  );
}

function sessionError(error: unknown): ApiError | null {
  if (error === null) {
    return null;
  }
  return isApiError(error) ? error : toApiError(500, null);
}
