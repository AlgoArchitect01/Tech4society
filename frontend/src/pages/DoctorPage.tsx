import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { StatusBadge } from '../components/common/StatusBadge';
import { MetricCard } from '../components/common/MetricCard';
import { 
  Stethoscope, 
  Clock, 
  UserCheck, 
  CheckCircle2, 
  ArrowRight, 
  FlaskConical, 
  FileText,
  AlertCircle,
  PhoneCall,
  UserX,
  FastForward,
  RotateCcw,
  Sparkles,
  Send,
  Pill,
  ShieldAlert,
  ChevronDown,
  Building2,
  CalendarCheck
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const DoctorPage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // Active Doctor context (default Dr. Ramesh Mehta, switchable to test any specialist)
  const [selectedDoctorId, setSelectedDoctorId] = useState('DOC-001');
  const [dutyStatus, setDutyStatus] = useState('AVAILABLE');
  const [clinicalNotes, setClinicalNotes] = useState('Patient exhibits acute high-grade fever, chills and generalized myalgia. Suspect viral / dengue infection. Ordering complete blood count (CBC) & dengue serology.');
  const [referralDept, setReferralDept] = useState('DEP-LAB');
  const [requestedService, setRequestedService] = useState('Complete Blood Count & Serology');
  const [requiresFollowUp, setRequiresFollowUp] = useState(true);
  const [consultationSuccess, setConsultationSuccess] = useState<string | null>(null);

  // Specialist Referral Modal State
  const [showSpecialistModal, setShowSpecialistModal] = useState(false);
  const [targetSpecialistId, setTargetSpecialistId] = useState('DOC-004');
  const [referralReason, setReferralReason] = useState('Suspected cardiac involvement. Persistent palpitations and exertional dyspnea.');
  const [referralUrgency, setReferralUrgency] = useState('URGENT');

  // Fetch full doctor roster to allow doctor switching and specialist referral targets
  const { data: doctorRoster = [] } = useQuery({
    queryKey: ['doctorRoster'],
    queryFn: () => api.getDoctorRoster(),
    refetchInterval: 5000,
  });

  const currentDoctor = doctorRoster.find((d: any) => d.id === selectedDoctorId) || {
    id: 'DOC-001',
    name: 'Dr. Ramesh Mehta',
    specialization: 'General Medicine',
    roomNumber: 'Room 101',
    departmentName: 'General Medicine',
    floor: 'Ground Floor',
    dutyStatus: 'AVAILABLE',
  };

  // Fetch doctor's dedicated queue
  const { data: doctorQueueData } = useQuery({
    queryKey: ['doctorQueue', selectedDoctorId],
    queryFn: () => api.getDoctorQueue(selectedDoctorId),
    refetchInterval: 3000,
  });

  const updateDutyMutation = useMutation({
    mutationFn: (newStatus: string) => api.updateDoctorStatus(selectedDoctorId, newStatus),
    onSuccess: (res) => {
      setDutyStatus(res.dutyStatus);
      queryClient.invalidateQueries({ queryKey: ['doctorRoster'] });
      queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
    },
  });

  const callMutation = useMutation({
    mutationFn: (queueId: string) => api.callPatient(queueId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
      queryClient.invalidateQueries({ queryKey: ['queue'] });
      queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
    },
  });

  const recallMutation = useMutation({
    mutationFn: (queueId: string) => api.recallPatient(queueId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
    },
  });

  const startMutation = useMutation({
    mutationFn: (queueId: string) => api.startService(queueId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
      queryClient.invalidateQueries({ queryKey: ['queue'] });
      queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
    },
  });

  const noShowMutation = useMutation({
    mutationFn: (queueId: string) => api.noShowPatient(queueId, currentDoctor.name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
      queryClient.invalidateQueries({ queryKey: ['queue'] });
    },
  });

  const deferMutation = useMutation({
    mutationFn: (queueId: string) => api.deferPatient(queueId, 3, currentDoctor.name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
      queryClient.invalidateQueries({ queryKey: ['queue'] });
    },
  });

  const referSpecialistMutation = useMutation({
    mutationFn: () => api.referSpecialist({
      visitId: currentPatient?.visitId || 'VIS-2026-0001',
      targetDoctorId: targetSpecialistId,
      referralNotes: referralReason,
      priority: referralUrgency,
    }),
    onSuccess: (res) => {
      setShowSpecialistModal(false);
      setConsultationSuccess(`Specialist Referral Issued to ${res.specialistName} (${res.specialization}). Token: ${res.token} at ${res.roomNumber}`);
      queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
      queryClient.invalidateQueries({ queryKey: ['queue'] });
      queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
      queryClient.invalidateQueries({ queryKey: ['hospitalKPIs'] });
    },
  });

  const completeMutation = useMutation({
    mutationFn: () => api.completeConsultation({
      visitId: currentPatient?.visitId || 'VIS-2026-0001',
      clinicalNotes,
      referralDepartmentId: referralDept,
      requestedService,
      requiresFollowUp,
      followUpDoctorId: selectedDoctorId,
    }),
    onSuccess: (res) => {
      setConsultationSuccess(`Consultation Completed. Next Destination Token: ${res.nextToken || 'LAB-031'}`);
      queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
      queryClient.invalidateQueries({ queryKey: ['queue'] });
      queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
      queryClient.invalidateQueries({ queryKey: ['hospitalKPIs'] });
    },
  });

  const activePatient = doctorQueueData?.currentPatient;
  const waitingPatients = doctorQueueData?.waitingPatients || [];
  const calledPatients = doctorQueueData?.calledPatients || [];
  const currentPatient = activePatient || calledPatients[0] || waitingPatients[0];

  return (
    <div className="space-y-6">
      {/* Header & Doctor Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-clinical-blue shrink-0">
            <Stethoscope className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl md:text-2xl font-bold tracking-tight text-clinical-navy">
                Doctor Consultation Desk
              </h1>
              {/* Doctor switcher dropdown */}
              <select
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                className="text-xs p-1 rounded-md border border-slate-300 bg-white font-bold text-clinical-blue focus:outline-none"
              >
                {doctorRoster.map((d: any) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.specialization} - {d.roomNumber})
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-clinical-secondary mt-0.5">
              {currentDoctor.name} • {currentDoctor.specialization} • {currentDoctor.roomNumber} ({currentDoctor.floor})
            </p>
          </div>
        </div>

        {/* Duty Status Toggle */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Duty Status:</span>
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-white shadow-xs">
            {[
              { val: 'AVAILABLE', label: 'Available', color: 'bg-emerald-500 text-white' },
              { val: 'ON_BREAK', label: 'On Break', color: 'bg-amber-500 text-white' },
              { val: 'OFF_DUTY', label: 'Off Duty', color: 'bg-slate-700 text-white' },
            ].map((s) => (
              <button
                key={s.val}
                onClick={() => updateDutyMutation.mutate(s.val)}
                className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${
                  (currentDoctor.dutyStatus || dutyStatus) === s.val
                    ? `${s.color} shadow-xs`
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard
          title="Waiting for You"
          value={String(waitingPatients.length)}
          subtext="Assigned Patients"
          icon={Clock}
        />
        <MetricCard
          title="Current Patient"
          value={currentPatient ? currentPatient.token : 'None'}
          subtext={currentPatient ? currentPatient.patientName : 'Desk Idle'}
          icon={Stethoscope}
        />
        <MetricCard
          title="Completed Today"
          value={String(doctorQueueData?.completedCount || 18)}
          subtext="Consultations"
          icon={CheckCircle2}
        />
        <MetricCard
          title="Emergency Flags"
          value={String(waitingPatients.filter((p: any) => p.priority === 'EMERGENCY').length)}
          subtext="High-Priority Triage"
          icon={ShieldAlert}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active Consultation Workspace */}
        <div className="lg:col-span-7 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-clinical-border mb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-clinical-secondary">
                  Active Consultation Workspace
                </span>
                <h2 className="text-base font-bold text-clinical-navy">
                  {currentPatient ? `${currentPatient.patientName} (${currentPatient.patientAge || 34}y, ${currentPatient.gender || 'Patient'})` : 'No Active Patient'}
                </h2>
              </div>
              {currentPatient && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold px-2.5 py-1 bg-clinical-ice border border-slate-200 rounded-md">
                    {currentPatient.token}
                  </span>
                  {currentPatient.priority === 'EMERGENCY' ? (
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-red-100 text-red-700 animate-pulse">
                      EMERGENCY
                    </span>
                  ) : currentPatient.priority === 'URGENT' ? (
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                      URGENT
                    </span>
                  ) : (
                    <StatusBadge status={currentPatient.status || 'WAITING'} size="sm" />
                  )}
                </div>
              )}
            </div>

            {/* Quick Actions to Call, Start, Recall, No-Show, Defer */}
            {currentPatient && (
              <div className="flex flex-wrap gap-2 mb-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <button
                  onClick={() => callMutation.mutate(currentPatient.id)}
                  className="px-3 py-1.5 bg-blue-50 text-clinical-blue border border-blue-200 rounded-md text-xs font-bold hover:bg-blue-100 flex items-center gap-1.5 transition-colors"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Call to {currentDoctor.roomNumber}</span>
                </button>

                <button
                  onClick={() => recallMutation.mutate(currentPatient.id)}
                  className="px-2.5 py-1.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-md text-xs font-bold hover:bg-amber-100 flex items-center gap-1.5 transition-colors"
                  title="Repeat public voice announcement"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Recall Audio</span>
                </button>

                <button
                  onClick={() => startMutation.mutate(currentPatient.id)}
                  className="px-3 py-1.5 bg-emerald-50 text-clinical-normal border border-emerald-200 rounded-md text-xs font-bold hover:bg-emerald-100 flex items-center gap-1.5 transition-colors"
                >
                  <Stethoscope className="w-3.5 h-3.5" />
                  <span>Start Consultation</span>
                </button>

                <button
                  onClick={() => deferMutation.mutate(currentPatient.id)}
                  className="px-2.5 py-1.5 bg-slate-100 text-slate-700 border border-slate-200 rounded-md text-xs font-semibold hover:bg-slate-200 flex items-center gap-1 transition-colors"
                  title="Patient requested more time; defer by 3 slots"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span>Defer (+3 slots)</span>
                </button>

                <button
                  onClick={() => noShowMutation.mutate(currentPatient.id)}
                  className="px-2.5 py-1.5 bg-red-50 text-red-700 border border-red-200 rounded-md text-xs font-semibold hover:bg-red-100 flex items-center gap-1 transition-colors"
                  title="Mark patient as No-Show"
                >
                  <UserX className="w-3.5 h-3.5" />
                  <span>No-Show</span>
                </button>
              </div>
            )}

            {/* Clinical Observations */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-clinical-navy mb-1">
                  Physician Clinical Notes & Observations
                </label>
                <textarea
                  rows={3}
                  value={clinicalNotes}
                  onChange={(e) => setClinicalNotes(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-md border border-clinical-border focus:outline-none focus:ring-1 focus:ring-clinical-blue bg-slate-50/50"
                  placeholder="Record symptoms, diagnosis, vitals, and treatment instructions..."
                />
              </div>

              {/* Department Referral Section */}
              <div className="p-4 bg-clinical-ice rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-clinical-navy">
                    <FlaskConical className="w-4 h-4 text-clinical-teal" />
                    <span>Refer to Diagnostic Department</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSpecialistModal(true)}
                    className="text-xs font-bold text-clinical-blue hover:text-blue-700 flex items-center gap-1 bg-white px-2.5 py-1 rounded-md border border-blue-200 shadow-2xs"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-clinical-blue" />
                    <span>Refer to Specialist Doctor instead →</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-clinical-secondary mb-1">Destination Department</label>
                    <select
                      value={referralDept}
                      onChange={(e) => setReferralDept(e.target.value)}
                      className="w-full p-2 bg-clinical-white border border-clinical-border rounded-md font-medium"
                    >
                      <option value="DEP-LAB">Diagnostic Laboratory (1st Floor)</option>
                      <option value="DEP-PHARM">Central Pharmacy (Ground Floor)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-clinical-secondary mb-1">Requested Clinical Service</label>
                    <input
                      type="text"
                      value={requestedService}
                      onChange={(e) => setRequestedService(e.target.value)}
                      className="w-full p-2 bg-clinical-white border border-clinical-border rounded-md"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="followup"
                    checked={requiresFollowUp}
                    onChange={(e) => setRequiresFollowUp(e.target.checked)}
                    className="rounded text-clinical-blue"
                  />
                  <label htmlFor="followup" className="text-xs text-clinical-navy font-medium">
                    Require Round 2 Follow-Up Consultation after test results are ready
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-clinical-border space-y-3">
            <div className="flex gap-2">
              <button
                onClick={() => completeMutation.mutate()}
                disabled={completeMutation.isPending || !currentPatient}
                className="flex-1 py-2.5 bg-clinical-blue text-clinical-white text-xs font-bold rounded-xl hover:bg-blue-700 transition-colors shadow-subtle flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Complete Consultation & Issue Lab/Pharmacy Referral</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSpecialistModal(true)}
                disabled={!currentPatient}
                className="py-2.5 px-4 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition-colors shadow-subtle flex items-center gap-1.5"
              >
                <Stethoscope className="w-4 h-4" />
                <span>Refer Specialist</span>
              </button>
            </div>

            {consultationSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between">
                <span>{consultationSuccess}</span>
                <button
                  onClick={() => navigate('/laboratory')}
                  className="font-bold underline text-clinical-teal"
                >
                  View Lab Workstation
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Doctor Consultation Queue Table */}
        <div className="lg:col-span-5 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-clinical-border mb-4">
            <div>
              <h3 className="text-sm font-bold text-clinical-navy">Waiting Consultation Queue</h3>
              <span className="text-xs text-clinical-secondary">{currentDoctor.name}'s Patients</span>
            </div>
            <span className="text-xs font-bold text-clinical-secondary px-2 py-0.5 bg-slate-100 rounded">
              {currentDoctor.roomNumber}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 max-h-[480px]">
            {waitingPatients.length === 0 && calledPatients.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                No patients currently waiting in this doctor's queue.
              </div>
            ) : (
              [...calledPatients, ...waitingPatients].map((item: any) => (
                <div 
                  key={item.id}
                  className={`p-3 rounded-xl border text-xs flex items-center justify-between transition-colors
                    ${item.priority === 'EMERGENCY' ? 'bg-red-50/70 border-red-300' : item.status === 'CALLED' ? 'bg-amber-50/70 border-amber-300' : 'bg-slate-50 border-slate-200'}
                  `}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-clinical-navy">{item.token}</span>
                      <span className="font-semibold text-clinical-navy">{item.patientName}</span>
                      <span className="text-slate-400">({item.patientAge || 34}y)</span>
                      {item.priority === 'EMERGENCY' && (
                        <span className="px-1.5 py-0.2 bg-red-100 text-red-700 text-[10px] font-bold rounded">EMERGENCY</span>
                      )}
                      {item.priority === 'URGENT' && (
                        <span className="px-1.5 py-0.2 bg-amber-100 text-amber-800 text-[10px] font-bold rounded">URGENT</span>
                      )}
                    </div>
                    <span className="text-[11px] text-clinical-secondary mt-0.5 block">
                      Wait: ~{item.estimatedWaitMinutes}m • Pos: {item.position || 1}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => callMutation.mutate(item.id)}
                      className="px-2 py-1 bg-clinical-blue text-white rounded text-[11px] font-bold hover:bg-blue-700"
                      title="Call this patient"
                    >
                      Call
                    </button>
                    <button
                      onClick={() => deferMutation.mutate(item.id)}
                      className="p-1 bg-slate-200 hover:bg-slate-300 rounded text-[10px] font-bold"
                      title="Defer +3"
                    >
                      +3
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Specialist Referral Modal */}
      {showSpecialistModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div>
                <h3 className="text-base font-bold text-clinical-navy flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-clinical-blue" />
                  <span>Refer Patient to Specialist Doctor</span>
                </h3>
                <span className="text-xs text-slate-500">
                  Patient: {currentPatient?.patientName || 'Rahul Sharma'} ({currentPatient?.token || 'GM-024'})
                </span>
              </div>
              <button
                onClick={() => setShowSpecialistModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold"
              >
                ×
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-clinical-navy mb-1">
                  Select Target Specialist ({doctorRoster.length} doctors)
                </label>
                <select
                  value={targetSpecialistId}
                  onChange={(e) => setTargetSpecialistId(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300 bg-white font-medium"
                >
                  {doctorRoster
                    .filter((d: any) => d.id !== selectedDoctorId)
                    .map((d: any) => (
                      <option key={d.id} value={d.id}>
                        {d.name} — {d.specialization} ({d.roomNumber}, {d.floor}) [{d.dutyStatus}]
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-clinical-navy mb-1">
                  Referral Urgency
                </label>
                <select
                  value={referralUrgency}
                  onChange={(e) => setReferralUrgency(e.target.value)}
                  className="w-full p-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="NORMAL">Standard Specialist OPD</option>
                  <option value="URGENT">Urgent Evaluation Required</option>
                  <option value="EMERGENCY">Emergency Direct Consultation</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-clinical-navy mb-1">
                  Clinical Referral Reason & Handover Notes *
                </label>
                <textarea
                  rows={3}
                  value={referralReason}
                  onChange={(e) => setReferralReason(e.target.value)}
                  className="w-full p-2 rounded-lg border border-slate-300 bg-slate-50"
                  placeholder="Detail symptoms, provisional diagnosis, and reason for specialist referral..."
                />
              </div>
            </div>

            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setShowSpecialistModal(false)}
                className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => referSpecialistMutation.mutate()}
                disabled={referSpecialistMutation.isPending}
                className="flex-1 py-2 bg-clinical-blue hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Confirm Specialist Referral</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
