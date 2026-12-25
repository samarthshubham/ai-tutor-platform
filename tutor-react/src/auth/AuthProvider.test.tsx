import { QueryClientProvider } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { renderWithTheme } from '../test/render';
import { server } from '../test/server';
import { demoUser, testQueryClient } from '../test/session';
import { AuthProvider } from './AuthProvider';
import { useSession } from './session-context';
import * as signInModule from './sign-in';

interface FakeAuth {
  isLoading: boolean;
  isAuthenticated: boolean;
  activeNavigator: string | undefined;
  error: Error | undefined;
  signoutRedirect: () => Promise<void>;
}

const auth: FakeAuth = {
  isLoading: false,
  isAuthenticated: true,
  activeNavigator: undefined,
  error: undefined,
  signoutRedirect: vi.fn(() => Promise.resolve()),
};

vi.mock('react-oidc-context', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => children,
  useAuth: () => auth,
}));

function Profile() {
  const { user, signOut } = useSession();
  return (
    <>
      <p>Signed in as {user.displayName}</p>
      <button type="button" onClick={signOut}>
        Sign out
      </button>
    </>
  );
}

function renderProvider(queryClient = testQueryClient()) {
  renderWithTheme(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Profile />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

describe('AuthProvider', () => {
  let signIn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    Object.assign(auth, {
      isLoading: false,
      isAuthenticated: true,
      activeNavigator: undefined,
      error: undefined,
    });
    signIn = vi
      .spyOn(signInModule, 'signIn')
      .mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it('shows the session check while Keycloak answers', () => {
    auth.isLoading = true;
    auth.isAuthenticated = false;
    renderProvider();

    expect(screen.getByRole('status')).toHaveTextContent(
      'Checking your session…',
    );
    expect(signIn).not.toHaveBeenCalled();
  });

  it('starts sign-in with the current page when signed out', () => {
    auth.isAuthenticated = false;
    window.history.replaceState({}, '', '/admin/users?page=2');
    renderProvider();

    expect(signIn).toHaveBeenCalledWith('/admin/users?page=2');
  });

  it('loads the current user and provides the session', async () => {
    server.use(http.get('*/api/me', () => HttpResponse.json(demoUser())));
    renderProvider();

    expect(
      await screen.findByText('Signed in as Tara Teacher'),
    ).toBeInTheDocument();
  });

  it('shows the error with a retry that loads the user again', async () => {
    let calls = 0;
    server.use(
      http.get('*/api/me', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'INTERNAL_ERROR', message: 'Try again later.' },
              { status: 500 },
            )
          : HttpResponse.json(demoUser());
      }),
    );
    renderProvider();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Try again later.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByText('Signed in as Tara Teacher'),
    ).toBeInTheDocument();
  });

  it('offers to sign in again after a Keycloak error', async () => {
    auth.isAuthenticated = false;
    auth.error = new Error('login_required');
    renderProvider();

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(signIn).toHaveBeenCalledOnce();
  });

  it('clears cached data and signs out', async () => {
    server.use(http.get('*/api/me', () => HttpResponse.json(demoUser())));
    const queryClient = renderProvider();
    queryClient.setQueryData(['courses', 'c1'], { title: 'Science' });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Sign out' }),
    );

    expect(queryClient.getQueryData(['courses', 'c1'])).toBeUndefined();
    expect(auth.signoutRedirect).toHaveBeenCalledOnce();
  });
});
