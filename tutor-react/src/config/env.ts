export interface AppEnvironment {
  oidcAuthority: string;
  oidcClientId: string;
  oidcScope: string;
}

export function readEnvironment(
  source: Partial<Record<keyof ImportMetaEnv, string>>,
): AppEnvironment {
  const required = (name: keyof ImportMetaEnv): string => {
    const value = source[name];
    if (!value) {
      throw new Error(`Missing environment variable ${name}`);
    }
    return value;
  };
  return {
    oidcAuthority: required('VITE_OIDC_AUTHORITY'),
    oidcClientId: required('VITE_OIDC_CLIENT_ID'),
    oidcScope: required('VITE_OIDC_SCOPE'),
  };
}

export const env = readEnvironment(import.meta.env);
