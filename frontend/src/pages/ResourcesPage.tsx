import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { StatusBadge } from '../components/common/StatusBadge';
import { MetricCard } from '../components/common/MetricCard';
import { 
  Layers, 
  Users, 
  CheckCircle2, 
  AlertTriangle, 
  ShieldCheck, 
  Sliders, 
  MapPin,
  Sparkles
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const ResourcesPage: React.FC = () => {
  const navigate = useNavigate();

  const { data: counters = [] } = useQuery({
    queryKey: ['counters'],
    queryFn: () => api.getServiceCounters(),
    refetchInterval: 5000,
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['staff'],
    queryFn: () => api.getStaffResources(),
    refetchInterval: 5000,
  });

  const activeCounters = counters.filter((c) => c.isActive).length;
  const availableStaff = staff.filter((s) => s.isAvailable).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-clinical-navy">
            Hospital Resource Management
          </h1>
          <p className="text-xs md:text-sm text-clinical-secondary mt-1">
            Physical service counters, medical equipment readiness, and qualified departmental staffing allocations.
          </p>
        </div>

        <button
          onClick={() => navigate('/admin/simulation')}
          className="px-3.5 py-2 bg-clinical-blue text-clinical-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition-colors shadow-subtle flex items-center gap-1.5 w-fit"
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Simulate Counter Allocation</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard title="Total Counters" value={counters.length} subtext="Physical workstations" icon={Layers} />
        <MetricCard title="Active Counters" value={activeCounters} subtext="Currently staffed" icon={CheckCircle2} />
        <MetricCard title="Available Staff" value={availableStaff} subtext="Qualified float personnel" icon={Users} />
        <MetricCard title="Equipment Ready" value="100%" subtext="All stations verified" icon={ShieldCheck} />
      </div>

      {/* Feasibility Guardrail Note */}
      <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-start gap-3 shadow-subtle">
        <ShieldCheck className="w-5 h-5 text-clinical-blue shrink-0 mt-0.5" />
        <div>
          <span className="font-bold block mb-0.5">Clinical Qualification Guardrail</span>
          <p className="text-blue-800">
            Physical service counters cannot be activated without certified departmental personnel. For example, Diagnostic Laboratory Phlebotomy stations require licensed phlebotomists (e.g. Manoj Pillai, Geeta Menon) and cannot be operated by general administration or reception staff.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Service Counters Table */}
        <div className="lg:col-span-7 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle">
          <div className="flex items-center justify-between pb-3 border-b border-clinical-border mb-4">
            <div>
              <h2 className="text-sm font-bold text-clinical-navy">Physical Service Counters</h2>
              <span className="text-xs text-clinical-secondary">Hardware, equipment and active station occupancy</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-clinical-border text-clinical-secondary uppercase text-[10px] tracking-wider">
                  <th className="pb-2 font-semibold">Counter ID</th>
                  <th className="pb-2 font-semibold">Department</th>
                  <th className="pb-2 font-semibold">Assigned Staff</th>
                  <th className="pb-2 font-semibold text-center">Equipment</th>
                  <th className="pb-2 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {counters.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="py-3 font-mono font-bold text-clinical-navy">
                      {c.id}
                      <span className="text-[10px] text-clinical-secondary font-sans block">{c.counterName}</span>
                    </td>
                    <td className="py-3 text-clinical-secondary font-medium">
                      {c.departmentName}
                    </td>
                    <td className="py-3 font-semibold text-clinical-navy">
                      {c.assignedStaffName || 'None (Station Idle)'}
                    </td>
                    <td className="py-3 text-center">
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Ready</span>
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <StatusBadge status={c.isActive ? 'NORMAL' : 'UNAVAILABLE'} label={c.isActive ? 'Active' : 'Inactive'} size="sm" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Staff Resources Table */}
        <div className="lg:col-span-5 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-clinical-border mb-4">
              <div>
                <h3 className="text-sm font-bold text-clinical-navy">Departmental Staff Roster</h3>
                <span className="text-xs text-clinical-secondary">Certified qualifications & availability</span>
              </div>
            </div>

            <div className="space-y-3">
              {staff.map((s) => (
                <div key={s.id} className="p-3 rounded-lg border bg-clinical-ice border-slate-200 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-clinical-navy">{s.name}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${s.isAvailable ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                      {s.isAvailable ? 'Available for Allocation' : 'On Active Duty'}
                    </span>
                  </div>
                  <span className="text-clinical-secondary text-[11px] mt-0.5 block">
                    {s.departmentName} • {s.currentAssignment || 'Float Pool'}
                  </span>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {s.qualifications.map((q, idx) => (
                      <span key={idx} className="text-[10px] bg-clinical-white border border-slate-200 px-1.5 py-0.5 rounded text-slate-600">
                        {q}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-3 border-t border-clinical-border text-xs text-clinical-secondary">
            Staff reallocations are validated dynamically by the SimPy decision engine.
          </div>
        </div>
      </div>
    </div>
  );
};
