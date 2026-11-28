import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { FlowCareLogo } from '../components/common/FlowCareLogo';
import { ConnectionBanner } from '../components/common/ConnectionBanner';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';
import { 
  LayoutDashboard, 
  UserPlus, 
  Stethoscope, 
  FlaskConical, 
  Pill, 
  Network, 
  Sliders, 
  Layers, 
  Sparkles, 
  Bell, 
  Clock, 
  ChevronRight, 
  ExternalLink,
  ShieldCheck,
  Menu,
  X,
  BarChart2,
  LogOut,
  UserCheck
} from 'lucide-react';

export const StaffLayout: React.FC = () => {
  const { user, logout, switchRole } = useAuth();
  const [currentTime, setCurrentTime] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  const navItems = [
    {
      group: 'Workstations',
      links: [
        { to: '/reception', label: 'Reception & Triage', icon: UserPlus },
        { to: '/doctor', label: 'Doctor Consultation', icon: Stethoscope },
        { to: '/laboratory', label: 'Diagnostic Laboratory', icon: FlaskConical },
        { to: '/pharmacy', label: 'Central Pharmacy', icon: Pill },
      ]
    },
    {
      group: 'Hospital Command & Twin',
      links: [
        { to: '/admin', label: 'Command Center', icon: LayoutDashboard },
        { to: '/admin/digital-twin', label: 'Hospital Digital Twin', icon: Network },
        { to: '/admin/simulation', label: 'What-If Simulation', icon: Sliders },
        { to: '/admin/resources', label: 'Resource Management', icon: Layers },
        { to: '/admin/recommendations', label: 'AI Recommendations', icon: Sparkles },
        { to: '/admin/analytics', label: 'Operational Analytics', icon: BarChart2 },
      ]
    }
  ];

  return (
    <div className="min-h-screen bg-clinical-ice flex flex-col font-sans">
      <ConnectionBanner />

      <div className="flex-1 flex overflow-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col w-64 bg-clinical-white border-r border-clinical-border shadow-subtle z-20 shrink-0">
          <div className="p-4 border-b border-clinical-border">
            <FlowCareLogo size="md" showTagline />
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-6">
            {navItems.map((group, idx) => (
              <div key={idx} className="space-y-1">
                <span className="px-3 text-[11px] font-bold uppercase tracking-wider text-clinical-secondary">
                  {group.group}
                </span>
                <nav className="mt-1 space-y-0.5">
                  {group.links.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/admin' || item.to === '/reception'}
                        className={({ isActive }) => `
                          flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-all
                          ${isActive 
                            ? 'bg-clinical-highlight text-clinical-blue font-semibold border-l-4 border-clinical-blue' 
                            : 'text-clinical-navy hover:bg-slate-50 hover:text-clinical-blue'}
                        `}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </NavLink>
                    );
                  })}
                </nav>
              </div>
            ))}
          </div>

          {/* Quick Access to Patient Portal */}
          <div className="p-3 border-t border-clinical-border bg-slate-50/60">
            <div className="p-3 bg-clinical-white border border-clinical-border rounded-lg shadow-subtle">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-clinical-navy">Patient View</span>
                <span className="text-[10px] px-1.5 py-0.5 bg-teal-50 text-clinical-teal font-bold rounded">
                  Mobile-First
                </span>
              </div>
              <p className="text-[11px] text-clinical-secondary mt-1">
                Live patient ticket & journey timeline.
              </p>
              <button
                onClick={() => navigate('/patient/visit/demo-access-token')}
                className="mt-2 w-full flex items-center justify-center gap-1.5 py-1.5 px-2 bg-clinical-teal text-clinical-white text-xs font-medium rounded hover:bg-teal-700 transition-colors shadow-subtle"
              >
                <span>Launch Patient Portal</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </aside>

        {/* Mobile Header / Navigation */}
        <div className="lg:hidden fixed top-8 left-0 right-0 bg-clinical-white border-b border-clinical-border z-30 px-4 py-2 flex items-center justify-between">
          <FlowCareLogo size="sm" />
          <button 
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 text-clinical-navy hover:bg-slate-100 rounded"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 top-20 bg-clinical-white z-40 p-4 overflow-y-auto">
            {navItems.map((group, idx) => (
              <div key={idx} className="mb-4">
                <span className="text-xs font-bold text-clinical-secondary uppercase">{group.group}</span>
                <div className="mt-2 space-y-1">
                  {group.links.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 p-2 rounded text-sm text-clinical-navy hover:bg-clinical-highlight"
                    >
                      <item.icon className="w-4 h-4 text-clinical-blue" />
                      {item.label}
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
          {/* Workstation Top Action Bar */}
          <header className="bg-clinical-white border-b border-clinical-border px-6 py-3 flex items-center justify-between shrink-0 shadow-subtle">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-clinical-secondary">
                Workstation Environment
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs font-medium text-clinical-navy flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-clinical-teal" />
                <span>{currentTime}</span>
              </span>
            </div>

            <div className="flex items-center gap-3">
              {/* Interactive Role Switcher */}
              <div className="hidden md:flex items-center gap-2 text-xs bg-slate-50 border border-clinical-border rounded-lg px-2.5 py-1">
                <ShieldCheck className="w-3.5 h-3.5 text-clinical-blue shrink-0" />
                <span className="text-clinical-secondary">Active Staff:</span>
                <select
                  value={user?.role || 'ADMINISTRATOR'}
                  onChange={(e) => {
                    const role = e.target.value as UserRole;
                    switchRole(role);
                    if (role === 'RECEPTIONIST') navigate('/reception');
                    else if (role === 'DOCTOR') navigate('/doctor');
                    else if (role === 'LAB_STAFF') navigate('/laboratory');
                    else if (role === 'PHARMACY_STAFF') navigate('/pharmacy');
                    else navigate('/admin');
                  }}
                  className="bg-transparent font-semibold text-clinical-navy focus:outline-none cursor-pointer pr-1"
                >
                  <option value="ADMINISTRATOR">Dr. Vikram Anand (COO / Admin)</option>
                  <option value="DOCTOR">Dr. Ramesh Mehta (Physician)</option>
                  <option value="LAB_STAFF">Arun Nair (Lab Technician)</option>
                  <option value="RECEPTIONIST">Priya Verma (Receptionist)</option>
                  <option value="PHARMACY_STAFF">Sunita Rao (Pharmacist)</option>
                </select>
              </div>

              {/* Logout Button */}
              <button
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
                title="Sign out of hospital terminal"
                className="p-1.5 text-slate-500 hover:text-clinical-critical hover:bg-red-50 rounded-md transition-colors flex items-center gap-1 text-xs"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>

              <button 
                onClick={() => navigate('/patient/visit/demo-access-token')}
                className="hidden sm:inline-flex items-center gap-1 text-xs text-clinical-blue hover:text-blue-700 font-medium px-2 py-1 rounded hover:bg-slate-50"
              >
                <span>Live Patient Portal</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </header>

          {/* Page Viewport */}
          <div className="flex-1 p-6 md:p-8 max-w-7xl w-full mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
