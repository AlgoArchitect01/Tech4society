import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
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
  Sparkles,
  BookmarkCheck,
  RotateCcw,
  Power
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const ResourcesPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isDefaultSet, setIsDefaultSet] = useState<boolean>(() => {
    try {
      return localStorage.getItem('flowcare_default_baseline_set') === 'true';
    } catch {
      return false;
    }
  });

  const { data: counters = [], isLoading: countersLoading } = useQuery({
    queryKey: ['counters'],
    queryFn: () => api.getServiceCounters(),
    refetchInterval: 4000,
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['staff'],
    queryFn: () => api.getStaffResources(),
    refetchInterval: 4000,
  });

  const toggleMutation = useMutation({
    mutationFn: ({ counterId, isActive }: { counterId: string; isActive: boolean }) =>
      api.toggleCounter(counterId, isActive),
    onSuccess: (res) => {
      setFeedback(res.message);
      queryClient.invalidateQueries({ queryKey: ['counters'] });
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      queryClient.invalidateQueries({ queryKey: ['hospitalKPIs'] });
    },
  });

  const setDefaultMutation = useMutation({
    mutationFn: () => api.setDefaultCounterConfig(),
    onSuccess: (res) => {
      setIsDefaultSet(true);
      setFeedback('Current counter allocation and crowd distribution saved as official default hospital operational baseline.');
      localStorage.setItem('flowcare_default_baseline_set', 'true');
      queryClient.invalidateQueries({ queryKey: ['counters'] });
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['hospitalKPIs'] });
    },
  });

  const resetDefault = () => {
    localStorage.removeItem('flowcare_default_baseline_set');
    setIsDefaultSet(false);
    setFeedback('Operational baseline restored to standard factory defaults.');
  };

  const activeCounters = counters.filter((c) => c.isActive).length;
  const availableStaff = staff.filter((s) => s.isAvailable).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-clinical-navy">
              Hospital Resource & Capacity Management
            </h1>
            {isDefaultSet && (
              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-300 text-[10px] font-bold rounded-full flex items-center gap-1 shadow-xs">
                <BookmarkCheck className="w-3 h-3 text-emerald-600" />
                <span>Custom Default Active</span>
              </span>
            )}
          </div>
          <p className="text-xs md:text-sm text-clinical-secondary mt-1">
            Reallocate service counters, divide patient crowd across ready equipment, and set default operating capacity.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setDefaultMutation.mutate()}
            disabled={setDefaultMutation.isPending}
            className="px-3.5 py-2 bg-emerald-600 text-white text-xs font-bold rounded-lg hover:bg-emerald-700 transition-colors shadow-subtle flex items-center gap-1.5"
            title="Lock current counter state as the permanent default operational baseline"
          >
            <BookmarkCheck className="w-3.5 h-3.5" />
            <span>{setDefaultMutation.isPending ? 'Saving Default...' : 'Set Current Allocation as Default'}</span>
          </button>

          {isDefaultSet && (
            <button
              onClick={resetDefault}
              className="px-3 py-2 bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-200 transition-colors flex items-center gap-1"
              title="Reset default configuration back to factory preset"
            >
              <RotateCcw className="w-3 h-3 text-slate-500" />
              <span>Reset Default</span>
            </button>
          )}

          <button
            onClick={() => navigate('/admin/simulation')}
            className="px-3.5 py-2 bg-clinical-blue text-clinical-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition-colors shadow-subtle flex items-center gap-1.5"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Simulate Allocation</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center justify-between shadow-subtle animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-clinical-normal shrink-0" />
            <span className="font-semibold">{feedback}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="font-bold underline text-xs text-emerald-800">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard title="Total Workstations" value={counters.length} subtext="Physical counters" icon={Layers} />
        <MetricCard title="Active Counters" value={activeCounters} subtext="Dividing patient crowd" icon={CheckCircle2} />
        <MetricCard title="Available Staff" value={availableStaff} subtext="Qualified personnel" icon={Users} />
        <MetricCard title="Equipment Ready" value="100%" subtext="Ready for crowd division" icon={ShieldCheck} />
      </div>

      {/* Dynamic Crowd Distribution Banner */}
      <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-start gap-3 shadow-subtle">
        <Sparkles className="w-5 h-5 text-clinical-blue shrink-0 mt-0.5" />
        <div className="space-y-1">
          <span className="font-bold block text-blue-950">Dynamic Crowd Redistribution & Default Allocation</span>
          <p className="text-blue-800 leading-relaxed">
            Activating inactive counters with ready equipment immediately divides the waiting crowd across multiple parallel stations, reducing individual waiting times. Click <strong>"Set Current Allocation as Default"</strong> above to establish this capacity distribution as the official hospital baseline.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Service Counters Table with Interactive Activation */}
        <div className="lg:col-span-7 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle">
          <div className="flex items-center justify-between pb-3 border-b border-clinical-border mb-4">
            <div>
              <h2 className="text-sm font-bold text-clinical-navy">Physical Service Counters & Equipment</h2>
              <span className="text-xs text-clinical-secondary">Activate inactive equipment stations to divide patient queues</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-clinical-border text-clinical-secondary uppercase text-[10px] tracking-wider">
                  <th className="pb-2 font-semibold">Counter</th>
                  <th className="pb-2 font-semibold">Department</th>
                  <th className="pb-2 font-semibold">Staff Assigned</th>
                  <th className="pb-2 font-semibold text-center">Equipment</th>
                  <th className="pb-2 font-semibold text-center">Status</th>
                  <th className="pb-2 font-semibold text-right">Crowd Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {counters.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 font-mono font-bold text-clinical-navy">
                      {c.id}
                      <span className="text-[10px] text-clinical-secondary font-sans block">{c.counterName}</span>
                    </td>
                    <td className="py-3 text-clinical-secondary font-medium">
                      {c.departmentName}
                    </td>
                    <td className="py-3 font-semibold text-clinical-navy">
                      {c.assignedStaffName || (
                        <span className="text-slate-400 font-normal italic">None (Standby)</span>
                      )}
                    </td>
                    <td className="py-3 text-center">
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Ready</span>
                      </span>
                    </td>
                    <td className="py-3 text-center">
                      <StatusBadge status={c.isActive ? 'NORMAL' : 'UNAVAILABLE'} label={c.isActive ? 'Active' : 'Inactive'} size="sm" />
                    </td>
                    <td className="py-3 text-right">
                      {c.isActive ? (
                        <button
                          onClick={() => toggleMutation.mutate({ counterId: c.id, isActive: false })}
                          disabled={toggleMutation.isPending}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold rounded border border-slate-300 transition-colors"
                          title="Deactivate counter and consolidate queue"
                        >
                          Deactivate
                        </button>
                      ) : (
                        <button
                          onClick={() => toggleMutation.mutate({ counterId: c.id, isActive: true })}
                          disabled={toggleMutation.isPending}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold rounded border border-emerald-300 transition-colors shadow-xs flex items-center gap-1 ml-auto"
                          title="Activate station and divide waiting crowd into this equipment"
                        >
                          <Power className="w-3 h-3 text-emerald-600" />
                          <span>Activate & Divide</span>
                        </button>
                      )}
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
                <h3 className="text-sm font-bold text-clinical-navy">Certified Departmental Staff</h3>
                <span className="text-xs text-clinical-secondary">Certified qualifications & availability for equipment allocation</span>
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
            Certified personnel automatically assign when inactive equipment stations are activated.
          </div>
        </div>
      </div>
    </div>
  );
};
