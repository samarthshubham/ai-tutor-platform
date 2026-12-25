import { readEnvironment } from './env';

describe('readEnvironment', () => {
  it('reads the OIDC settings', () => {
    expect(
      readEnvironment({
        VITE_OIDC_AUTHORITY: 'http://localhost:8180/realms/tutor',
        VITE_OIDC_CLIENT_ID: 'tutor-web',
        VITE_OIDC_SCOPE: 'openid',
      }),
    ).toEqual({
      oidcAuthority: 'http://localhost:8180/realms/tutor',
      oidcClientId: 'tutor-web',
      oidcScope: 'openid',
    });
  });

  it('fails fast when a setting is missing', () => {
    expect(() =>
      readEnvironment({ VITE_OIDC_AUTHORITY: 'x', VITE_OIDC_SCOPE: 'openid' }),
    ).toThrow('Missing environment variable VITE_OIDC_CLIENT_ID');
  });
});
