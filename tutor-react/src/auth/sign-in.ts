import { UserManager } from 'oidc-client-ts';
import { env } from '../config/env';

const RETURN_URL_KEY = 'tp.returnUrl';

export const userManager = new UserManager({
  authority: env.oidcAuthority,
  client_id: env.oidcClientId,
  scope: env.oidcScope,
  response_type: 'code',
  redirect_uri: window.location.origin,
  post_logout_redirect_uri: window.location.origin,
  automaticSilentRenew: true,
  accessTokenExpiringNotificationTimeInSeconds: 60,
});

let signInStarted = false;

export function currentPath(): string {
  const { pathname, search, hash } = window.location;
  return `${pathname}${search}${hash}`;
}

export function signIn(returnUrl: string): void {
  if (signInStarted) {
    return;
  }
  signInStarted = true;
  sessionStorage.setItem(RETURN_URL_KEY, returnUrl);
  void userManager.signinRedirect();
}

export function allowSignInAgain(): void {
  signInStarted = false;
}

export function readReturnUrl(): string | null {
  const url = sessionStorage.getItem(RETURN_URL_KEY);
  return url !== null &&
    url.length > 1 &&
    url.startsWith('/') &&
    !url.startsWith('//')
    ? url
    : null;
}

export function clearReturnUrl(): void {
  sessionStorage.removeItem(RETURN_URL_KEY);
}

export async function accessToken(): Promise<string | null> {
  const user = await userManager.getUser();
  return user && !user.expired ? user.access_token : null;
}

export function removeSignInParams(): void {
  window.history.replaceState({}, document.title, window.location.pathname);
}
