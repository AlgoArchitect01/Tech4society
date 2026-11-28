import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { StatusBadge } from '../components/common/StatusBadge';
import { MetricCard } from '../components/common/MetricCard';
import { DischargeSummaryModal } from '../components/hospital/DischargeSummaryModal';
import { 
  Pill, 
  Clock, 
  CheckCircle2, 
  UserCheck, 
  Activity, 
  ArrowRight,
  ShieldCheck,
  Printer
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const PharmacyPage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [completedNotice, setCompletedNotice] = useState<string | null>(null);
  const [showSummary, setShowSummary] = useState(false);

  const { data: queueData } = useQuery({
    queryKey: ['queue', 'DEP-PHARM'],
    queryFn: () => api.getDepartmentQueue('DEP-PHARM'),
    refetchInterval: 3000,
  });

  const dispenseMutation = useMutation({
    mutationFn: () => api.pharmacyDispense('VIS-2026-0001', true),
    onSuccess: () => {
      setCompletedNotice('Medications dispensed. Patient hospital visit VIS-2026-0001 marked as COMPLETED.');
      queryClient.invalidateQueries({ queryKey: ['queue'] });
      queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
      queryClient.invalidateQueries({ queryKey: ['hospitalKPIs'] });
    },
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-clinical-navy">
            Central Pharmacy Dispensing
          </h1>
          <p className="text-xs md:text-sm text-clinical-secondary mt-1">
            Outpatient Pharmacy • Counters PH-01 & PH-02
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-clinical-normal border border-emerald-200 text-xs font-semibold rounded-full w-fit">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Normal Dispensing Flow</span>
        </span>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard title="Prescriptions Waiting" value="3" subtext="Queue in Pharmacy" icon={Clock} />
        <MetricCard title="Active Counters" value="2" subtext="PH-01 & PH-02" icon={Pill} />
        <MetricCard title="Avg Dispense Time" value="4 min" subtext="Per patient" icon={Activity} />
        <MetricCard title="Completed Today" value="52" subtext="Visits closed" icon={CheckCircle2} />
      </div>

      {completedNotice && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-clinical-normal shrink-0" />
            <span>{completedNotice}</span>
          </div>
          <button
            onClick={() => navigate('/patient/visit/demo-access-token')}
            className="px-3 py-1.5 bg-clinical-teal text-clinical-white font-medium rounded shadow-subtle"
          >
            Check Patient Journey
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Dispensing Action Area */}
        <div className="lg:col-span-7 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-clinical-border mb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-clinical-secondary">
                  Dispensing Action Station
                </span>
                <h2 className="text-base font-bold text-clinical-navy">
                  Rahul Sharma (Visit: VIS-2026-0001)
                </h2>
              </div>
              <StatusBadge status="WAITING" size="sm" />
            </div>

            <div className="bg-clinical-ice rounded-lg p-4 border border-slate-200 text-xs space-y-2 mb-4">
              <div className="flex justify-between">
                <span className="text-clinical-secondary">Prescribing Physician:</span>
                <span className="font-semibold text-clinical-navy">Dr. Ramesh Mehta</span>
              </div>
              <div className="flex justify-between">
                <span className="text-clinical-secondary">Diagnosis & Order:</span>
                <span className="font-semibold text-clinical-navy">Viral Pyrexia • Paracetamol 650mg TDS, ORS Sachets</span>
              </div>
              <div className="flex justify-between">
                <span className="text-clinical-secondary">Estimated Wait:</span>
                <span className="font-bold text-clinical-teal">~3 minutes</span>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-2">
              <span className="font-bold text-clinical-navy block">Dispensing Checklist</span>
              <label className="flex items-center gap-2 text-clinical-secondary">
                <input type="checkbox" defaultChecked className="rounded text-clinical-blue" />
                <span>Verify patient identity & allergy history</span>
              </label>
              <label className="flex items-center gap-2 text-clinical-secondary">
                <input type="checkbox" defaultChecked className="rounded text-clinical-blue" />
                <span>Review dosage frequency and duration</span>
              </label>
              <label className="flex items-center gap-2 text-clinical-secondary">
                <input type="checkbox" defaultChecked className="rounded text-clinical-blue" />
                <span>Print medication instructions sheet</span>
              </label>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-clinical-border flex flex-col sm:flex-row gap-2">
            <button
              onClick={() => dispenseMutation.mutate()}
              disabled={dispenseMutation.isPending}
              className="flex-1 py-2.5 bg-clinical-teal text-clinical-white text-xs font-semibold rounded-lg hover:bg-teal-700 transition-colors shadow-subtle flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Complete Dispensing & Mark Hospital Visit Finished</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSummary(true)}
              className="px-3.5 py-2.5 bg-clinical-ice border border-blue-200 text-clinical-blue text-xs font-semibold rounded-lg hover:bg-blue-100 transition-colors flex items-center justify-center gap-1.5 shrink-0 shadow-subtle"
            >
              <Printer className="w-4 h-4" />
              <span>Print Discharge Sheet</span>
            </button>
          </div>
        </div>

        <DischargeSummaryModal
          isOpen={showSummary}
          onClose={() => setShowSummary(false)}
          patientName="Rahul Sharma"
          patientId="PT-1001"
          visitId="VIS-2026-0001"
          doctorName="Dr. Ramesh Mehta"
        />

        {/* Pharmacy Queue */}
        <div className="lg:col-span-5 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-clinical-border mb-4">
            <div>
              <h3 className="text-sm font-bold text-clinical-navy">Pharmacy Queue</h3>
              <span className="text-xs text-clinical-secondary">Prescription Pickups</span>
            </div>
            <span className="text-xs font-bold text-clinical-teal">2 Counters Open</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 max-h-[380px]">
            {queueData?.queue.map((item) => (
              <div 
                key={item.id}
                className="p-3 rounded-lg border bg-clinical-ice border-slate-200 text-xs flex items-center justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-clinical-navy">{item.token}</span>
                    <span className="font-semibold text-clinical-navy">{item.patientName}</span>
                  </div>
                  <span className="text-[11px] text-clinical-secondary mt-0.5 block">
                    Wait: ~{item.estimatedWaitMinutes}m • Arrived: {item.waitingDurationMinutes}m ago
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
