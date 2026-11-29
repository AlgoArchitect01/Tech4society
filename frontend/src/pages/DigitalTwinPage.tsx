import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { StatusBadge } from '../components/common/StatusBadge';
import { 
  Network, 
  Sliders, 
  ArrowRight, 
  Layers, 
  Clock, 
  Users, 
  MapPin, 
  AlertTriangle,
  CheckCircle2,
  Info
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const DigitalTwinPage: React.FC = () => {
  const navigate = useNavigate();
  const [selectedDeptId, setSelectedDeptId] = useState<string>('DEP-LAB');

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => api.getDepartments(),
    refetchInterval: 4000,
  });

  const { data: counters = [] } = useQuery({
    queryKey: ['counters', selectedDeptId],
    queryFn: () => api.getServiceCounters(selectedDeptId),
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['staff', selectedDeptId],
    queryFn: () => api.getStaffResources(selectedDeptId),
  });

  const selectedDept = departments.find((d) => d.id === selectedDeptId) || departments[2];

  // Visual layout of hospital nodes
  const nodes = [
    {
      id: 'DEP-REG',
      title: 'Reception & Triage',
      x: '10%',
      y: '35%',
      dept: departments.find((d) => d.id === 'DEP-REG'),
    },
    {
      id: 'DEP-GM',
      title: 'General Medicine',
      x: '38%',
      y: '35%',
      dept: departments.find((d) => d.id === 'DEP-GM'),
    },
    {
      id: 'DEP-LAB',
      title: 'Diagnostic Laboratory',
      x: '66%',
      y: '18%',
      dept: departments.find((d) => d.id === 'DEP-LAB'),
    },
    {
      id: 'DEP-PHARM',
      title: 'Central Pharmacy',
      x: '66%',
      y: '55%',
      dept: departments.find((d) => d.id === 'DEP-PHARM'),
    },
    {
      id: 'EXIT',
      title: 'Visit Completion',
      x: '90%',
      y: '35%',
      dept: null,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-clinical-navy">
            Hospital Digital Twin
          </h1>
          <p className="text-xs md:text-sm text-clinical-secondary mt-1">
            Interactive 2D operational representation of departmental patient movements, queue loads and live service capacity.
          </p>
        </div>

        <button
          onClick={() => navigate('/admin/simulation')}
          className="px-3.5 py-2 bg-clinical-blue text-clinical-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition-colors shadow-subtle flex items-center gap-1.5 w-fit"
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Launch What-If Simulation</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Interactive 2D Digital Twin Canvas */}
        <div className="lg:col-span-8 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle relative min-h-[480px] flex flex-col justify-between overflow-hidden">
          <div className="flex items-center justify-between pb-3 border-b border-clinical-border z-10">
            <div className="flex items-center gap-2">
              <Network className="w-4 h-4 text-clinical-blue" />
              <span className="text-xs font-bold uppercase tracking-wider text-clinical-navy">
                Hospital Operational Flow Topology
              </span>
            </div>

            {/* Legend */}
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Normal</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Busy</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" /> Critical</span>
            </div>
          </div>

          {/* SVG Connection Lines representing patient pathways */}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none stroke-slate-300" strokeWidth="0.4" strokeDasharray="1.2 1.2">
            {/* Line: Registration to General Medicine */}
            <line x1="20" y1="45" x2="38" y2="45" />
            {/* Line: General Medicine to Laboratory */}
            <line x1="48" y1="40" x2="66" y2="28" />
            {/* Line: General Medicine to Pharmacy */}
            <line x1="48" y1="50" x2="66" y2="65" />
            {/* Line: Laboratory to General Medicine (Follow-up) */}
            <path d="M 66 28 Q 55 15 44 35" fill="none" stroke="#0077B6" strokeWidth="0.35" />
            {/* Line: Pharmacy to Visit Completion */}
            <line x1="76" y1="65" x2="90" y2="45" />
          </svg>

          {/* Interactive Nodes Canvas */}
          <div className="relative flex-1 my-6 min-h-[360px]">
            {nodes.map((node) => {
              const isSelected = selectedDeptId === node.id;
              const dept = node.dept;
              const isCritical = dept?.congestionLevel === 'CRITICAL';
              const isBusy = dept?.congestionLevel === 'BUSY';

              return (
                <div
                  key={node.id}
                  onClick={() => dept && setSelectedDeptId(dept.id)}
                  style={{ left: node.x, top: node.y }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-48 p-3.5 rounded-xl border-2 transition-all cursor-pointer z-10 shadow-card 
                    ${isSelected ? 'ring-2 ring-clinical-blue ring-offset-2' : ''}
                    ${isCritical ? 'bg-red-50/90 border-red-400' : isBusy ? 'bg-amber-50/90 border-amber-400' : 'bg-clinical-white border-clinical-border'}
                  `}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-clinical-secondary">
                      {node.id === 'EXIT' ? 'Discharge' : dept?.code || 'Node'}
                    </span>
                    {dept && <StatusBadge status={dept.congestionLevel} size="sm" />}
                  </div>

                  <h4 className="text-xs font-bold text-clinical-navy mt-1 truncate">
                    {node.title}
                  </h4>

                  {dept ? (
                    <div className="mt-2.5 pt-2 border-t border-slate-200/60 grid grid-cols-2 gap-1 text-[11px]">
                      <div>
                        <span className="text-clinical-secondary block">Waiting:</span>
                        <span className="font-bold text-clinical-navy">{dept.totalWaiting} pts</span>
                      </div>
                      <div>
                        <span className="text-clinical-secondary block">Counters:</span>
                        <span className="font-bold text-clinical-navy">{dept.activeCounters}/{dept.totalCounters}</span>
                      </div>
                      <div className="col-span-2 mt-1">
                        <span className="text-clinical-secondary">Est. Wait: </span>
                        <span className="font-bold text-clinical-teal">~{dept.estimatedWaitMinutes}m</span>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 text-[11px] text-clinical-secondary">
                      Outpatient Journey Completed
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-clinical-border text-xs text-clinical-secondary flex items-center justify-between z-10">
            <span>Click any department node to inspect operational capacity, counters and staffing.</span>
            <span className="text-clinical-navy font-semibold">Active: {selectedDept?.name}</span>
          </div>
        </div>

        {/* Node Inspector Side Panel */}
        <div className="lg:col-span-4 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-clinical-border mb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-clinical-secondary">
                  Department Inspector
                </span>
                <h3 className="text-base font-bold text-clinical-navy">
                  {selectedDept?.name}
                </h3>
              </div>
              {selectedDept && <StatusBadge status={selectedDept.congestionLevel} size="sm" />}
            </div>

            {/* Department Congestion Diagnosis */}
            {selectedDept?.congestionLevel === 'CRITICAL' ? (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900 mb-4">
                <div className="flex items-center gap-1.5 font-bold mb-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-clinical-critical" />
                  <span>Severe Congestion Bottleneck</span>
                </div>
                <p>
                  30 patients waiting with only 1 counter active. Estimated wait time is 150 minutes. Clearance requires 300 minutes without intervention.
                </p>
              </div>
            ) : (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 mb-4">
                <div className="flex items-center gap-1.5 font-bold mb-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-clinical-normal" />
                  <span>Balanced Departmental Flow</span>
                </div>
                <p>
                  Counter throughput matches incoming referral rate.
                </p>
              </div>
            )}

            {/* Physical Counters */}
            <div className="space-y-3">
              <span className="text-xs font-bold text-clinical-navy uppercase tracking-wider block">
                Physical Service Counters ({counters.length})
              </span>
              <div className="space-y-2">
                {counters.map((c) => (
                  <div key={c.id} className="p-2.5 rounded-lg border bg-clinical-ice border-slate-200 text-xs flex items-center justify-between">
                    <div>
                      <span className="font-bold text-clinical-navy font-mono">{c.id}</span>
                      <span className="text-clinical-secondary block text-[11px]">{c.counterName}</span>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${c.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                      {c.isActive ? 'Active' : 'Inactive (Ready)'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Qualified Staff in Department */}
            <div className="mt-4 space-y-2">
              <span className="text-xs font-bold text-clinical-navy uppercase tracking-wider block">
                Qualified Staff Resources
              </span>
              <div className="space-y-1.5">
                {staff.map((s) => (
                  <div key={s.id} className="p-2 rounded bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-clinical-navy">{s.name}</span>
                      <span className="text-[10px] text-clinical-secondary block">{s.qualifications.join(', ')}</span>
                    </div>
                    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${s.isAvailable ? 'bg-teal-50 text-clinical-teal' : 'bg-slate-100 text-slate-500'}`}>
                      {s.isAvailable ? 'Available' : 'Occupied'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-clinical-border">
            <button
              onClick={() => navigate('/admin/simulation')}
              className="w-full py-2.5 bg-clinical-blue text-clinical-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition-colors shadow-subtle flex items-center justify-center gap-2"
            >
              <Sliders className="w-4 h-4" />
              <span>Simulate Capacity & Balance Counters</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
