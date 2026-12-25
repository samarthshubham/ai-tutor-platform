import { createContext, use } from 'react';
import type { User } from '../api/models';

export interface Session {
  user: User;
  signOut: () => void;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = use(SessionContext);
  if (!session) {
    throw new Error('useSession must be used inside AuthProvider');
  }
  return session;
}
