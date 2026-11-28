import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FlowCareLogo } from '../components/common/FlowCareLogo';
import { ConnectionBanner } from '../components/common/ConnectionBanner';
import { 
  Lock, 
  User, 
  ArrowRight, 
  ShieldCheck, 
  Stethoscope, 
  FlaskConical, 
  Pill, 
  UserPlus, 
  LayoutDashboard,
  Eye,
  EyeOff
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, switchRole } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const user = await login({ username, password });
      const from = (location.state as any)?.from?.pathname;
      if (from) {
        navigate(from);
        return;
      }

      switch (user.role) {
        case 'RECEPTIONIST':
          navigate('/reception');
          break;
        case 'DOCTOR':
          navigate('/doctor');
          break;
        case 'LAB_STAFF':
          navigate('/laboratory');
          break;
        case 'PHARMACY_STAFF':
          navigate('/pharmacy');
          break;
        case 'ADMINISTRATOR':
        default:
          navigate('/admin');
          break;
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  const demoAccounts = [
    { role: 'Administrator (COO)', email: 'admin@flowcare.hospital', route: '/admin', icon: LayoutDashboard },
    { role: 'Doctor (Internal Medicine)', email: 'dr.mehta@flowcare.hospital', route: '/doctor', icon: Stethoscope },
    { role: 'Laboratory Technician', email: 'arun.lab@flowcare.hospital', route: '/laboratory', icon: FlaskConical },
    { role: 'Receptionist', email: 'priya.reception@flowcare.hospital', route: '/reception', icon: UserPlus },
    { role: 'Pharmacist', email: 'sunita.pharmacy@flowcare.hospital', route: '/pharmacy', icon: Pill },
  ];

  return (
    <div className="min-h-screen bg-clinical-ice flex flex-col font-sans">
      <ConnectionBanner />

      <div className="flex-1 flex flex-col justify-center items-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-clinical-white border border-clinical-border rounded-2xl shadow-card p-8">
          <div className="text-center mb-6">
            <FlowCareLogo size="lg" className="justify-center" showTagline />
            <h2 className="text-lg font-bold text-clinical-navy mt-4">
              Clinical Staff Authentication
            </h2>
            <p className="text-xs text-clinical-secondary mt-1">
              Sign in to your hospital workstation profile
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-clinical-critical">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-clinical-navy mb-1">
                Staff ID or Email
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-clinical-secondary absolute left-3 top-3" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="name@flowcare.hospital"
                  className="w-full text-xs pl-9 pr-3 py-2.5 rounded-lg border border-clinical-border focus:outline-none focus:ring-1 focus:ring-clinical-blue bg-slate-50/50"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-clinical-navy mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-clinical-secondary absolute left-3 top-3" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full text-xs pl-9 pr-10 py-2.5 rounded-lg border border-clinical-border focus:outline-none focus:ring-1 focus:ring-clinical-blue bg-slate-50/50"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-clinical-navy"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-clinical-blue text-clinical-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition-colors shadow-subtle flex items-center justify-center gap-2"
            >
              <span>{loading ? 'Authenticating...' : 'Sign In to Workstation'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Demonstration Quick Role Selectors */}
          <div className="mt-6 pt-6 border-t border-clinical-border">
            <span className="text-[11px] font-bold text-clinical-secondary uppercase tracking-wider block mb-2 text-center">
              Demonstration Role Shortcuts
            </span>
            <div className="space-y-1.5">
              {demoAccounts.map((acc, i) => {
                const Icon = acc.icon;
                return (
                  <button
                    key={i}
                    onClick={() => {
                      setUsername(acc.email);
                      navigate(acc.route);
                    }}
                    className="w-full text-left p-2 rounded-lg bg-clinical-ice hover:bg-slate-100 border border-slate-200 text-xs flex items-center justify-between transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5 text-clinical-blue" />
                      <span className="font-semibold text-clinical-navy">{acc.role}</span>
                    </div>
                    <span className="text-[10px] text-clinical-secondary">Instant Launch</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
