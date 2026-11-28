import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole } from '../types';
import { api } from '../api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (credentials: { username: string; password: string }) => Promise<User>;
  logout: () => void;
  switchRole: (role: UserRole) => void;
}

const defaultUser: User = {
  id: 'USR-005',
  name: 'Dr. Vikram Anand',
  email: 'admin@flowcare.hospital',
  role: 'ADMINISTRATOR',
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem('flowcare_auth_token') || 'demo-auth-token';
    } catch {
      return 'demo-auth-token';
    }
  });

  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('flowcare_auth_user');
      if (!saved || saved === 'undefined' || saved === 'null') {
        return defaultUser;
      }
      return JSON.parse(saved);
    } catch (e) {
      console.warn('Recovered from corrupted auth state in localStorage:', e);
      return defaultUser;
    }
  });

  useEffect(() => {
    if (token) {
      localStorage.setItem('flowcare_auth_token', token);
    } else {
      localStorage.removeItem('flowcare_auth_token');
    }
  }, [token]);

  useEffect(() => {
    if (user) {
      localStorage.setItem('flowcare_auth_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('flowcare_auth_user');
    }
  }, [user]);

  const login = async (credentials: { username: string; password: string }): Promise<User> => {
    const res = await api.login(credentials);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('flowcare_auth_token');
    localStorage.removeItem('flowcare_auth_user');
  };

  const switchRole = (role: UserRole) => {
    let newUser: User;
    switch (role) {
      case 'RECEPTIONIST':
        newUser = {
          id: 'USR-001',
          name: 'Priya Verma',
          email: 'priya.reception@flowcare.hospital',
          role: 'RECEPTIONIST',
          departmentId: 'DEP-REG',
          departmentName: 'Reception & Triage',
        };
        break;
      case 'DOCTOR':
        newUser = {
          id: 'USR-002',
          name: 'Dr. Ramesh Mehta',
          email: 'dr.mehta@flowcare.hospital',
          role: 'DOCTOR',
          departmentId: 'DEP-GM',
          departmentName: 'General Medicine',
        };
        break;
      case 'LAB_STAFF':
        newUser = {
          id: 'USR-003',
          name: 'Arun Nair',
          email: 'arun.lab@flowcare.hospital',
          role: 'LAB_STAFF',
          departmentId: 'DEP-LAB',
          departmentName: 'Diagnostic Laboratory',
        };
        break;
      case 'PHARMACY_STAFF':
        newUser = {
          id: 'USR-004',
          name: 'Sunita Rao',
          email: 'sunita.pharmacy@flowcare.hospital',
          role: 'PHARMACY_STAFF',
          departmentId: 'DEP-PHARM',
          departmentName: 'Central Pharmacy',
        };
        break;
      case 'ADMINISTRATOR':
      default:
        newUser = defaultUser;
        break;
    }
    setUser(newUser);
    setToken('flowcare-token-' + role.toLowerCase());
  };

  return (
    <AuthContext.Provider value={{ user, token, isAuthenticated: !!user, login, logout, switchRole }}>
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
