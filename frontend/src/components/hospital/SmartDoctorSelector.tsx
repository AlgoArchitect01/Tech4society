import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import { DoctorRosterEntry, DoctorSortOption } from '../../api/contracts';
import {
  Award,
  Clock,
  Users,
  Stethoscope,
  Search,
  Filter,
  RotateCcw,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  PauseCircle,
  ArrowUpDown,
} from 'lucide-react';

export interface SmartDoctorSelectorProps {
  mode?: 'selection' | 'specialist' | 'admin';
  departmentId?: string;
  excludeDoctorId?: string;
  priority?: string;
  selectedDoctorId?: string;
  onSelectDoctor?: (doctor: DoctorRosterEntry) => void;
  title?: string;
}

const SORT_OPTIONS: { value: DoctorSortOption; label: string }[] = [
  { value: 'recommended', label: 'Recommended Doctor' },
  { value: 'lowest_wait', label: 'Lowest Estimated Waiting Time' },
  { value: 'highest_wait', label: 'Highest Estimated Waiting Time' },
  { value: 'fewest_waiting', label: 'Fewest Waiting Patients' },
  { value: 'most_waiting', label: 'Most Waiting Patients' },
  { value: 'earliest_available', label: 'Earliest Available Consultation' },
  { value: 'shortest_duration', label: 'Shortest Avg Consultation Duration' },
  { value: 'name_asc', label: 'Doctor Name (A–Z)' },
  { value: 'name_desc', label: 'Doctor Name (Z–A)' },
];

const DUTY_FILTER_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'AVAILABLE', label: 'Available' },
  { value: 'IN_CONSULTATION', label: 'Consulting' },
  { value: 'BREAK', label: 'On Break' },
  { value: 'OFF_DUTY', label: 'Off Duty' },
  { value: 'ON_LEAVE', label: 'On Leave' },
];

export const SmartDoctorSelector: React.FC<SmartDoctorSelectorProps> = ({
  mode = 'selection',
  departmentId,
  excludeDoctorId,
  priority = 'NORMAL',
  selectedDoctorId,
  onSelectDoctor,
  title,
}) => {
  const [sortBy, setSortBy] = useState<DoctorSortOption>('recommended');
  const [deptFilter, setDeptFilter] = useState<string>(departmentId || '');
  const [specializationFilter, setSpecializationFilter] = useState<string>('');
  const [dutyStatusFilter, setDutyStatusFilter] = useState<string>('');
  const [availableOnly, setAvailableOnly] = useState<boolean>(false);
  const [hasApptsOnly, setHasApptsOnly] = useState<boolean>(false);
  const [maxWaitInput, setMaxWaitInput] = useState<string>('');
  const [maxWaitingInput, setMaxWaitingInput] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Keep department synced when Reception selects a different department
  const effectiveDepartmentId = mode === 'selection' ? (departmentId || '') : deptFilter;

  const queryParams = useMemo(() => {
    const params: Record<string, any> = {
      sortBy,
      priority,
    };
    if (effectiveDepartmentId) params.departmentId = effectiveDepartmentId;
    if (specializationFilter) params.specialization = specializationFilter;
    if (dutyStatusFilter) params.dutyStatus = dutyStatusFilter;
    if (availableOnly) params.availableOnly = true;
    if (hasApptsOnly) params.hasAppointmentSlots = true;
    if (maxWaitInput.trim() !== '' && !Number.isNaN(Number(maxWaitInput))) {
      params.maxWaitMinutes = Math.max(0, Number(maxWaitInput));
    }
    if (maxWaitingInput.trim() !== '' && !Number.isNaN(Number(maxWaitingInput))) {
      params.maxWaitingPatients = Math.max(0, Number(maxWaitingInput));
    }
    if (searchQuery.trim()) params.search = searchQuery.trim();
    return params;
  }, [
    sortBy,
    priority,
    effectiveDepartmentId,
    specializationFilter,
    dutyStatusFilter,
    availableOnly,
    hasApptsOnly,
    maxWaitInput,
    maxWaitingInput,
    searchQuery,
  ]);

  // Base unfiltered roster for dropdown options (specializations & departments)
  const { data: fullRoster = [] } = useQuery<DoctorRosterEntry[]>({
    queryKey: ['doctorRosterOptions', effectiveDepartmentId],
    queryFn: () =>
      api.getDoctorRoster(
        effectiveDepartmentId ? { departmentId: effectiveDepartmentId } : undefined
      ),
    refetchInterval: 10000,
  });

  const {
    data: doctors = [],
    isLoading,
    isError,
    dataUpdatedAt,
  } = useQuery<DoctorRosterEntry[]>({
    queryKey: ['smartDoctorRoster', queryParams],
    queryFn: () => api.getDoctorRoster(queryParams),
    refetchInterval: 5000,
  });

  const visibleDoctors = useMemo(() => {
    return excludeDoctorId ? doctors.filter((d) => d.id !== excludeDoctorId) : doctors;
  }, [doctors, excludeDoctorId]);

  const specializationOptions = useMemo(() => {
    const specs = new Set<string>();
    fullRoster.forEach((d) => {
      if (d.specialization) specs.add(d.specialization);
    });
    return Array.from(specs).sort();
  }, [fullRoster]);

  const departmentOptions = useMemo(() => {
    const map = new Map<string, string>();
    fullRoster.forEach((d) => {
      if (d.departmentId && d.departmentName) {
        map.set(d.departmentId, d.departmentName);
      }
    });
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [fullRoster]);

  const handleClearFilters = () => {
    if (mode !== 'selection') setDeptFilter('');
    setSpecializationFilter('');
    setDutyStatusFilter('');
    setAvailableOnly(false);
    setHasApptsOnly(false);
    setMaxWaitInput('');
    setMaxWaitingInput('');
    setSearchQuery('');
    setSortBy('recommended');
  };

  const renderStatusBadge = (doc: DoctorRosterEntry) => {
    switch (doc.dutyStatus) {
      case 'AVAILABLE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" /> Available
          </span>
        );
      case 'IN_CONSULTATION':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
            <Stethoscope className="w-3 h-3" /> Consulting
          </span>
        );
      case 'BREAK':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <PauseCircle className="w-3 h-3" /> On Break
          </span>
        );
      case 'ON_LEAVE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-300">
            <XCircle className="w-3 h-3" /> On Leave
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
            <XCircle className="w-3 h-3" /> Off Duty
          </span>
        );
    }
  };

  return (
    <div className="bg-slate-50/70 border border-clinical-border rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold text-clinical-navy uppercase tracking-wider flex items-center gap-1.5">
            <Award className="w-4 h-4 text-clinical-blue" />
            {title || 'Smart Doctor Selection & Workload Recommendation'}
          </h3>
          <p className="text-[11px] text-clinical-secondary mt-0.5">
            Waiting times are live estimates based on queue workload, active consultation duration & duty status.
            {dataUpdatedAt ? ` Synced ${new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}.` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white border border-clinical-border rounded-lg px-2 py-1">
            <ArrowUpDown className="w-3.5 h-3.5 text-clinical-secondary" />
            <select
              aria-label="Sort doctors"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as DoctorSortOption)}
              className="text-xs font-semibold text-clinical-navy bg-transparent focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleClearFilters}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-clinical-border rounded-lg text-clinical-secondary hover:text-clinical-navy hover:bg-slate-100"
          >
            <RotateCcw className="w-3 h-3" /> Clear Filters
          </button>
        </div>
      </div>

      {isError && (
        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Live roster refresh failed — displayed workload may be stale. Retrying automatically.
        </div>
      )}

      {/* Multi-Filter Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs bg-white p-3 rounded-lg border border-slate-200">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search doctor name or ID..."
            aria-label="Search doctor name or ID"
            className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-clinical-blue"
          />
        </div>

        <select
          aria-label="Filter by specialization"
          value={specializationFilter}
          onChange={(e) => setSpecializationFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs bg-white"
        >
          <option value="">All Specializations</option>
          {specializationOptions.map((spec) => (
            <option key={spec} value={spec}>
              {spec}
            </option>
          ))}
        </select>

        {mode !== 'selection' && (
          <select
            aria-label="Filter by department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs bg-white"
          >
            <option value="">All Departments</option>
            {departmentOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter by duty status"
          value={dutyStatusFilter}
          onChange={(e) => setDutyStatusFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs bg-white"
        >
          {DUTY_FILTER_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <input
          type="number"
          min={0}
          value={maxWaitInput}
          onChange={(e) => setMaxWaitInput(e.target.value)}
          placeholder="Max wait (min)"
          aria-label="Maximum estimated wait minutes"
          className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs"
        />

        <input
          type="number"
          min={0}
          value={maxWaitingInput}
          onChange={(e) => setMaxWaitingInput(e.target.value)}
          placeholder="Max waiting patients"
          aria-label="Maximum waiting patients"
          className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs"
        />

        <label className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-clinical-navy cursor-pointer">
          <input
            type="checkbox"
            checked={availableOnly}
            onChange={(e) => setAvailableOnly(e.target.checked)}
            className="rounded border-slate-300 text-clinical-blue"
          />
          <span>Eligible / Available Only</span>
        </label>

        <label className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-clinical-navy cursor-pointer">
          <input
            type="checkbox"
            checked={hasApptsOnly}
            onChange={(e) => setHasApptsOnly(e.target.checked)}
            className="rounded border-slate-300 text-clinical-blue"
          />
          <span>Appointment Slots Open</span>
        </label>
      </div>

      {/* Results List */}
      {isLoading ? (
        <div className="p-6 text-center text-xs text-clinical-secondary">
          Calculating live doctor workload & availability...
        </div>
      ) : visibleDoctors.length === 0 ? (
        <div className="p-6 text-center bg-white border border-dashed border-slate-300 rounded-xl space-y-2">
          <Filter className="w-5 h-5 text-slate-400 mx-auto" />
          <p className="text-xs font-semibold text-clinical-navy">
            No doctors match the current filters.
          </p>
          <button
            type="button"
            onClick={handleClearFilters}
            className="text-xs font-bold text-clinical-blue underline"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
          {visibleDoctors.map((doc) => {
            const isSelected = selectedDoctorId === doc.id;
            const canSelect = mode === 'admin' || doc.isEligible;

            return (
              <div
                key={doc.id}
                onClick={() => {
                  if (canSelect && onSelectDoctor) onSelectDoctor(doc);
                }}
                className={`p-3 rounded-xl border text-xs transition-all bg-white space-y-2 ${
                  isSelected
                    ? 'ring-2 ring-clinical-blue border-clinical-blue bg-blue-50/30'
                    : doc.isRecommended && doc.isEligible
                    ? 'border-emerald-300 shadow-subtle'
                    : 'border-slate-200'
                } ${canSelect && onSelectDoctor ? 'cursor-pointer hover:border-clinical-blue' : 'opacity-75 cursor-not-allowed'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-clinical-navy">{doc.name}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        {doc.id}
                      </span>
                      {doc.isRecommended && doc.isEligible && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                          <Award className="w-3 h-3" /> Recommended
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-clinical-secondary mt-0.5">
                      {doc.specialization} • {doc.departmentName} • {doc.roomNumber}
                    </p>
                  </div>
                  {renderStatusBadge(doc)}
                </div>

                <div className="grid grid-cols-3 gap-1.5 bg-slate-50 p-2 rounded-lg border border-slate-100 text-[11px]">
                  <div>
                    <span className="text-slate-500 block text-[10px]">Est. Wait</span>
                    <span className="font-bold text-clinical-navy flex items-center gap-1">
                      <Clock className="w-3 h-3 text-clinical-blue" />
                      {doc.waitEstimateLabel || 'Estimate unavailable'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Queue Load</span>
                    <span className="font-bold text-clinical-navy flex items-center gap-1">
                      <Users className="w-3 h-3 text-slate-500" />
                      {doc.waitingPatientsCount}W / {doc.calledPatientsCount ?? 0}C / {doc.activeConsultationsCount}A
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Avg Duration</span>
                    <span className="font-bold text-clinical-navy">
                      {doc.avgConsultationMinutes ?? 12} min{doc.isDurationFallback ? ' (std)' : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-clinical-secondary">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {doc.nextAvailableAppointment ? `Next slot: ${doc.nextAvailableAppointment}` : 'No slots today'}
                  </span>
                  <span>Shift: {doc.shiftStart}–{doc.shiftEnd}</span>
                </div>

                {doc.recommendationReason && (
                  <div
                    className={`px-2 py-1.5 rounded text-[11px] font-medium ${
                      doc.isRecommended && doc.isEligible
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : doc.isEligible
                        ? 'bg-blue-50/60 text-clinical-navy border border-blue-100'
                        : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    {doc.recommendationReason}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
