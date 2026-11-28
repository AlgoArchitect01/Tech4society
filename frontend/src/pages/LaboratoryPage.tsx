import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { StatusBadge } from '../components/common/StatusBadge';
import { MetricCard } from '../components/common/MetricCard';
import { 
  FlaskConical, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  UserCheck, 
  Activity, 
  Sliders, 
  Layers,
  ArrowRight,
  TestTube2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const LaboratoryPage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [notification, setNotification] = useState<string | null>(null);

  const { data: queueData } = useQuery({
    queryKey: ['queue', 'DEP-LAB'],
    queryFn: () => api.getDepartmentQueue('DEP-LAB'),
    refetchInterval: 3000,
  });

  const { data: counters = [] } = useQuery({
    queryKey: ['counters', 'DEP-LAB'],
    queryFn: () => api.getServiceCounters('DEP-LAB'),
    refetchInterval: 3000,
  });

  const checkInMutation = useMutation({
    mutationFn: (visitId: string) => api.laboratoryCheckIn(visitId),
    onSuccess: () => {
      setNotification('Patient arrival confirmed. Token LAB-031 entered phlebotomy queue.');
      queryClient.invalidateQueries({ queryKey: ['queue'] });
      queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
    },
  });

  const sampleCollectedMutation = useMutation({
    mutationFn: (visitId: string) => api.markSampleCollected(visitId),
    onSuccess: () => {
      setNotification('Sample collection completed. Transmitted to hematology analyzer. Diagnostic results pending.');
      queryClient.invalidateQueries({ queryKey: ['queue'] });
      queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
    },
  });

  const resultsReadyMutation = useMutation({
    mutationFn: (visitId: string) => api.markResultsReady(visitId),
    onSuccess: () => {
      setNotification('Diagnostic lab results verified & marked READY. Patient notified to return to Dr. Mehta for Consultation Round 2.');
      queryClient.invalidateQueries({ queryKey: ['queue'] });
      queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
    },
  });

  const activeCountersCount = counters.filter((c) => c.isActive).length;
  const isCongested = activeCountersCount < 3;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-clinical-navy">
            Diagnostic Laboratory Workstation
          </h1>
          <p className="text-xs md:text-sm text-clinical-secondary mt-1">
            Wing B, 1st Floor • Phlebotomy & Clinical Pathology
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isCongested ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-50 text-clinical-critical border border-red-200 text-xs font-semibold rounded-full">
              <span className="w-2 h-2 rounded-full bg-clinical-critical animate-ping" />
              <span>Critical Congestion Detected</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-clinical-normal border border-emerald-200 text-xs font-semibold rounded-full">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Normal Capacity (3 Counters Active)</span>
            </span>
          )}
        </div>
      </div>

      {/* Congestion Callout Banner */}
      {isCongested && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 shadow-subtle flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-clinical-warning shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wide">
                Operational Bottleneck: Severe Phlebotomy Congestion
              </h4>
              <p className="text-xs text-amber-800 mt-0.5">
                30 patients waiting with only 1 active counter. Estimated clearance time is 300 minutes. 2 additional physical counters and qualified staff are available.
              </p>
            </div>
          </div>

          <button
            onClick={() => navigate('/admin/simulation')}
            className="shrink-0 px-3.5 py-2 bg-clinical-blue text-clinical-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition-colors shadow-subtle flex items-center gap-1.5"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Run What-If Simulation</span>
          </button>
        </div>
      )}

      {/* Operational Notification */}
      {notification && (
        <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-xs text-clinical-teal flex items-center justify-between">
          <span>{notification}</span>
          <button onClick={() => setNotification(null)} className="font-bold underline text-xs">Dismiss</button>
        </div>
      )}

      {/* Lab Station Counters */}
      <div className="bg-clinical-white border border-clinical-border rounded-xl p-5 shadow-subtle">
        <h3 className="text-xs font-bold uppercase tracking-wider text-clinical-navy mb-3 flex items-center gap-2">
          <Layers className="w-4 h-4 text-clinical-blue" />
          <span>Physical Phlebotomy Service Stations</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {counters.map((c) => (
            <div 
              key={c.id}
              className={`p-4 rounded-xl border text-xs flex flex-col justify-between 
                ${c.isActive ? 'bg-emerald-50/50 border-emerald-300' : 'bg-slate-50 border-slate-200 opacity-80'}
              `}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-clinical-navy text-sm">{c.id}</span>
                  <StatusBadge status={c.isActive ? 'NORMAL' : 'UNAVAILABLE'} label={c.isActive ? 'Active' : 'Inactive'} size="sm" />
                </div>
                <h4 className="font-bold text-clinical-navy mt-2">{c.counterName}</h4>
                <span className="text-clinical-secondary text-[11px] block mt-0.5">{c.serviceType}</span>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                <span className="text-clinical-secondary">
                  Staff: <strong>{c.assignedStaffName || 'None Assigned'}</strong>
                </span>
                <span className="text-emerald-700 font-medium">
                  {c.hasEquipment ? 'Equipment Ready' : 'Maintenance'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Patient Check-In & Action Workflow */}
        <div className="lg:col-span-7 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-clinical-border mb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-clinical-secondary">
                  Current Laboratory Patient
                </span>
                <h2 className="text-base font-bold text-clinical-navy">
                  Rahul Sharma (Token: LAB-031)
                </h2>
              </div>
              <StatusBadge status="WAITING" size="sm" />
            </div>

            <div className="bg-clinical-ice rounded-lg p-4 border border-slate-200 text-xs space-y-2 mb-4">
              <div className="flex justify-between">
                <span className="text-clinical-secondary">Referring Physician:</span>
                <span className="font-semibold text-clinical-navy">Dr. Ramesh Mehta (General Medicine)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-clinical-secondary">Requested Service:</span>
                <span className="font-semibold text-clinical-navy">Complete Blood Count (CBC) & Dengue Serology</span>
              </div>
              <div className="flex justify-between">
                <span className="text-clinical-secondary">Estimated Wait:</span>
                <span className="font-bold text-clinical-teal">{isCongested ? '~150 minutes' : '~45 minutes'}</span>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold text-clinical-navy">Laboratory Phlebotomy Lifecycle</h4>
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  onClick={() => checkInMutation.mutate('VIS-2026-0001')}
                  className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs font-semibold text-clinical-blue hover:bg-blue-100 flex flex-col items-center text-center gap-1"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>1. Confirm Arrival</span>
                  <span className="text-[10px] text-slate-500">Check-in patient</span>
                </button>

                <button
                  onClick={() => sampleCollectedMutation.mutate('VIS-2026-0001')}
                  className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs font-semibold text-amber-800 hover:bg-amber-100 flex flex-col items-center text-center gap-1"
                >
                  <TestTube2 className="w-4 h-4" />
                  <span>2. Collect Sample</span>
                  <span className="text-[10px] text-slate-500">Mark results pending</span>
                </button>

                <button
                  onClick={() => resultsReadyMutation.mutate('VIS-2026-0001')}
                  className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-800 hover:bg-emerald-100 flex flex-col items-center text-center gap-1"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>3. Results Ready</span>
                  <span className="text-[10px] text-slate-500">Notify for Round 2</span>
                </button>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-clinical-border flex items-center justify-between text-xs">
            <span className="text-clinical-secondary">
              Diagnostic results will automatically sync to Doctor Consultation Round 2.
            </span>
            <button
              onClick={() => navigate('/pharmacy')}
              className="text-xs font-semibold text-clinical-blue hover:underline flex items-center gap-1"
            >
              <span>Next: Pharmacy</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live Lab Queue */}
        <div className="lg:col-span-5 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-clinical-border mb-4">
            <div>
              <h3 className="text-sm font-bold text-clinical-navy">Phlebotomy Waiting List</h3>
              <span className="text-xs text-clinical-secondary">Current Queue Load</span>
            </div>
            <span className="text-xs font-bold text-clinical-critical">
              {isCongested ? '30 Patients (1 Counter)' : '30 Patients (3 Counters)'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 max-h-[380px]">
            {queueData?.queue.map((item) => (
              <div 
                key={item.id}
                className={`p-3 rounded-lg border text-xs flex items-center justify-between 
                  ${item.patientName === 'Rahul Sharma' ? 'bg-teal-50 border-teal-300' : 'bg-clinical-ice border-slate-200'}
                `}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-clinical-navy">{item.token}</span>
                    <span className="font-semibold text-clinical-navy">{item.patientName}</span>
                  </div>
                  <span className="text-[11px] text-clinical-secondary mt-0.5 block">
                    {item.requestedService || 'Diagnostic Blood Test'}
                  </span>
                </div>

                <StatusBadge status={item.status} size="sm" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
