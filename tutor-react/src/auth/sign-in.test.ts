import type { User } from 'oidc-client-ts';
import {
  accessToken,
  allowSignInAgain,
  readReturnUrl,
  removeSignInParams,
  signIn,
  userManager,
} from './sign-in';

describe('sign-in', () => {
  afterEach(() => {
    sessionStorage.clear();
    allowSignInAgain();
    vi.restoreAllMocks();
  });

  it('saves the return URL and redirects to Keycloak once', () => {
    const redirect = vi
      .spyOn(userManager, 'signinRedirect')
      .mockResolvedValue();

    signIn('/questions');
    signIn('/courses');

    expect(redirect).toHaveBeenCalledOnce();
    expect(readReturnUrl()).toBe('/questions');
  });

  it('gives the access token only while it is valid', async () => {
    const getUser = vi.spyOn(userManager, 'getUser');
    getUser.mockResolvedValueOnce({
      access_token: 'a1',
      expired: false,
    } as User);
    getUser.mockResolvedValueOnce({
      access_token: 'a2',
      expired: true,
    } as User);
    getUser.mockResolvedValueOnce(null);

    await expect(accessToken()).resolves.toBe('a1');
    await expect(accessToken()).resolves.toBeNull();
    await expect(accessToken()).resolves.toBeNull();
  });

  it('removes the code and state from the URL after sign-in', () => {
    window.history.replaceState({}, '', '/?code=abc&state=xyz');

    removeSignInParams();

    expect(window.location.search).toBe('');
    expect(window.location.pathname).toBe('/');
  });
});
