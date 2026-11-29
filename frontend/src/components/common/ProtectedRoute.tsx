import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types';
import { ShieldAlert, Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles }) => {
  const { user, isAuthenticated, isLoadingSession } = useAuth();
  const location = useLocation();

  if (isLoadingSession) {
    return (
      <div className="min-h-[400px] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-clinical-secondary">
          <Loader2 className="w-8 h-8 animate-spin text-clinical-blue" />
          <span className="text-xs font-medium">Verifying staff session...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-[400px] flex items-center justify-center p-6">
        <div className="bg-clinical-white border border-red-200 rounded-xl p-8 max-w-md text-center shadow-card">
          <ShieldAlert className="w-12 h-12 text-clinical-critical mx-auto mb-3" />
          <h2 className="text-base font-bold text-clinical-navy">Workstation Access Restricted</h2>
          <p className="text-xs text-clinical-secondary mt-2">
            Your current account role (<strong>{user.role}</strong>) does not have authorization to operate this specific clinical terminal.
          </p>
          <div className="mt-4 p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] text-clinical-secondary">
            Authorized roles: {allowedRoles.join(', ')}
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
