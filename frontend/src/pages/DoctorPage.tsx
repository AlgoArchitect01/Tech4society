import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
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
  CalendarCheck,
  Bell,
  Check,
  X,
  User,
  HeartPulse,
  Layers,
  Activity,
  History,
  CheckCircle,
  ExternalLink,
  Flame,
  Ambulance,
  AlertTriangle
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const DoctorPage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Enforce authenticated doctor profile
  const isDoctorRole = user?.role === 'DOCTOR';
  const initialDoctorId = user?.doctorId || (isDoctorRole ? 'DOC-001' : 'DOC-001');
  const [selectedDoctorId, setSelectedDoctorId] = useState(initialDoctorId);

  useEffect(() => {
    if (user?.doctorId) {
      setSelectedDoctorId(user.doctorId);
    }
  }, [user?.doctorId]);

  // Operational state
  const [activeQueueTab, setActiveQueueTab] = useState<'ALL' | 'WAITING' | 'CALLED' | 'IN_SERVICE' | 'FOLLOW_UP' | 'FINAL_REVIEW' | 'COMPLETED'>('ALL');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [dutyStatus, setDutyStatus] = useState('AVAILABLE');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [consultationSuccess, setConsultationSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [clinicalOverrideReason, setClinicalOverrideReason] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [requiresFinalReview, setRequiresFinalReview] = useState(true);
  const [rxItems, setRxItems] = useState([
    { medicationName: 'Tab Paracetamol 650mg', dosage: '650mg', frequency: 'TDS', duration: '3 days', instructions: 'After meals', prescribedQuantity: 9 },
  ]);
  const [selectedMultiTests, setSelectedMultiTests] = useState<string[]>(['Complete Blood Count (CBC)']);

  // New assignment alert & audio chime tracking
  const [newPatientAlert, setNewPatientAlert] = useState<{ token: string; name: string; priority: string; time: string } | null>(null);
  const knownQueueIdsRef = useRef<Set<string>>(new Set());
  const isInitialLoadRef = useRef(true);

  // Complete Consultation Modal State
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [nextActionType, setNextActionType] = useState<
    | 'ROUTINE_DIAGNOSTIC'
    | 'URGENT_DIAGNOSTIC'
    | 'STAT_DIAGNOSTIC'
    | 'EMERGENCY_TRANSFER'
    | 'SPECIALIST'
    | 'PHARMACY'
    | 'FOLLOW_UP'
    | 'DISCHARGE'
    | 'LAB'
  >('ROUTINE_DIAGNOSTIC');

  const [labService, setLabService] = useState('Complete Blood Count (CBC) & Dengue Serology');
  const [diagnosticReason, setDiagnosticReason] = useState('Evaluation of acute clinical presentation & differential diagnosis');
  const [diagnosticInstructions, setDiagnosticInstructions] = useState('Expedite processing. Transmit verified report immediately to consulting physician.');
  const [assistanceRequired, setAssistanceRequired] = useState<'NONE' | 'WHEELCHAIR' | 'STRETCHER' | 'STAFF_ESCORT'>('NONE');
  const [requiresLabFollowUp, setRequiresLabFollowUp] = useState(true);
  const [doctorConfirmation, setDoctorConfirmation] = useState(false);

  // Emergency Department Transfer State
  const [transferReason, setTransferReason] = useState('Acute cardiovascular instability / severe respiratory distress; emergency department trauma transfer.');
  const [transportMode, setTransportMode] = useState<'STRETCHER_ESCORT' | 'WHEELCHAIR' | 'CRITICAL_CARE_PARAMEDIC'>('STRETCHER_ESCORT');
  const [clinicalVitals, setClinicalVitals] = useState('BP 148/92, HR 112 bpm, SpO2 94% on room air');

  // Diagnostic Report Review Modal State
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);

  const [targetSpecialistId, setTargetSpecialistId] = useState('DOC-002');
  const [specialistUrgency, setSpecialistUrgency] = useState('URGENT');
  const [specialistReason, setSpecialistReason] = useState('Suspected cardiovascular complication; urgent specialist evaluation required.');
  const [prescriptionText, setPrescriptionText] = useState('Tab Paracetamol 650mg TDS x 3 days, Tab Cetirizine 10mg OD HS, ORS solution.');
  const [showConfirmationSummary, setShowConfirmationSummary] = useState(false);

  // Fetch full doctor roster (for specialist referrals or admin overview)
  const { data: doctorRoster = [] } = useQuery({
    queryKey: ['doctorRoster'],
    queryFn: () => api.getDoctorRoster(),
    refetchInterval: 5000,
  });

  // Fetch dedicated doctor's queue & profile (short polling interval 3000ms)
  const { data: doctorQueueData, isLoading: queueLoading } = useQuery({
    queryKey: ['doctorQueue', selectedDoctorId],
    queryFn: () => api.getDoctorQueue(selectedDoctorId),
    refetchInterval: 3000,
  });

  // Resolve current doctor metadata
  const currentDoctor = {
    id: doctorQueueData?.doctorId || selectedDoctorId,
    name: doctorQueueData?.doctorName || user?.name || 'Dr. Ramesh Mehta',
    specialization: doctorQueueData?.specialization || user?.specialization || 'Internal Medicine',
    roomNumber: doctorQueueData?.roomNumber || user?.roomNumber || 'Room 103',
    floor: doctorQueueData?.floor || user?.floor || 'Ground Floor',
    departmentName: doctorQueueData?.departmentName || user?.departmentName || 'General Medicine',
    dutyStatus: doctorQueueData?.dutyStatus || dutyStatus,
    shiftName: doctorQueueData?.shiftName || 'Morning (08:00 - 14:00)',
    shiftStart: doctorQueueData?.shiftStart || '08:00',
    shiftEnd: doctorQueueData?.shiftEnd || '14:00',
    qualifications: doctorQueueData?.qualifications || 'MBBS, MD',
    schedules: doctorQueueData?.schedules || [],
  };

  // Extract patient groupings
  const activePatient = doctorQueueData?.currentPatient || null;
  const waitingPatients: any[] = doctorQueueData?.waitingPatients || [];
  const calledPatients: any[] = doctorQueueData?.calledPatients || [];
  const followUpPatients: any[] = doctorQueueData?.followUpPatients || [];
  const finalReviewPatients: any[] = doctorQueueData?.finalReviewPatients || [];
  const completedPatients: any[] = doctorQueueData?.completedPatients || [];
  const visitClinicalMap: Record<string, any> = doctorQueueData?.visitClinicalMap || {};

  const allActivePatients = [
    ...(activePatient ? [activePatient] : []),
    ...finalReviewPatients.filter((p) => p.id !== activePatient?.id),
    ...calledPatients.filter((p) => p.id !== activePatient?.id),
    ...followUpPatients.filter((p) => p.id !== activePatient?.id),
    ...waitingPatients,
  ];

  // Resolve currently focused patient in workspace
  const focusedPatient = 
    (selectedPatientId ? allActivePatients.find(p => p.id === selectedPatientId) : null) ||
    activePatient ||
    finalReviewPatients[0] ||
    calledPatients[0] ||
    followUpPatients[0] ||
    waitingPatients[0] ||
    null;

  const focusedClinical = focusedPatient ? visitClinicalMap[focusedPatient.visitId] : null;

  // New patient real-time assignment detection
  useEffect(() => {
    if (!doctorQueueData) return;

    const currentIncoming = [...waitingPatients, ...calledPatients, ...followUpPatients];
    const incomingIds = currentIncoming.map(p => p.id);

    if (isInitialLoadRef.current) {
      incomingIds.forEach(id => knownQueueIdsRef.current.add(id));
      isInitialLoadRef.current = false;
      return;
    }

    const newlyAssigned = currentIncoming.find(p => !knownQueueIdsRef.current.has(p.id));
    if (newlyAssigned) {
      knownQueueIdsRef.current.add(newlyAssigned.id);
      setNewPatientAlert({
        token: newlyAssigned.token,
        name: newlyAssigned.patientName,
        priority: newlyAssigned.priority,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      });

      // Play soft notification chime
      try {
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
        osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.15); // A5
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.3);
      } catch {
        // audio context blocked or unsupported
      }
    }
  }, [doctorQueueData, waitingPatients, calledPatients, followUpPatients]);

  // Mutations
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

  const completeConsultationMutation = useMutation({
    mutationFn: () => {
      const payload: any = {
        visitId: focusedPatient?.visitId,
        clinicalNotes: `${diagnosis ? `Diagnosis: ${diagnosis}. ` : ''}${clinicalNotes}`.trim(),
        nextAction: nextActionType,
      };

      if (['ROUTINE_DIAGNOSTIC', 'URGENT_DIAGNOSTIC', 'STAT_DIAGNOSTIC', 'LAB'].includes(nextActionType)) {
        const testsList = selectedMultiTests.length > 0 ? selectedMultiTests : [labService];
        payload.requestedService = testsList.join(', ');
        payload.tests = testsList;
        payload.clinicalReason = diagnosticReason;
        payload.clinicalInstructions = diagnosticInstructions;
        payload.diagnosticPriority = nextActionType === 'STAT_DIAGNOSTIC' ? 'STAT' : (nextActionType === 'URGENT_DIAGNOSTIC' ? 'URGENT' : 'ROUTINE');
        payload.assistanceRequired = assistanceRequired;
        payload.requiresFollowUp = requiresLabFollowUp;
        payload.followUpDoctorId = selectedDoctorId;
        payload.doctorConfirmation = true;
      } else if (nextActionType === 'EMERGENCY_TRANSFER') {
        payload.transferReason = transferReason;
        payload.transportMode = transportMode;
        payload.clinicalVitals = clinicalVitals;
        payload.doctorConfirmation = true;
      } else if (nextActionType === 'SPECIALIST') {
        payload.targetDoctorId = targetSpecialistId;
        payload.referralNotes = specialistReason;
        payload.priority = specialistUrgency;
      } else if (nextActionType === 'PHARMACY') {
        payload.prescription = prescriptionText;
        payload.prescriptionItems = rxItems.filter((r) => r.medicationName.trim().length > 0);
        payload.requiresFinalReview = requiresFinalReview;
      } else if (nextActionType === 'DISCHARGE') {
        payload.finalInstructions = clinicalNotes || 'Outpatient visit completed. Follow clinical advice.';
        payload.followUpDate = followUpDate || undefined;
        payload.clinicalOverrideReason = clinicalOverrideReason || undefined;
      }

      return api.completeConsultation(payload);
    },
    onSuccess: (res: any) => {
      setActionError(null);
      setShowCompleteModal(false);
      setShowConfirmationSummary(false);
      setClinicalNotes('');
      setDiagnosis('');
      setClinicalOverrideReason('');
      setSelectedPatientId(null);
      setConsultationSuccess(res.message || `Consultation finalized. Next token: ${res.nextToken || 'Issued'}`);
      queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
      queryClient.invalidateQueries({ queryKey: ['queue'] });
      queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
      queryClient.invalidateQueries({ queryKey: ['pharmacyWorkstation'] });
      queryClient.invalidateQueries({ queryKey: ['laboratoryWorkstation'] });
      queryClient.invalidateQueries({ queryKey: ['doctorRoster'] });
      queryClient.invalidateQueries({ queryKey: ['hospitalKPIs'] });
    },
    onError: (err: any) => {
      setActionError(err?.message || 'Unable to complete consultation action.');
    },
  });

  const reviewReportMutation = useMutation({
    mutationFn: (referralId: string) => api.reviewDiagnosticResults(referralId, currentDoctor.name),
    onSuccess: () => {
      setActionError(null);
      setConsultationSuccess('Diagnostic report review formally recorded.');
      queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
      queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
    },
    onError: (err: any) => setActionError(err?.message || 'Unable to confirm report review.'),
  });

  const dischargeVisitMutation = useMutation({
    mutationFn: (visitId: string) => api.doctorDischargeVisit(visitId, {
      finalNotes: `${diagnosis ? `Diagnosis: ${diagnosis}. ` : ''}${clinicalNotes}`.trim(),
      finalInstructions: clinicalNotes || 'Hospital visit completed and discharged.',
      followUpDate: followUpDate || undefined,
      clinicalOverrideReason: clinicalOverrideReason || undefined,
    }),
    onSuccess: () => {
      setActionError(null);
      setClinicalNotes('');
      setDiagnosis('');
      setClinicalOverrideReason('');
      setSelectedPatientId(null);
      setConsultationSuccess('Final Doctor Review completed and patient visit formally authorized for discharge.');
      queryClient.invalidateQueries({ queryKey: ['doctorQueue', selectedDoctorId] });
      queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
      queryClient.invalidateQueries({ queryKey: ['hospitalKPIs'] });
    },
    onError: (err: any) => setActionError(err?.message || 'Discharge blocked: resolve pending clinical/lab/pharmacy requirements first.'),
  });

  // Filtered queue view
  const filteredPatients = () => {
    switch (activeQueueTab) {
      case 'WAITING':
        return waitingPatients;
      case 'CALLED':
        return calledPatients;
      case 'IN_SERVICE':
        return activePatient ? [activePatient] : [];
      case 'FOLLOW_UP':
        return followUpPatients;
      case 'FINAL_REVIEW':
        return finalReviewPatients;
      case 'COMPLETED':
        return completedPatients;
      case 'ALL':
      default:
        return allActivePatients;
    }
  };

  const metrics = doctorQueueData?.metrics || {
    newlyAssigned: waitingPatients.length + calledPatients.length,
    totalWaiting: waitingPatients.length,
    totalCalled: calledPatients.length,
    totalInConsultation: activePatient ? 1 : 0,
    totalFollowUp: followUpPatients.length,
    totalCompleted: completedPatients.length,
    urgentCount: waitingPatients.filter(p => p.priority === 'URGENT' || p.priority === 'EMERGENCY').length,
    estimatedRemainingWorkloadMinutes: (waitingPatients.length + followUpPatients.length) * 10,
  };

  return (
    <div className="space-y-5 font-sans">
      {/* Real-Time Assignment Alert Toast */}
      {newPatientAlert && (
        <div className="bg-blue-600 text-white px-4 py-3 rounded-xl shadow-lg flex items-center justify-between gap-3 animate-slide-in">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 animate-bounce" />
            </div>
            <div>
              <div className="text-xs font-bold tracking-wide flex items-center gap-2">
                <span>NEW PATIENT ASSIGNED TO YOUR DESK</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/20 font-mono">
                  {newPatientAlert.time}
                </span>
                {newPatientAlert.priority === 'EMERGENCY' && (
                  <span className="text-[10px] px-2 py-0.5 bg-red-500 font-bold rounded">EMERGENCY</span>
                )}
              </div>
              <p className="text-xs text-blue-100 mt-0.5">
                Token <strong>{newPatientAlert.token}</strong> — {newPatientAlert.name} has been checked in by Reception.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                const target = allActivePatients.find(p => p.token === newPatientAlert.token);
                if (target) setSelectedPatientId(target.id);
                setNewPatientAlert(null);
              }}
              className="px-3 py-1 bg-white text-blue-700 hover:bg-blue-50 text-xs font-bold rounded-lg shadow-sm transition-all"
            >
              View Patient
            </button>
            <button
              onClick={() => setNewPatientAlert(null)}
              className="p-1 hover:bg-white/20 rounded-md text-white/80 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Doctor Profile Header */}
      <div className="bg-clinical-white border border-clinical-border rounded-2xl p-5 shadow-subtle flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-clinical-teal text-white flex items-center justify-center font-bold text-lg shadow-sm shrink-0">
            {currentDoctor.name.replace('Dr. ', '').split(' ').map((n: string) => n[0]).join('').slice(0, 2)}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-clinical-navy">
                {currentDoctor.name}
              </h1>
              <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                {currentDoctor.id}
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 border border-teal-200">
                {currentDoctor.specialization}
              </span>
              {!isDoctorRole && (
                <div className="flex items-center gap-1.5 ml-2">
                  <span className="text-[11px] font-bold text-slate-400 uppercase">Supervisor:</span>
                  <select
                    value={selectedDoctorId}
                    onChange={(e) => setSelectedDoctorId(e.target.value)}
                    className="text-xs p-1 rounded-md border border-slate-300 bg-white font-semibold text-clinical-blue"
                  >
                    {doctorRoster.map((d: any) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.specialization} - {d.roomNumber})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <p className="text-xs text-clinical-secondary mt-1 flex flex-wrap items-center gap-3">
              <span>{currentDoctor.departmentName}</span>
              <span>•</span>
              <span className="font-semibold text-slate-700">{currentDoctor.roomNumber} ({currentDoctor.floor})</span>
              <span>•</span>
              <span>Shift: {currentDoctor.shiftName} ({currentDoctor.shiftStart} - {currentDoctor.shiftEnd})</span>
            </p>
          </div>
        </div>

        {/* Duty Status Switcher */}
        <div className="flex items-center gap-2 self-start md:self-center">
          <span className="text-xs font-semibold text-slate-500">Workstation Status:</span>
          <div className="inline-flex rounded-xl border border-slate-200 p-1 bg-slate-50 shadow-xs">
            {[
              { val: 'AVAILABLE', label: 'Available', color: 'bg-emerald-600 text-white' },
              { val: 'ON_BREAK', label: 'On Break', color: 'bg-amber-500 text-white' },
              { val: 'OFF_DUTY', label: 'Off Duty', color: 'bg-slate-700 text-white' },
            ].map((s) => (
              <button
                key={s.val}
                onClick={() => updateDutyMutation.mutate(s.val)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  (currentDoctor.dutyStatus || dutyStatus) === s.val
                    ? `${s.color} shadow-xs`
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Personal Workload Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <MetricCard
          title="Waiting on You"
          value={String(metrics.totalWaiting)}
          subtext="Assigned initial OPD"
          icon={Clock}
        />
        <MetricCard
          title="In Consultation"
          value={activePatient ? activePatient.token : 'Desk Idle'}
          subtext={activePatient ? activePatient.patientName : 'No active patient'}
          icon={Stethoscope}
        />
        <MetricCard
          title="Follow-Up Queue"
          value={String(metrics.totalFollowUp)}
          subtext="Lab results ready"
          icon={RotateCcw}
        />
        <MetricCard
          title="Final Review"
          value={String(finalReviewPatients.length)}
          subtext="Post-pharmacy check"
          icon={CheckCircle}
        />
        <MetricCard
          title="Completed Today"
          value={String(metrics.totalCompleted)}
          subtext="Consultations closed"
          icon={CheckCircle2}
        />
        <MetricCard
          title="Est. Workload"
          value={`~${metrics.estimatedRemainingWorkloadMinutes}m`}
          subtext="Remaining today"
          icon={Activity}
        />
      </div>

      {/* Error Notification Banner */}
      {actionError && (
        <div className="p-3.5 bg-red-50 border border-red-300 rounded-xl text-xs text-red-900 flex items-center justify-between">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="font-bold underline">Dismiss</button>
        </div>
      )}

      {/* Success Notification Banner */}
      {consultationSuccess && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600" />
            <span>{consultationSuccess}</span>
          </div>
          <button
            onClick={() => setConsultationSuccess(null)}
            className="text-xs font-bold text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Clinical Workstation Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Focused Consultation Workspace */}
        <div className="lg:col-span-7 bg-clinical-white border border-clinical-border rounded-2xl p-6 shadow-subtle flex flex-col justify-between min-h-[580px]">
          <div>
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-clinical-border mb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-clinical-secondary">
                  Active Consultation Workspace
                </span>
                <h2 className="text-base font-bold text-clinical-navy">
                  {focusedPatient 
                    ? `${focusedPatient.patientName} (${focusedPatient.patientAge || 34}y, ${focusedPatient.patientGender || 'Adult'})` 
                    : 'Workstation Idle — Select a patient from the queue'}
                </h2>
              </div>
              {focusedPatient && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold px-2.5 py-1 bg-clinical-ice border border-slate-200 rounded-md">
                    {focusedPatient.token}
                  </span>
                  {focusedPatient.priority === 'EMERGENCY' ? (
                    <span className="text-xs font-bold px-2.5 py-1 rounded bg-red-100 text-red-700 animate-pulse">
                      EMERGENCY
                    </span>
                  ) : focusedPatient.priority === 'URGENT' ? (
                    <span className="text-xs font-bold px-2.5 py-1 rounded bg-amber-100 text-amber-800">
                      URGENT
                    </span>
                  ) : (
                    <StatusBadge status={focusedPatient.status || 'WAITING'} size="sm" />
                  )}
                </div>
              )}
            </div>

            {focusedPatient ? (
              <div className="space-y-4">
                {/* Clinical Context & Complaints */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                  <div className="flex justify-between items-center text-slate-500">
                    <span>Visit Reference: <strong className="text-slate-800 font-mono">{focusedPatient.visitId}</strong></span>
                    <span>Type: <strong className="text-slate-800">{focusedPatient.visitType || 'Outpatient OPD'}</strong></span>
                  </div>
                  <div>
                    <span className="text-slate-500">Chief Complaint / Reason for Visit:</span>
                    <p className="font-semibold text-clinical-navy mt-0.5">
                      {focusedPatient.visitReason || focusedPatient.requestedService || 'General medical evaluation and clinical diagnosis'}
                    </p>
                  </div>
                  {focusedPatient.referralNotes && (
                    <div className="pt-1.5 border-t border-slate-200">
                      <span className="text-slate-500">Referral Context:</span>
                      <p className="font-medium text-teal-800 mt-0.5">{focusedPatient.referralNotes}</p>
                    </div>
                  )}
                  {focusedPatient.consultationRound > 1 && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-purple-50 text-purple-700 border border-purple-200 text-[11px] font-bold">
                      <RotateCcw className="w-3 h-3" />
                      <span>Round 2 Follow-Up: Diagnostic Results Ready for Review</span>
                    </div>
                  )}
                </div>

                {/* Patient Queue State Transition Action Bar */}
                <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-blue-50/50 border border-blue-100">
                  {focusedPatient.status === 'WAITING' && (
                    <button
                      onClick={() => callMutation.mutate(focusedPatient.id)}
                      disabled={callMutation.isPending}
                      className="px-3.5 py-2 bg-clinical-blue text-white rounded-lg text-xs font-bold hover:bg-blue-700 flex items-center gap-1.5 shadow-sm transition-all"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Call to {currentDoctor.roomNumber}</span>
                    </button>
                  )}

                  {focusedPatient.status === 'CALLED' && (
                    <>
                      <button
                        onClick={() => startMutation.mutate(focusedPatient.id)}
                        disabled={startMutation.isPending}
                        className="px-3.5 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <Stethoscope className="w-3.5 h-3.5" />
                        <span>Start Consultation</span>
                      </button>

                      <button
                        onClick={() => recallMutation.mutate(focusedPatient.id)}
                        disabled={recallMutation.isPending}
                        className="px-2.5 py-2 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold hover:bg-amber-100 flex items-center gap-1"
                        title="Repeat audio announcement"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Recall Audio</span>
                      </button>
                    </>
                  )}

                  {focusedPatient.status === 'IN_SERVICE' && (
                    <>
                      <button
                        onClick={() => setShowCompleteModal(true)}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Complete Consultation & Authorize Next Action →</span>
                      </button>
                      {(focusedPatient.consultationRound >= 2 || focusedClinical?.prescriptions?.length > 0) && (
                        <button
                          onClick={() => dischargeVisitMutation.mutate(focusedPatient.visitId)}
                          disabled={dischargeVisitMutation.isPending}
                          className="px-4 py-2 bg-clinical-navy hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
                        >
                          <CheckCircle className="w-4 h-4" />
                          <span>{dischargeVisitMutation.isPending ? 'Authorizing...' : 'Complete Final Review & Discharge Patient'}</span>
                        </button>
                      )}
                    </>
                  )}

                  {focusedPatient.status !== 'IN_SERVICE' && focusedPatient.status !== 'COMPLETED' && (
                    <>
                      <button
                        onClick={() => deferMutation.mutate(focusedPatient.id)}
                        disabled={deferMutation.isPending}
                        className="px-2.5 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1"
                        title="Defer patient by 3 positions"
                      >
                        <FastForward className="w-3.5 h-3.5" />
                        <span>Defer (+3)</span>
                      </button>

                      <button
                        onClick={() => noShowMutation.mutate(focusedPatient.id)}
                        disabled={noShowMutation.isPending}
                        className="px-2.5 py-2 bg-red-50 text-red-700 hover:bg-red-100 rounded-lg text-xs font-semibold flex items-center gap-1"
                        title="Mark patient as No-Show"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        <span>No-Show</span>
                      </button>
                    </>
                  )}
                </div>

                {/* Clinical Notes Inputs */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-clinical-navy mb-1">
                      Provisional Diagnosis / Clinical Assessment
                    </label>
                    <input
                      type="text"
                      value={diagnosis}
                      onChange={(e) => setDiagnosis(e.target.value)}
                      placeholder="e.g. Acute febrile illness, suspect viral/dengue infection"
                      className="w-full text-xs p-2.5 rounded-lg border border-clinical-border bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-clinical-blue"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-clinical-navy mb-1">
                      Physician Clinical Notes & Final Instructions
                    </label>
                    <textarea
                      rows={3}
                      value={clinicalNotes}
                      onChange={(e) => setClinicalNotes(e.target.value)}
                      placeholder="Record symptoms, clinical findings, vitals, patient observations, and directives..."
                      className="w-full text-xs p-2.5 rounded-lg border border-clinical-border bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-clinical-blue"
                    />
                  </div>
                </div>

                {/* Integrated Diagnostic Reports, Prescription Dispensing & Timeline Inspector */}
                {focusedClinical && (
                  <div className="space-y-3 pt-2 border-t border-slate-200 text-xs">
                    {focusedClinical.diagnosticReferrals?.length > 0 && (
                      <div className="p-3 rounded-xl bg-teal-50/60 border border-teal-200 space-y-2">
                        <span className="font-bold text-clinical-navy uppercase text-[11px] block">
                          Diagnostic Reports & Orders ({focusedClinical.diagnosticReferrals.length})
                        </span>
                        {focusedClinical.diagnosticReferrals.map((ref: any) => (
                          <div key={ref.id} className="bg-white p-2.5 rounded-lg border border-teal-100 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-clinical-navy">{ref.requestedService}</span>
                              <div className="flex items-center gap-1.5">
                                <StatusBadge status={ref.status} size="sm" />
                                {ref.status === 'RESULTS_READY' && (
                                  <button
                                    type="button"
                                    onClick={() => reviewReportMutation.mutate(ref.id)}
                                    className="px-2 py-0.5 bg-clinical-blue text-white rounded text-[10px] font-bold hover:bg-blue-700"
                                  >
                                    Confirm Report Review
                                  </button>
                                )}
                              </div>
                            </div>
                            {ref.resultsSummary && (
                              <p className="text-[11px] text-emerald-900 bg-emerald-50 px-2 py-1 rounded">{ref.resultsSummary}</p>
                            )}
                            {(ref.testOrders || []).map((ord: any) => (
                              <div key={ord.id} className="flex items-center justify-between text-[11px] text-slate-600 pl-2 border-l-2 border-teal-300">
                                <span>{ord.testName}: <strong>{ord.resultValue ? `${ord.resultValue} ${ord.unit || ''}` : ord.status}</strong></span>
                                {ord.reportDownloadUrl && (
                                  <a href={ord.reportDownloadUrl} target="_blank" rel="noreferrer" className="text-clinical-blue font-bold underline">
                                    View Report
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}

                    {focusedClinical.prescriptions?.length > 0 && (
                      <div className="p-3 rounded-xl bg-purple-50/50 border border-purple-200 space-y-2">
                        <span className="font-bold text-clinical-navy uppercase text-[11px] block">
                          Authorized Prescriptions & Pharmacy Dispensing Status
                        </span>
                        {focusedClinical.prescriptions.map((rx: any) => (
                          <div key={rx.id} className="bg-white p-2.5 rounded-lg border border-purple-100 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-clinical-navy">Rx {rx.token || rx.id}</span>
                              <StatusBadge status={rx.status} size="sm" />
                            </div>
                            {(rx.items || []).map((it: any) => (
                              <div key={it.id} className="flex items-center justify-between text-[11px]">
                                <span>{it.medicationName} ({it.dosage})</span>
                                <span className={`font-bold ${it.status === 'UNAVAILABLE' ? 'text-red-700' : 'text-clinical-teal'}`}>
                                  {it.dispensedQuantity}/{it.prescribedQuantity} • {it.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}

                    {focusedClinical.dischargeBlockers?.length > 0 && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 space-y-1.5">
                        <span className="font-bold text-[11px] uppercase block">Pending Clinical Actions Before Discharge:</span>
                        {focusedClinical.dischargeBlockers.map((b: any, i: number) => (
                          <div key={i} className="text-[11px]">• {b.message}</div>
                        ))}
                        <input
                          type="text"
                          value={clinicalOverrideReason}
                          onChange={(e) => setClinicalOverrideReason(e.target.value)}
                          placeholder="Optional documented clinical exception reason if medically overriding blockers..."
                          className="w-full p-1.5 mt-1 border border-amber-300 rounded bg-white text-[11px]"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="py-20 text-center text-slate-400 space-y-3">
                <Stethoscope className="w-10 h-10 mx-auto text-slate-300" />
                <p className="text-xs">No patient actively selected. Choose an assigned patient from the queue table on the right.</p>
              </div>
            )}
          </div>

          {/* Bottom Action Footer */}
          {focusedPatient && (
            <div className="mt-6 pt-4 border-t border-clinical-border flex items-center justify-between">
              <span className="text-[11px] text-clinical-secondary">
                Authenticated Physician: <strong>{currentDoctor.name}</strong> • Room: <strong>{currentDoctor.roomNumber}</strong>
              </span>
              <button
                type="button"
                onClick={() => setShowCompleteModal(true)}
                className="px-4 py-2.5 bg-clinical-blue hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Complete Consultation Dialog</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Doctor's Dedicated Patient Queue */}
        <div className="lg:col-span-5 bg-clinical-white border border-clinical-border rounded-2xl p-5 shadow-subtle flex flex-col min-h-[580px]">
          <div className="flex items-center justify-between pb-3 border-b border-clinical-border mb-3">
            <div>
              <h3 className="text-sm font-bold text-clinical-navy">
                {currentDoctor.name}'s Queue
              </h3>
              <p className="text-[11px] text-clinical-secondary">
                Personal Patient Assignment Roster
              </p>
            </div>
            <span className="text-xs font-bold text-slate-700 px-2.5 py-1 bg-slate-100 rounded-lg">
              {currentDoctor.roomNumber}
            </span>
          </div>

          {/* Queue Filter Tabs */}
          <div className="flex flex-wrap gap-1 pb-3 border-b border-clinical-border text-[11px] font-semibold">
            {[
              { id: 'ALL', label: 'All', count: allActivePatients.length },
              { id: 'WAITING', label: 'Waiting', count: waitingPatients.length },
              { id: 'CALLED', label: 'Called', count: calledPatients.length },
              { id: 'FOLLOW_UP', label: 'Reports Ready', count: followUpPatients.length, badge: followUpPatients.length > 0 },
              { id: 'FINAL_REVIEW', label: 'Final Review', count: finalReviewPatients.length, badge: finalReviewPatients.length > 0 },
              { id: 'COMPLETED', label: 'Done', count: completedPatients.length },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveQueueTab(tab.id as any)}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  activeQueueTab === tab.id
                    ? 'bg-clinical-blue text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label} ({tab.count})
                {tab.badge && (
                  <span className="ml-1 inline-block w-1.5 h-1.5 bg-purple-400 rounded-full animate-ping" />
                )}
              </button>
            ))}
          </div>

          {/* Patient Cards List */}
          <div className="flex-1 overflow-y-auto space-y-2 mt-3 max-h-[440px] pr-1">
            {filteredPatients().length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                No patients currently in this view.
              </div>
            ) : (
              filteredPatients().map((item: any) => {
                const isSelected = focusedPatient?.id === item.id;
                const isFollowUp = item.consultationRound > 1;

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedPatientId(item.id)}
                    className={`p-3 rounded-xl border text-xs cursor-pointer transition-all flex items-center justify-between
                      ${isSelected ? 'ring-2 ring-clinical-blue border-clinical-blue bg-blue-50/40' : 'bg-slate-50/60 border-slate-200 hover:bg-slate-100/60'}
                      ${item.priority === 'EMERGENCY' ? 'border-red-300 bg-red-50/40' : ''}
                      ${isFollowUp ? 'border-purple-300 bg-purple-50/30' : ''}
                    `}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-clinical-navy">{item.token}</span>
                        <span className="font-semibold text-clinical-navy">{item.patientName}</span>
                        <span className="text-slate-400">({item.patientAge || 34}y)</span>
                        {item.priority === 'EMERGENCY' && (
                          <span className="px-1.5 py-0.5 bg-red-100 text-red-700 text-[9px] font-bold rounded">
                            EMERGENCY
                          </span>
                        )}
                        {isFollowUp && (
                          <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 text-[9px] font-bold rounded">
                            FOLLOW-UP
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-clinical-secondary mt-1 flex items-center gap-2">
                        <span>Wait: ~{item.estimatedWaitMinutes || 10}m</span>
                        <span>•</span>
                        <span>{item.status}</span>
                        {item.visitReason && (
                          <>
                            <span>•</span>
                            <span className="truncate max-w-[140px]">{item.visitReason}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      {item.status === 'WAITING' && (
                        <button
                          onClick={() => callMutation.mutate(item.id)}
                          className="px-2 py-1 bg-clinical-blue text-white rounded-md text-[11px] font-bold hover:bg-blue-700 shadow-2xs"
                        >
                          Call
                        </button>
                      )}
                      {item.status === 'CALLED' && (
                        <button
                          onClick={() => startMutation.mutate(item.id)}
                          className="px-2 py-1 bg-emerald-600 text-white rounded-md text-[11px] font-bold hover:bg-emerald-700 shadow-2xs"
                        >
                          Start
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Mandatory Consultation Completion & Action Modal */}
      {showCompleteModal && focusedPatient && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b">
              <div>
                <h3 className="text-base font-bold text-clinical-navy flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>Complete Consultation & Authorize Next Step</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Patient: <strong>{focusedPatient.patientName}</strong> ({focusedPatient.token}) • Doctor: <strong>{currentDoctor.name}</strong>
                </p>
              </div>
              <button
                onClick={() => { setShowCompleteModal(false); setShowConfirmationSummary(false); }}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold"
              >
                ×
              </button>
            </div>

            {!showConfirmationSummary ? (
              <div className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-clinical-navy mb-2">
                    Select Mandatory Next Action for Patient Journey:
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[
                      { id: 'ROUTINE_DIAGNOSTIC', title: '1. Routine Diagnostic', desc: 'Standard lab/pathology processing', badge: 'ROUTINE', icon: FlaskConical },
                      { id: 'URGENT_DIAGNOSTIC', title: '2. Urgent Diagnostic', desc: 'Expedited processing priority', badge: 'URGENT', icon: AlertTriangle },
                      { id: 'STAT_DIAGNOSTIC', title: '3. Emergency STAT Lab', desc: 'Highest priority diagnostic order', badge: 'STAT', icon: Flame },
                      { id: 'EMERGENCY_TRANSFER', title: '4. ED Trauma Transfer', desc: 'Dedicated Emergency pathway', badge: 'EMERGENCY', icon: Ambulance },
                      { id: 'SPECIALIST', title: '5. Specialist Referral', desc: 'Transfer to specialty physician', badge: 'OPD', icon: Stethoscope },
                      { id: 'PHARMACY', title: '6. Central Pharmacy', desc: 'Medication dispensing & fill', badge: 'RX', icon: Pill },
                      { id: 'FOLLOW_UP', title: '7. Follow-Up Review', desc: 'Schedule return review with me', badge: 'ROUND 2', icon: RotateCcw },
                      { id: 'DISCHARGE', title: '8. Complete Visit', desc: 'Discharge with home care advice', badge: 'EXIT', icon: CheckCircle },
                    ].map((opt) => (
                      <div
                        key={opt.id}
                        onClick={() => setNextActionType(opt.id as any)}
                        className={`p-2.5 rounded-xl border cursor-pointer transition-all ${
                          nextActionType === opt.id
                            ? opt.id === 'STAT_DIAGNOSTIC' || opt.id === 'EMERGENCY_TRANSFER'
                              ? 'border-red-500 bg-red-50/60 shadow-xs ring-1 ring-red-400'
                              : 'border-clinical-blue bg-blue-50/50 shadow-xs ring-1 ring-clinical-blue'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 font-bold text-slate-800 text-xs">
                            <opt.icon className={`w-3.5 h-3.5 ${
                              opt.id === 'STAT_DIAGNOSTIC' || opt.id === 'EMERGENCY_TRANSFER'
                                ? 'text-clinical-critical'
                                : nextActionType === opt.id ? 'text-clinical-blue' : 'text-slate-400'
                            }`} />
                            <span>{opt.title}</span>
                          </div>
                          <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                            opt.badge === 'STAT' || opt.badge === 'EMERGENCY'
                              ? 'bg-red-100 text-red-800'
                              : opt.badge === 'URGENT' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
                          }`}>
                            {opt.badge}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">{opt.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Sub-form based on selection */}
                {['ROUTINE_DIAGNOSTIC', 'URGENT_DIAGNOSTIC', 'STAT_DIAGNOSTIC', 'LAB'].includes(nextActionType) && (
                  <div className={`p-3.5 rounded-xl border space-y-3 ${
                    nextActionType === 'STAT_DIAGNOSTIC'
                      ? 'bg-red-50/40 border-red-200'
                      : nextActionType === 'URGENT_DIAGNOSTIC' ? 'bg-amber-50/40 border-amber-200' : 'bg-slate-50 border-slate-200'
                  }`}>
                    <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                      <span className="font-bold text-slate-800 flex items-center gap-1.5">
                        <FlaskConical className="w-4 h-4 text-clinical-blue" />
                        <span>Diagnostic Laboratory Order ({
                          nextActionType === 'STAT_DIAGNOSTIC' ? 'STAT Priority' : (nextActionType === 'URGENT_DIAGNOSTIC' ? 'Urgent Priority' : 'Routine Priority')
                        })</span>
                      </span>
                      <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                        Lab Capacity: Phlebotomy Core 1-3 Ready
                      </span>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Select Multiple Diagnostic Tests / Panels *
                      </label>
                      <input
                        type="text"
                        value={selectedMultiTests.join(', ')}
                        onChange={(e) => {
                          setLabService(e.target.value);
                          setSelectedMultiTests(e.target.value.split(',').map((s) => s.trim()).filter(Boolean));
                        }}
                        placeholder="e.g. Complete Blood Count (CBC), Random Blood Glucose"
                        className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs"
                        required
                      />
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {[
                          'Complete Blood Count (CBC)',
                          'Random Blood Glucose',
                          'Cardiac Troponin-I (STAT)',
                          'Arterial Blood Gas & Lytes (STAT)',
                          'Dengue NS1 Serology',
                          'Renal Function & Creatinine',
                          'Liver Function Panel',
                          'Chest X-Ray (Imaging)',
                        ].map((test) => {
                          const active = selectedMultiTests.includes(test);
                          return (
                            <button
                              key={test}
                              type="button"
                              onClick={() => {
                                setLabService(test);
                                setSelectedMultiTests((prev) =>
                                  prev.includes(test) ? prev.filter((x) => x !== test) : [...prev, test]
                                );
                              }}
                              className={`text-[10px] px-2 py-0.5 rounded transition-colors ${
                                active ? 'bg-clinical-blue text-white font-bold' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                              }`}
                            >
                              {active ? '✓ ' : '+ '}{test}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Authorized Clinical Reason *
                        </label>
                        <input
                          type="text"
                          value={diagnosticReason}
                          onChange={(e) => setDiagnosticReason(e.target.value)}
                          placeholder="e.g. Acute severe chest pain, diaphoresis"
                          className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Transport & Assistance Requirement
                        </label>
                        <select
                          value={assistanceRequired}
                          onChange={(e) => setAssistanceRequired(e.target.value as any)}
                          className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-medium"
                        >
                          <option value="NONE">None (Walking Independently)</option>
                          <option value="WHEELCHAIR">Wheelchair Escort Requested</option>
                          <option value="STRETCHER">Stretcher Transport Required</option>
                          <option value="STAFF_ESCORT">Hospital Staff Nurse Escort</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Clinical Directives & Instructions for Laboratory Staff
                      </label>
                      <input
                        type="text"
                        value={diagnosticInstructions}
                        onChange={(e) => setDiagnosticInstructions(e.target.value)}
                        placeholder="e.g. Immediately notify Dr. Mehta upon completion of analyzer run."
                        className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs"
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="checkbox"
                        id="labFu"
                        checked={requiresLabFollowUp}
                        onChange={(e) => setRequiresLabFollowUp(e.target.checked)}
                        className="rounded text-clinical-blue"
                      />
                      <label htmlFor="labFu" className="text-slate-700 font-medium text-xs">
                        Patient must automatically return to my queue for Round 2 review when results are ready
                      </label>
                    </div>
                  </div>
                )}

                {/* Emergency Department Transfer Pathway */}
                {nextActionType === 'EMERGENCY_TRANSFER' && (
                  <div className="p-3.5 bg-red-50 border border-red-300 rounded-xl space-y-3 text-red-950">
                    <div className="flex items-center gap-2 pb-1 border-b border-red-200">
                      <Ambulance className="w-5 h-5 text-clinical-critical" />
                      <div>
                        <h4 className="font-bold text-xs uppercase tracking-wide text-red-900">
                          Dedicated Emergency Department Pathway
                        </h4>
                        <p className="text-[10px] text-red-800">
                          Bypasses all outpatient queues. Coordinates direct transfer to Ground Floor Emergency Trauma Bay.
                        </p>
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-xs mb-1">
                        Transfer Indication & Primary Clinical Diagnosis *
                      </label>
                      <textarea
                        rows={2}
                        value={transferReason}
                        onChange={(e) => setTransferReason(e.target.value)}
                        className="w-full p-2 bg-white border border-red-300 rounded-lg text-xs text-slate-900"
                        placeholder="Clinical rationale for emergency department transfer..."
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block font-semibold text-xs mb-1">
                          Current Patient Vitals
                        </label>
                        <input
                          type="text"
                          value={clinicalVitals}
                          onChange={(e) => setClinicalVitals(e.target.value)}
                          className="w-full p-2 bg-white border border-red-300 rounded-lg text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-xs mb-1">
                          Transfer Transport Mode
                        </label>
                        <select
                          value={transportMode}
                          onChange={(e) => setTransportMode(e.target.value as any)}
                          className="w-full p-2 bg-white border border-red-300 rounded-lg text-xs font-medium text-slate-900"
                        >
                          <option value="STRETCHER_ESCORT">Stretcher Transport (Staff Escort)</option>
                          <option value="CRITICAL_CARE_PARAMEDIC">Critical Care Paramedic Escort</option>
                          <option value="WHEELCHAIR">Wheelchair Transport</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {nextActionType === 'SPECIALIST' && (
                  <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Select Specialist Doctor ({doctorRoster.length - 1} eligible specialists) *
                      </label>
                      <select
                        value={targetSpecialistId}
                        onChange={(e) => setTargetSpecialistId(e.target.value)}
                        className="w-full p-2 bg-white border border-slate-300 rounded-lg font-medium"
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
                      <label className="block font-semibold text-slate-700 mb-1">
                        Referral Urgency
                      </label>
                      <select
                        value={specialistUrgency}
                        onChange={(e) => setSpecialistUrgency(e.target.value)}
                        className="w-full p-2 bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="NORMAL">Standard Specialist OPD</option>
                        <option value="URGENT">Urgent Specialist Evaluation</option>
                        <option value="EMERGENCY">Emergency Direct Consultation</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Clinical Referral Reason & Handover Directives *
                      </label>
                      <textarea
                        rows={2}
                        value={specialistReason}
                        onChange={(e) => setSpecialistReason(e.target.value)}
                        className="w-full p-2 bg-white border border-slate-300 rounded-lg"
                        placeholder="State clinical rationale for specialist referral..."
                      />
                    </div>
                  </div>
                )}

                {nextActionType === 'PHARMACY' && (
                  <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="block font-bold text-slate-800">
                        Structured Medication Prescription *
                      </label>
                      <button
                        type="button"
                        onClick={() => setRxItems([...rxItems, { medicationName: '', dosage: '500mg', frequency: 'BID', duration: '5 days', instructions: 'After food', prescribedQuantity: 10 }])}
                        className="px-2 py-1 bg-clinical-blue text-white rounded text-[10px] font-bold"
                      >
                        + Add Medication
                      </button>
                    </div>
                    {rxItems.map((item, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 bg-white p-2 rounded border border-slate-200">
                        <input
                          type="text"
                          value={item.medicationName}
                          onChange={(e) => setRxItems(rxItems.map((r, i) => i === idx ? { ...r, medicationName: e.target.value } : r))}
                          placeholder="Medication name"
                          className="col-span-5 p-1.5 border rounded text-[11px]"
                        />
                        <input
                          type="text"
                          value={item.dosage}
                          onChange={(e) => setRxItems(rxItems.map((r, i) => i === idx ? { ...r, dosage: e.target.value } : r))}
                          placeholder="Dosage"
                          className="col-span-2 p-1.5 border rounded text-[11px]"
                        />
                        <input
                          type="text"
                          value={item.frequency}
                          onChange={(e) => setRxItems(rxItems.map((r, i) => i === idx ? { ...r, frequency: e.target.value } : r))}
                          placeholder="Freq"
                          className="col-span-2 p-1.5 border rounded text-[11px]"
                        />
                        <input
                          type="number"
                          min={1}
                          value={item.prescribedQuantity}
                          onChange={(e) => setRxItems(rxItems.map((r, i) => i === idx ? { ...r, prescribedQuantity: Number(e.target.value) } : r))}
                          placeholder="Qty"
                          className="col-span-2 p-1.5 border rounded text-[11px]"
                        />
                        {rxItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setRxItems(rxItems.filter((_, i) => i !== idx))}
                            className="col-span-1 text-red-600 font-bold"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                    <textarea
                      rows={2}
                      value={prescriptionText}
                      onChange={(e) => setPrescriptionText(e.target.value)}
                      className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs"
                      placeholder="General prescription directives..."
                    />
                    <label className="flex items-center gap-2 text-xs text-slate-700 font-medium">
                      <input
                        type="checkbox"
                        checked={requiresFinalReview}
                        onChange={(e) => setRequiresFinalReview(e.target.checked)}
                        className="rounded text-clinical-blue"
                      />
                      <span>Require patient to return to my Final Review queue after pharmacy dispensing</span>
                    </label>
                  </div>
                )}

                {nextActionType === 'DISCHARGE' && (
                  <div className="p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-200 text-emerald-800 text-xs space-y-2">
                    <p className="font-semibold">Doctor-Authorized Discharge & Visit Completion</p>
                    <p className="text-[11px] text-emerald-700">
                      Backend validates that no unresolved diagnostics, unreviewed reports, or pending pharmacy prescriptions remain before completing this hospital visit.
                    </p>
                    <input
                      type="text"
                      value={followUpDate}
                      onChange={(e) => setFollowUpDate(e.target.value)}
                      placeholder="Optional follow-up schedule (e.g. Review after 7 days)"
                      className="w-full p-2 bg-white border border-emerald-300 rounded text-xs text-slate-800"
                    />
                  </div>
                )}

                <div className="pt-2 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCompleteModal(false)}
                    className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowConfirmationSummary(true)}
                    className="flex-1 py-2.5 bg-clinical-blue hover:bg-blue-700 text-white rounded-xl font-bold shadow-sm transition-all"
                  >
                    Review & Confirm →
                  </button>
                </div>
              </div>
            ) : (
              /* Confirmation Summary View (Requirement 19) */
              <div className="space-y-4 text-xs">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <h4 className="font-bold text-clinical-navy uppercase text-[11px] tracking-wider">
                    Consultation Completion Confirmation Summary
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-slate-600 pt-1">
                    <div>Patient: <strong className="text-slate-800">{focusedPatient.patientName} ({focusedPatient.token})</strong></div>
                    <div>Consulting Doctor: <strong className="text-slate-800">{currentDoctor.name}</strong></div>
                    <div>Room: <strong className="text-slate-800">{currentDoctor.roomNumber}</strong></div>
                    <div>Action Authorized: <strong className="text-clinical-blue">{nextActionType}</strong></div>
                  </div>
                  {['ROUTINE_DIAGNOSTIC', 'URGENT_DIAGNOSTIC', 'STAT_DIAGNOSTIC', 'LAB'].includes(nextActionType) && (
                    <div className="text-slate-700 pt-2 border-t border-slate-200 space-y-1">
                      <div>Destination: <strong>Diagnostic Laboratory (1st Floor)</strong> — Test: <strong>{labService}</strong></div>
                      <div>Priority: <strong className={nextActionType === 'STAT_DIAGNOSTIC' ? 'text-clinical-critical' : 'text-slate-800'}>
                        {nextActionType === 'STAT_DIAGNOSTIC' ? 'STAT (Highest Priority)' : (nextActionType === 'URGENT_DIAGNOSTIC' ? 'URGENT' : 'ROUTINE')}
                      </strong></div>
                      {assistanceRequired !== 'NONE' && (
                        <div>Assisted Transport: <strong className="text-purple-700">{assistanceRequired}</strong></div>
                      )}
                    </div>
                  )}
                  {nextActionType === 'EMERGENCY_TRANSFER' && (
                    <div className="text-red-900 pt-2 border-t border-red-200 space-y-1">
                      <div>Destination: <strong>Emergency Department (Ground Floor Trauma Bay)</strong></div>
                      <div>Transfer Reason: <strong>{transferReason}</strong></div>
                      <div>Transport Mode: <strong>{transportMode}</strong></div>
                    </div>
                  )}
                  {nextActionType === 'SPECIALIST' && (
                    <div className="text-slate-700 pt-2 border-t border-slate-200">
                      Specialist: <strong>{doctorRoster.find((d: any) => d.id === targetSpecialistId)?.name || targetSpecialistId}</strong> • Urgency: <strong>{specialistUrgency}</strong>
                    </div>
                  )}
                  {nextActionType === 'PHARMACY' && (
                    <div className="text-slate-700 pt-2 border-t border-slate-200">
                      Destination: <strong>Central Pharmacy (Ground Floor Exit Lobby)</strong>
                    </div>
                  )}
                  {clinicalNotes && (
                    <div className="text-slate-700 pt-2 border-t border-slate-200">
                      Recorded Clinical Notes: <em>{clinicalNotes}</em>
                    </div>
                  )}
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setShowConfirmationSummary(false)}
                    className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold"
                  >
                    ← Back to Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => completeConsultationMutation.mutate()}
                    disabled={completeConsultationMutation.isPending}
                    className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-sm"
                  >
                    {completeConsultationMutation.isPending ? (
                      <span>Submitting to Backend...</span>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Confirm & Finalize Consultation</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
