import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiRequest, setUnauthorizedHandler, tokenStore } from '../api/client';

interface AuthState {
  isAuthenticated: boolean;
  login: (username: string, password: string, remember: boolean) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [isAuthenticated, setAuthenticated] = useState(() => tokenStore.get() !== null);

  const logout = useCallback(() => {
    tokenStore.clear();
    queryClient.clear();
    setAuthenticated(false);
  }, [queryClient]);

  // An expired or invalid token anywhere in the app sends the user back to the login screen.
  useEffect(() => setUnauthorizedHandler(logout), [logout]);

  const login = useCallback(async (username: string, password: string, remember: boolean) => {
    const { accessToken } = await apiRequest<{ accessToken: string }>('/auth/login', {
      method: 'POST',
      body: { username, password },
    });
    tokenStore.set(accessToken, remember);
    setAuthenticated(true);
  }, []);

  const value = useMemo(() => ({ isAuthenticated, login, logout }), [isAuthenticated, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside AuthProvider');
  return auth;
}
