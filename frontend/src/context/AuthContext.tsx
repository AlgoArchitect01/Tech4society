import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import { api } from '../api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoadingSession: boolean;
  login: (credentials: { username: string; password: string }) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem('flowcare_auth_token');
      if (!saved || saved === 'undefined' || saved === 'null' || saved === 'demo-auth-token') {
        return null;
      }
      return saved;
    } catch {
      return null;
    }
  });

  const [user, setUser] = useState<User | null>(() => {
    try {
      const savedToken = localStorage.getItem('flowcare_auth_token');
      const savedUser = localStorage.getItem('flowcare_auth_user');
      if (!savedToken || savedToken === 'demo-auth-token' || !savedUser || savedUser === 'undefined' || savedUser === 'null') {
        return null;
      }
      return JSON.parse(savedUser);
    } catch (e) {
      console.warn('Recovered from corrupted auth state in localStorage:', e);
      return null;
    }
  });

  const [isLoadingSession, setIsLoadingSession] = useState<boolean>(Boolean(token));

  // Verify stored token against Django backend on mount so expired/revoked sessions are invalidated
  useEffect(() => {
    let cancelled = false;
    const validateSession = async () => {
      if (!token) {
        setIsLoadingSession(false);
        return;
      }
      try {
        const verifiedUser = await api.getCurrentUser();
        if (!cancelled) {
          setUser(verifiedUser);
        }
      } catch (err: any) {
        if (!cancelled && (err?.status === 401 || err?.status === 403)) {
          setToken(null);
          setUser(null);
          try {
            localStorage.removeItem('flowcare_auth_token');
            localStorage.removeItem('flowcare_auth_user');
          } catch {
            // ignore
          }
        }
      } finally {
        if (!cancelled) {
          setIsLoadingSession(false);
        }
      }
    };
    validateSession();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      if (token) {
        localStorage.setItem('flowcare_auth_token', token);
      } else {
        localStorage.removeItem('flowcare_auth_token');
      }
    } catch {
      // ignore storage errors
    }
  }, [token]);

  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem('flowcare_auth_user', JSON.stringify(user));
      } else {
        localStorage.removeItem('flowcare_auth_user');
      }
    } catch {
      // ignore storage errors
    }
  }, [user]);

  const login = async (credentials: { username: string; password: string }): Promise<User> => {
    const res = await api.login(credentials);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    await api.logout();
    setToken(null);
    setUser(null);
    try {
      localStorage.removeItem('flowcare_auth_token');
      localStorage.removeItem('flowcare_auth_user');
    } catch {
      // ignore
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, isAuthenticated: Boolean(user && token), isLoadingSession, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
