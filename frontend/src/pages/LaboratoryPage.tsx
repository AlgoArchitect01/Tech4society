import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { StatusBadge } from '../components/common/StatusBadge';
import { MetricCard } from '../components/common/MetricCard';
import { DiagnosticReferralItem } from '../api/contracts';
import { useAuth } from '../context/AuthContext';
import { 
  FlaskConical, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  UserCheck, 
  Layers,
  TestTube2,
  Flame,
  Volume2,
  VolumeX,
  FileText,
  Check,
  PhoneCall,
  Upload,
  XCircle
} from 'lucide-react';

export const LaboratoryPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<'PRIORITY' | 'ALL' | 'UNACKNOWLEDGED' | 'IN_SERVICE' | 'RESULTS_READY'>('PRIORITY');
  const [notification, setNotification] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Selected referral or single test order for results publication
  const [selectedForResults, setSelectedForResults] = useState<DiagnosticReferralItem | null>(null);
  const [resultsFindings, setResultsFindings] = useState(
    'Verified synthetic lab findings within documented analyzer protocol.'
  );
  const [selectedOrderForEdit, setSelectedOrderForEdit] = useState<any | null>(null);
  const [orderResultVal, setOrderResultVal] = useState('');
  const [orderUnit, setOrderUnit] = useState('mg/dL');
  const [orderRefRange, setOrderRefRange] = useState('');
  const [orderNotes, setOrderNotes] = useState('');

  const prevUnackStatCountRef = useRef(0);

  const { data: labData } = useQuery({
    queryKey: ['laboratoryWorkstation'],
    queryFn: () => api.getLaboratoryWorkstation(),
    refetchInterval: 3000,
  });

  const { data: counters = [] } = useQuery({
    queryKey: ['counters', 'DEP-LAB'],
    queryFn: () => api.getServiceCounters('DEP-LAB'),
    refetchInterval: 3000,
  });

  const employeeName = labData?.myEmployee?.name || user?.name || 'Lab Technician';
  const employeeDept = labData?.myEmployee?.departmentName || 'Diagnostic Laboratory';
  const employeeStatus = labData?.myEmployee?.dutyStatus || 'AVAILABLE';

  const playStatChime = () => {
    if (!soundEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime);
      osc.frequency.setValueAtTime(1174.66, audioCtx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.4);
    } catch {
      // AudioContext unavailable
    }
  };

  useEffect(() => {
    const currentUnackStat = labData?.metrics?.unacknowledgedStatCount || 0;
    if (currentUnackStat > prevUnackStatCountRef.current && prevUnackStatCountRef.current !== 0) {
      playStatChime();
      setNotification('STAT ALERT: New emergency diagnostic referral received. Immediate clinical acknowledgement required.');
    }
    prevUnackStatCountRef.current = currentUnackStat;
  }, [labData?.metrics?.unacknowledgedStatCount]);

  const invalidateLab = () => {
    setErrorBanner(null);
    queryClient.invalidateQueries({ queryKey: ['laboratoryWorkstation'] });
    queryClient.invalidateQueries({ queryKey: ['queue'] });
    queryClient.invalidateQueries({ queryKey: ['doctorQueue'] });
    queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
    queryClient.invalidateQueries({ queryKey: ['hospitalKPIs'] });
  };

  const acknowledgeMutation = useMutation({
    mutationFn: (referralId: string) => api.acknowledgeLaboratoryReferral(referralId, employeeName),
    onSuccess: () => {
      setNotification('Diagnostic referral acknowledged.');
      invalidateLab();
    },
    onError: (err: any) => setErrorBanner(err?.message || 'Unable to acknowledge referral.'),
  });

  const checkInMutation = useMutation({
    mutationFn: (visitId: string) => api.laboratoryCheckIn(visitId),
    onSuccess: () => {
      setNotification('Patient checked in at Diagnostic Lab desk.');
      invalidateLab();
    },
    onError: (err: any) => setErrorBanner(err?.message || 'Unable to check in patient.'),
  });

  const callMutation = useMutation({
    mutationFn: (queueEntryId: string) => api.callPatient(queueEntryId),
    onSuccess: () => {
      setNotification('Patient called to Lab station.');
      invalidateLab();
    },
    onError: (err: any) => setErrorBanner(err?.message || 'Unable to call lab patient.'),
  });

  const startProcedureMutation = useMutation({
    mutationFn: (referralId: string) => api.startLaboratoryProcedure(referralId, employeeName),
    onSuccess: () => {
      setNotification('Diagnostic procedure initiated.');
      invalidateLab();
    },
    onError: (err: any) => setErrorBanner(err?.message || 'Unable to start procedure.'),
  });

  const sampleCollectedMutation = useMutation({
    mutationFn: (visitId: string) => api.markSampleCollected(visitId),
    onSuccess: () => {
      setNotification('Sample collection recorded. Diagnostic report processing underway.');
      invalidateLab();
    },
    onError: (err: any) => setErrorBanner(err?.message || 'Unable to record sample collection.'),
  });

  const orderTransitionMutation = useMutation({
    mutationFn: (p: { orderId: string; payload: any }) => api.transitionDiagnosticOrder(p.orderId, p.payload),
    onSuccess: () => {
      setSelectedOrderForEdit(null);
      setNotification('Diagnostic test order updated.');
      invalidateLab();
    },
    onError: (err: any) => setErrorBanner(err?.message || 'Unable to update diagnostic test order.'),
  });

  const uploadReportMutation = useMutation({
    mutationFn: (p: { orderId: string; file: File }) => api.uploadDiagnosticReport(p.orderId, p.file),
    onSuccess: () => {
      setNotification('Synthetic diagnostic report file uploaded securely.');
      invalidateLab();
    },
    onError: (err: any) => setErrorBanner(err?.message || 'Report upload failed.'),
  });

  const finalizeReferralMutation = useMutation({
    mutationFn: (referralId: string) => api.finalizeLaboratoryReferral(referralId),
    onSuccess: (res: any) => {
      setNotification(`All test reports finalized and transmitted to ${res.followUpDoctor || 'Referring Doctor'} (${res.roomNumber || 'Clinic'}).`);
      invalidateLab();
    },
    onError: (err: any) => setErrorBanner(err?.message || 'Cannot finalize referral while unresolved diagnostic tests remain.'),
  });

  const publishResultsMutation = useMutation({
    mutationFn: (params: { visitId: string; summary: string }) => api.markResultsReady(params.visitId, params.summary),
    onSuccess: (res: any) => {
      setSelectedForResults(null);
      setNotification(`Diagnostic findings verified & transmitted. Patient queued with ${res.followUpDoctor || 'Referring Doctor'} for Round 2 Review.`);
      invalidateLab();
    },
    onError: (err: any) => setErrorBanner(err?.message || 'Unable to publish diagnostic results.'),
  });

  const activeCountersCount = counters.filter((c) => c.isActive).length;
  const isCongested = activeCountersCount < 3;

  const getDisplayReferrals = (): DiagnosticReferralItem[] => {
    if (!labData) return [];
    switch (activeTab) {
      case 'PRIORITY':
        return [...(labData.statRequests || []), ...(labData.urgentRequests || [])];
      case 'UNACKNOWLEDGED':
        return labData.awaitingAcknowledgement || [];
      case 'IN_SERVICE':
        return [...(labData.inService || []), ...(labData.resultsPending || [])];
      case 'RESULTS_READY':
        return labData.resultsReady || [];
      case 'ALL':
      default:
        return labData.referrals || [];
    }
  };

  const displayReferrals = getDisplayReferrals();
  const unackStatList = labData?.statRequests?.filter((r) => !r.acknowledgedAt) || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-clinical-navy flex items-center gap-2">
              <FlaskConical className="w-6 h-6 text-clinical-blue" />
              <span>Diagnostic Laboratory Workstation</span>
            </h1>
            <span className="px-2 py-0.5 bg-blue-100 text-clinical-blue text-[10px] font-bold rounded">
              {employeeName} • {employeeStatus}
            </span>
          </div>
          <p className="text-xs md:text-sm text-clinical-secondary mt-1">
            {employeeDept} • Multi-Test Diagnostic Orders, Specimen Collection, Synthetic Report Upload & Doctor Handshake
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`p-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              soundEnabled ? 'bg-slate-50 border-slate-300 text-slate-700' : 'bg-red-50 border-red-200 text-red-600'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-600" /> : <VolumeX className="w-4 h-4 text-red-500" />}
            <span className="hidden sm:inline">{soundEnabled ? 'Audio Chime ON' : 'Muted'}</span>
          </button>

          <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full border ${
            isCongested ? 'bg-red-50 text-clinical-critical border-red-200' : 'bg-emerald-50 text-clinical-normal border-emerald-200'
          }`}>
            <span>{activeCountersCount}/3 Stations Active</span>
          </span>
        </div>
      </div>

      {/* Urgent/Error Alerts */}
      {errorBanner && (
        <div className="p-3 bg-red-50 border border-red-300 rounded-xl text-xs text-red-900 flex items-center justify-between">
          <span>{errorBanner}</span>
          <button onClick={() => setErrorBanner(null)} className="font-bold underline">Dismiss</button>
        </div>
      )}

      {unackStatList.length > 0 && (
        <div className="bg-red-600 text-white rounded-xl p-4 shadow-lg border-2 border-red-700 animate-pulse">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <Flame className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-white text-red-700 text-[10px] font-extrabold uppercase tracking-wider rounded">
                    STAT Critical Priority
                  </span>
                  <span className="text-xs font-bold text-red-100">
                    {unackStatList.length} Emergency Order(s) Awaiting Acknowledgement
                  </span>
                </div>
                <h3 className="text-sm md:text-base font-extrabold mt-0.5">
                  {unackStatList[0].patientName} (Token: {unackStatList[0].token}) — {unackStatList[0].requestedService}
                </h3>
                <p className="text-xs text-red-100 mt-0.5">
                  Ordered by <strong>{unackStatList[0].referringDoctorName}</strong> • Rationale: {unackStatList[0].clinicalReason || 'Acute Emergency'}
                </p>
              </div>
            </div>

            <button
              onClick={() => acknowledgeMutation.mutate(unackStatList[0].id)}
              disabled={acknowledgeMutation.isPending}
              className="shrink-0 px-4 py-2.5 bg-white text-red-700 hover:bg-red-50 text-xs font-extrabold rounded-lg shadow-md flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>Acknowledge STAT Request Now</span>
            </button>
          </div>
        </div>
      )}

      {notification && (
        <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl text-xs text-clinical-teal flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="font-medium">{notification}</span>
          </div>
          <button onClick={() => setNotification(null)} className="font-bold underline text-xs">Dismiss</button>
        </div>
      )}

      {/* Operational KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <MetricCard title="Waiting" value={String(labData?.metrics?.waitingCount ?? 0)} subtext="Lab queue" icon={Clock} />
        <MetricCard title="Called" value={String(labData?.metrics?.calledCount ?? 0)} subtext="En route to desk" icon={PhoneCall} />
        <MetricCard title="Active / Samples" value={String((labData?.metrics?.activeProceduresCount ?? 0) + (labData?.metrics?.samplesCollectedCount ?? 0))} subtext="In procedure" icon={TestTube2} />
        <MetricCard title="Reports Pending" value={String(labData?.metrics?.reportsPendingCount ?? 0)} subtext="Processing run" icon={Layers} />
        <MetricCard title="Results Ready" value={String(labData?.metrics?.resultsReadyCount ?? 0)} subtext="Sent to doctors" icon={CheckCircle2} />
        <MetricCard title="Completed Total" value={String(labData?.metrics?.completedCount ?? 0)} subtext={`STAT: ${labData?.metrics?.totalStatCount ?? 0}`} icon={Flame} />
      </div>

      {/* Main Diagnostic Queue Interface */}
      <div className="bg-clinical-white border border-clinical-border rounded-xl shadow-subtle overflow-hidden">
        <div className="border-b border-clinical-border px-5 pt-3 flex flex-wrap gap-2">
          {[
            { id: 'ALL', label: 'All Diagnostic Referrals', count: labData?.referrals?.length || 0 },
            { id: 'PRIORITY', label: 'STAT & Urgent Orders', count: (labData?.metrics?.totalStatCount || 0) + (labData?.metrics?.urgentCount || 0), alert: Boolean((labData?.metrics?.totalStatCount || 0) > 0) },
            { id: 'UNACKNOWLEDGED', label: 'Awaiting Acknowledgement', count: labData?.metrics?.unacknowledgedTotalCount ?? (labData?.awaitingAcknowledgement?.length || 0) },
            { id: 'IN_SERVICE', label: 'In Service & Processing', count: (labData?.metrics?.activeProceduresCount || 0) + (labData?.metrics?.reportsPendingCount || 0) },
            { id: 'RESULTS_READY', label: 'Results Ready & Completed', count: labData?.metrics?.resultsReadyCount || 0 },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`pb-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all ${
                activeTab === tab.id ? 'border-clinical-blue text-clinical-blue' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`text-[10px] px-1.5 rounded-full font-mono ${tab.alert ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'}`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="p-5">
          {displayReferrals.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <FlaskConical className="w-12 h-12 mx-auto mb-2 opacity-30" />
              <p className="text-sm font-semibold text-slate-600">No diagnostic referrals in this section</p>
            </div>
          ) : (
            <div className="space-y-4">
              {displayReferrals.map((ref) => {
                const isStat = ref.priority === 'STAT';
                const isUrgent = ref.priority === 'URGENT';
                const testOrders = ref.testOrders || [];
                const isFinished = ['RESULTS_READY', 'REVIEWED'].includes(ref.status);

                return (
                  <div
                    key={ref.id}
                    className={`p-4 rounded-xl border text-xs transition-all space-y-3 ${
                      isStat ? 'border-red-300 bg-red-50/20' : isUrgent ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`font-mono font-extrabold px-2 py-0.5 rounded text-xs ${
                            isStat ? 'bg-red-600 text-white' : isUrgent ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-800'
                          }`}>
                            {ref.token}
                          </span>
                          <span className="font-bold text-clinical-navy text-sm">
                            {ref.patientName} ({ref.patientAge}y, {ref.patientGender})
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {ref.patientId} • {ref.visitId}
                          </span>
                          <StatusBadge status={ref.status} size="sm" />
                          {ref.queueStatus && <StatusBadge status={ref.queueStatus} size="sm" />}
                        </div>

                        <div className="text-slate-700 font-semibold">
                          Ordered Tests: <strong className="text-clinical-navy">{ref.requestedService}</strong>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-500 text-[11px]">
                          <span>Referring Doctor: <strong className="text-slate-700">{ref.referringDoctorName}</strong> ({ref.referringDepartmentName || 'OPD'})</span>
                          <span>Follow-Up Doctor: <strong className="text-slate-700">{ref.followUpDoctorName || ref.referringDoctorName}</strong></span>
                          {ref.acknowledgedBy && (
                            <span className="text-emerald-700">Ack by: <strong>{ref.acknowledgedBy}</strong></span>
                          )}
                        </div>
                        {ref.clinicalInstructions && (
                          <div className="text-[11px] text-clinical-blue bg-blue-50/50 border border-blue-100 px-2.5 py-1 rounded">
                            Directives: {ref.clinicalInstructions}
                          </div>
                        )}
                      </div>

                      {/* Workflow Transition Action Buttons */}
                      <div className="flex flex-wrap gap-1.5 shrink-0">
                        {!ref.acknowledgedAt && !isFinished && (
                          <button
                            onClick={() => acknowledgeMutation.mutate(ref.id)}
                            disabled={acknowledgeMutation.isPending}
                            className="px-3 py-1.5 bg-clinical-blue text-white font-bold rounded-lg hover:bg-blue-700 flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Acknowledge</span>
                          </button>
                        )}
                        {!isFinished && (
                          <button
                            onClick={() => checkInMutation.mutate(ref.visitId)}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg"
                          >
                            Check-In
                          </button>
                        )}
                        {ref.queueEntryId && ref.queueStatus === 'WAITING' && !isFinished && (
                          <button
                            onClick={() => callMutation.mutate(ref.queueEntryId!)}
                            className="px-3 py-1.5 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 flex items-center gap-1"
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                            <span>Call Patient</span>
                          </button>
                        )}
                        {!['IN_SERVICE', 'SAMPLE_COLLECTED', 'RESULTS_READY', 'REVIEWED'].includes(ref.status) && (
                          <button
                            onClick={() => startProcedureMutation.mutate(ref.id)}
                            className="px-3 py-1.5 bg-clinical-teal text-white font-bold rounded-lg hover:bg-teal-700 flex items-center gap-1"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Start Procedure</span>
                          </button>
                        )}
                        {['ACKNOWLEDGED', 'IN_SERVICE', 'REQUESTED', 'WAITING'].includes(ref.status) && (
                          <button
                            onClick={() => sampleCollectedMutation.mutate(ref.visitId)}
                            className="px-3 py-1.5 bg-amber-500 text-white font-bold rounded-lg hover:bg-amber-600 flex items-center gap-1"
                          >
                            <TestTube2 className="w-3.5 h-3.5" />
                            <span>Mark Sample Collected</span>
                          </button>
                        )}
                        {!isFinished && testOrders.length === 0 && (
                          <button
                            onClick={() => setSelectedForResults(ref)}
                            className="px-3 py-1.5 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Finalize & Notify Doctor</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Granular Per-Test Orders Table */}
                    {testOrders.length > 0 && (
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-clinical-navy">
                            Individual Diagnostic Tests ({testOrders.filter((o: any) => o.status === 'RESULTS_READY').length}/{testOrders.filter((o: any) => o.status !== 'CANCELLED').length} Finalized)
                          </span>
                          {!isFinished && (
                            <button
                              onClick={() => finalizeReferralMutation.mutate(ref.id)}
                              disabled={finalizeReferralMutation.isPending}
                              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded text-[11px] flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Finalize Lab Stage & Notify Doctor</span>
                            </button>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          {testOrders.map((ord: any) => (
                            <div key={ord.id} className="bg-white p-2.5 rounded border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-clinical-navy">{ord.testName}</span>
                                  <StatusBadge status={ord.status} size="sm" />
                                  {ord.reportId && <span className="font-mono text-[10px] text-slate-400">{ord.reportId}</span>}
                                </div>
                                {ord.resultValue && (
                                  <div className="text-[11px] text-emerald-800 mt-0.5">
                                    Result: <strong>{ord.resultValue} {ord.unit || ''}</strong> {ord.referenceRange ? `(Ref: ${ord.referenceRange})` : ''} • {ord.findingsNotes}
                                  </div>
                                )}
                                {ord.reportFilename && (
                                  <div className="text-[10px] text-clinical-blue mt-0.5">
                                    Attached Report: <strong>{ord.reportFilename}</strong>
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {ord.status !== 'RESULTS_READY' && ord.status !== 'CANCELLED' && (
                                  <>
                                    <button
                                      onClick={() => orderTransitionMutation.mutate({ orderId: ord.id, payload: { action: 'START_PROCESSING' } })}
                                      className="px-2 py-1 bg-amber-50 border border-amber-200 text-amber-800 rounded text-[10px] font-bold hover:bg-amber-100"
                                    >
                                      Start Processing
                                    </button>
                                    <button
                                      onClick={() => {
                                        setSelectedOrderForEdit(ord);
                                        setOrderResultVal(ord.resultValue || '');
                                        setOrderUnit(ord.unit || 'mg/dL');
                                        setOrderRefRange(ord.referenceRange || '');
                                        setOrderNotes(ord.findingsNotes || '');
                                      }}
                                      className="px-2 py-1 bg-clinical-blue text-white rounded text-[10px] font-bold hover:bg-blue-700"
                                    >
                                      Enter & Finalize Results
                                    </button>
                                    <label className="px-2 py-1 bg-slate-100 border border-slate-300 text-slate-700 rounded text-[10px] font-bold hover:bg-slate-200 cursor-pointer flex items-center gap-1">
                                      <Upload className="w-3 h-3" />
                                      <span>Upload Report</span>
                                      <input
                                        type="file"
                                        accept=".pdf,.txt,.csv,.png,.jpg,.jpeg"
                                        className="hidden"
                                        onChange={(e) => {
                                          const f = e.target.files?.[0];
                                          if (f) uploadReportMutation.mutate({ orderId: ord.id, file: f });
                                        }}
                                      />
                                    </label>
                                    <button
                                      onClick={() => orderTransitionMutation.mutate({ orderId: ord.id, payload: { action: 'CANCEL', reason: 'Cancelled by lab technician' } })}
                                      className="px-2 py-1 bg-red-50 border border-red-200 text-red-700 rounded text-[10px] font-bold hover:bg-red-100 flex items-center gap-0.5"
                                    >
                                      <XCircle className="w-3 h-3" />
                                      <span>Cancel</span>
                                    </button>
                                  </>
                                )}
                                {ord.reportDownloadUrl && (
                                  <a
                                    href={ord.reportDownloadUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="px-2 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded text-[10px] font-bold hover:bg-emerald-100 flex items-center gap-1"
                                  >
                                    <FileText className="w-3 h-3" />
                                    <span>View Report</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Individual Test Result Entry & Finalization Modal */}
      {selectedOrderForEdit && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b">
              <h3 className="text-sm font-bold text-clinical-navy">
                Enter & Finalize Results: {selectedOrderForEdit.testName}
              </h3>
              <button onClick={() => setSelectedOrderForEdit(null)} className="font-bold text-slate-500">×</button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Result Value *</label>
                <input
                  type="text"
                  value={orderResultVal}
                  onChange={(e) => setOrderResultVal(e.target.value)}
                  placeholder="e.g. 13.8"
                  className="w-full p-2 border rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Unit</label>
                <input
                  type="text"
                  value={orderUnit}
                  onChange={(e) => setOrderUnit(e.target.value)}
                  placeholder="g/dL"
                  className="w-full p-2 border rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Reference Range</label>
              <input
                type="text"
                value={orderRefRange}
                onChange={(e) => setOrderRefRange(e.target.value)}
                placeholder="e.g. 12.0 - 16.0 g/dL"
                className="w-full p-2 border rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Authorized Lab Findings / Notes *</label>
              <textarea
                rows={3}
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="Enter synthetic diagnostic findings..."
                className="w-full p-2 border rounded-lg"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedOrderForEdit(null)}
                className="flex-1 py-2 bg-slate-100 rounded-lg font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => orderTransitionMutation.mutate({
                  orderId: selectedOrderForEdit.id,
                  payload: {
                    action: 'FINALIZE_REPORT',
                    resultValue: orderResultVal,
                    unit: orderUnit,
                    referenceRange: orderRefRange,
                    findingsNotes: orderNotes,
                  }
                })}
                disabled={orderTransitionMutation.isPending}
                className="flex-1 py-2 bg-emerald-600 text-white rounded-lg font-bold"
              >
                {orderTransitionMutation.isPending ? 'Saving...' : 'Finalize Test Report'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Legacy Single-Referral Results Publication Modal */}
      {selectedForResults && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <h3 className="text-base font-bold text-clinical-navy">Verify & Transmit Diagnostic Results</h3>
              <button onClick={() => setSelectedForResults(null)} className="font-bold text-slate-600">×</button>
            </div>
            <textarea
              rows={4}
              value={resultsFindings}
              onChange={(e) => setResultsFindings(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-mono text-xs"
            />
            <div className="flex gap-3">
              <button onClick={() => setSelectedForResults(null)} className="flex-1 py-2 bg-slate-100 rounded-xl font-bold text-xs">Cancel</button>
              <button
                onClick={() => publishResultsMutation.mutate({ visitId: selectedForResults.visitId, summary: resultsFindings })}
                disabled={publishResultsMutation.isPending}
                className="flex-1 py-2 bg-emerald-600 text-white rounded-xl font-bold text-xs"
              >
                Publish & Notify Doctor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
