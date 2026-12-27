import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import {
  loginRequest,
  logoutRequest,
  registerRequest,
  type AuthUser,
} from '../services/authApi';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<{ ok: true } | { ok: false; message: string; code: string }>;
  register: (input: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<{ ok: true } | { ok: false; message: string; code: string }>;
  logout: () => Promise<void>;
  hasRole: (...roles: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Tokens are intentionally kept in React memory only (never localStorage/sessionStorage).
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const login = useCallback(async (email: string, password: string) => {
    const result = await loginRequest(email, password);
    if (!result.ok) {
      return { ok: false as const, message: result.message, code: result.code };
    }
    setToken(result.data.token);
    setUser(result.data.user);
    return { ok: true as const };
  }, []);

  const register = useCallback(
    async (input: { fullName: string; email: string; password: string }) => {
      const result = await registerRequest(input);
      if (!result.ok) {
        return { ok: false as const, message: result.message, code: result.code };
      }
      setToken(result.data.token);
      setUser(result.data.user);
      return { ok: true as const };
    },
    []
  );

  const logout = useCallback(async () => {
    const currentToken = token;
    setToken(null);
    setUser(null);
    if (currentToken) {
      await logoutRequest(currentToken);
    }
  }, [token]);

  const hasRole = useCallback(
    (...roles: string[]) => {
      if (!user) return false;
      return roles.map((r) => r.toUpperCase()).includes(user.roleCode.toUpperCase());
    },
    [user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      login,
      register,
      logout,
      hasRole,
    }),
    [user, token, login, register, logout, hasRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
