import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { StatusBadge } from '../components/common/StatusBadge';
import { MetricCard } from '../components/common/MetricCard';
import { DiagnosticReferralItem } from '../api/contracts';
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
  TestTube2,
  Flame,
  Bell,
  Volume2,
  VolumeX,
  FileText,
  User,
  ShieldCheck,
  Check
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const LaboratoryPage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'PRIORITY' | 'ALL' | 'UNACKNOWLEDGED' | 'IN_SERVICE' | 'RESULTS_READY'>('PRIORITY');
  const [notification, setNotification] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Selected referral for results publication modal
  const [selectedForResults, setSelectedForResults] = useState<DiagnosticReferralItem | null>(null);
  const [resultsFindings, setResultsFindings] = useState(
    'Hemoglobin 13.8 g/dL, Platelets 220,000/mcL, WBC 7,200/mcL. Cardiac Troponin-I: 0.02 ng/mL (Normal/Negative). Verified by Hematology Core.'
  );

  const prevUnackStatCountRef = useRef(0);

  // Fetch complete laboratory workstation data
  const { data: labData, isLoading } = useQuery({
    queryKey: ['laboratoryWorkstation'],
    queryFn: () => api.getLaboratoryWorkstation(),
    refetchInterval: 3000,
  });

  const { data: counters = [] } = useQuery({
    queryKey: ['counters', 'DEP-LAB'],
    queryFn: () => api.getServiceCounters('DEP-LAB'),
    refetchInterval: 3000,
  });

  // Sound chime for incoming STAT diagnostic referrals
  const playStatChime = () => {
    if (!soundEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5
      osc.frequency.setValueAtTime(1174.66, audioCtx.currentTime + 0.15); // D6
      gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.4);
    } catch {
      // AudioContext unavailable in silent browser policies
    }
  };

  useEffect(() => {
    const currentUnackStat = labData?.metrics?.unacknowledgedStatCount || 0;
    if (currentUnackStat > prevUnackStatCountRef.current && prevUnackStatCountRef.current !== 0) {
      playStatChime();
      setNotification(`STAT ALERT: New emergency diagnostic referral received. Immediate clinical acknowledgement required.`);
    }
    prevUnackStatCountRef.current = currentUnackStat;
  }, [labData?.metrics?.unacknowledgedStatCount]);

  // Mutations
  const acknowledgeMutation = useMutation({
    mutationFn: (referralId: string) => api.acknowledgeLaboratoryReferral(referralId, 'Arun Nair (Phlebotomy Lead)'),
    onSuccess: () => {
      setNotification('Diagnostic referral acknowledged. Patient placed in active phlebotomy queue.');
      queryClient.invalidateQueries({ queryKey: ['laboratoryWorkstation'] });
      queryClient.invalidateQueries({ queryKey: ['queue'] });
    },
  });

  const startProcedureMutation = useMutation({
    mutationFn: (referralId: string) => api.startLaboratoryProcedure(referralId, 'Arun Nair'),
    onSuccess: () => {
      setNotification('Diagnostic procedure initiated. Phlebotomy station assigned.');
      queryClient.invalidateQueries({ queryKey: ['laboratoryWorkstation'] });
      queryClient.invalidateQueries({ queryKey: ['queue'] });
    },
  });

  const sampleCollectedMutation = useMutation({
    mutationFn: (visitId: string) => api.markSampleCollected(visitId),
    onSuccess: () => {
      setNotification('Sample collection completed. Specimen barcoded and loaded onto automated analyzer.');
      queryClient.invalidateQueries({ queryKey: ['laboratoryWorkstation'] });
      queryClient.invalidateQueries({ queryKey: ['queue'] });
    },
  });

  const publishResultsMutation = useMutation({
    mutationFn: (params: { visitId: string; summary: string }) => api.markResultsReady(params.visitId, params.summary),
    onSuccess: (res: any) => {
      setSelectedForResults(null);
      setNotification(`Diagnostic findings verified & transmitted. Patient returned to ${res.followUpDoctor || 'Referring Doctor'} for Consultation Round 2.`);
      queryClient.invalidateQueries({ queryKey: ['laboratoryWorkstation'] });
      queryClient.invalidateQueries({ queryKey: ['queue'] });
      queryClient.invalidateQueries({ queryKey: ['doctorQueue'] });
    },
  });

  const activeCountersCount = counters.filter((c) => c.isActive).length;
  const isCongested = activeCountersCount < 3;

  // Filter referrals based on active tab
  const getDisplayReferrals = (): DiagnosticReferralItem[] => {
    if (!labData) return [];
    switch (activeTab) {
      case 'PRIORITY':
        return [...(labData.statRequests || []), ...(labData.urgentRequests || [])];
      case 'UNACKNOWLEDGED':
        return labData.awaitingAcknowledgement || [];
      case 'IN_SERVICE':
        return labData.inService || [];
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
          <div className="flex items-center gap-2">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-clinical-navy flex items-center gap-2">
              <FlaskConical className="w-6 h-6 text-clinical-blue" />
              <span>Diagnostic Laboratory Workstation</span>
            </h1>
            <span className="px-2 py-0.5 bg-blue-100 text-clinical-blue text-[10px] font-bold rounded">
              Wing B • 1st Floor
            </span>
          </div>
          <p className="text-xs md:text-sm text-clinical-secondary mt-1">
            STAT & Urgent Diagnostic Queue, Phlebotomy Management & Automated Analyzer Interface
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`p-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              soundEnabled ? 'bg-slate-50 border-slate-300 text-slate-700' : 'bg-red-50 border-red-200 text-red-600'
            }`}
            title={soundEnabled ? 'STAT audible alerts enabled' : 'STAT audio muted'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-600" /> : <VolumeX className="w-4 h-4 text-red-500" />}
            <span className="hidden sm:inline">{soundEnabled ? 'Audio Chime ON' : 'Muted'}</span>
          </button>

          {isCongested ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-clinical-critical border border-red-200 text-xs font-semibold rounded-full shadow-xs">
              <span className="w-2 h-2 rounded-full bg-clinical-critical animate-ping" />
              <span>Phlebotomy Congestion</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-clinical-normal border border-emerald-200 text-xs font-semibold rounded-full shadow-xs">
              <CheckCircle2 className="w-4 h-4" />
              <span>3 Stations Active (Normal Flow)</span>
            </span>
          )}
        </div>
      </div>

      {/* Prominent STAT Priority Emergency Banner */}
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
                  Ordered by <strong>{unackStatList[0].referringDoctorName}</strong> • Clinical Rationale: {unackStatList[0].clinicalReason || 'Acute Emergency'}
                </p>
                {unackStatList[0].assistanceRequired !== 'NONE' && (
                  <span className="inline-block mt-1 text-[11px] bg-red-800 text-white px-2 py-0.5 rounded font-bold">
                    Assisted Transport: {unackStatList[0].assistanceRequired}
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={() => acknowledgeMutation.mutate(unackStatList[0].id)}
              disabled={acknowledgeMutation.isPending}
              className="shrink-0 px-4 py-2.5 bg-white text-red-700 hover:bg-red-50 text-xs font-extrabold rounded-lg shadow-md transition-all flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>{acknowledgeMutation.isPending ? 'Acknowledging...' : 'Acknowledge STAT Request Now'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Operational Notification Toast */}
      {notification && (
        <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl text-xs text-clinical-teal flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-clinical-teal shrink-0" />
            <span className="font-medium">{notification}</span>
          </div>
          <button onClick={() => setNotification(null)} className="font-bold underline text-xs">Dismiss</button>
        </div>
      )}

      {/* Laboratory Operational KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="STAT Emergency Orders"
          value={labData?.metrics?.totalStatCount || 0}
          subtext="Highest Priority Diagnostic Panel"
          icon={Flame}
          className={(labData?.metrics?.totalStatCount || 0) > 0 ? 'border-red-400 bg-red-50/20' : ''}
        />
        <MetricCard
          title="Urgent Diagnostic Orders"
          value={labData?.metrics?.urgentCount || 0}
          subtext="Expedited Turnaround Required"
          icon={AlertTriangle}
        />
        <MetricCard
          title="Active Phlebotomy Stations"
          value={`${activeCountersCount} / 3`}
          subtext={isCongested ? 'Simulation Recommended' : 'Optimal Queue Clearance'}
          icon={Layers}
          trend={isCongested ? { value: '-66% Wait if +2', isPositive: false } : undefined}
        />
        <MetricCard
          title="Avg Acknowledgement Time"
          value={`${labData?.metrics?.avgAcknowledgementSeconds || 35}s`}
          subtext="Hospital Target: < 60 seconds"
          icon={Clock}
        />
      </div>

      {/* Physical Phlebotomy Service Stations */}
      <div className="bg-clinical-white border border-clinical-border rounded-xl p-5 shadow-subtle">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-clinical-navy flex items-center gap-2">
            <Layers className="w-4 h-4 text-clinical-blue" />
            <span>Physical Phlebotomy Service Desks</span>
          </h3>
          <span className="text-xs text-clinical-secondary">
            Equipped with Automated Hematology Vacutainer Barcode Scanners
          </span>
        </div>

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
                  <StatusBadge status={c.isActive ? 'NORMAL' : 'UNAVAILABLE'} label={c.isActive ? 'Station Active' : 'Standby'} size="sm" />
                </div>
                <h4 className="font-bold text-clinical-navy mt-2">{c.counterName}</h4>
                <span className="text-clinical-secondary text-[11px] block mt-0.5">{c.serviceType}</span>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                <span className="text-clinical-secondary">
                  Technician: <strong>{c.assignedStaffName || 'Arun Nair'}</strong>
                </span>
                <span className="text-emerald-700 font-medium">
                  {c.hasEquipment ? 'Reagents Loaded' : 'Maintenance'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Diagnostic Queue Interface */}
      <div className="bg-clinical-white border border-clinical-border rounded-xl shadow-subtle overflow-hidden">
        {/* Navigation Tabs */}
        <div className="border-b border-clinical-border px-5 pt-3 flex flex-wrap gap-2">
          {[
            { id: 'PRIORITY', label: 'STAT & Urgent Orders', count: (labData?.metrics?.totalStatCount || 0) + (labData?.metrics?.urgentCount || 0), alert: Boolean((labData?.metrics?.totalStatCount || 0) > 0) },
            { id: 'UNACKNOWLEDGED', label: 'Awaiting Acknowledgement', count: labData?.metrics?.unacknowledgedStatCount || 0, alert: Boolean((labData?.metrics?.unacknowledgedStatCount || 0) > 0) },
            { id: 'IN_SERVICE', label: 'Active Procedures', count: labData?.metrics?.activeProceduresCount || 0 },
            { id: 'RESULTS_READY', label: 'Results Ready & Transmitted', count: labData?.metrics?.resultsReadyCount || 0 },
            { id: 'ALL', label: 'All Diagnostic Referrals', count: labData?.referrals?.length || 0 },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`pb-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all ${
                activeTab === tab.id
                  ? 'border-clinical-blue text-clinical-blue'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                tab.alert
                  ? 'bg-red-100 text-red-700 font-bold'
                  : activeTab === tab.id ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'
              }`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Referrals List Table / Cards */}
        <div className="p-5">
          {displayReferrals.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <FlaskConical className="w-12 h-12 mx-auto mb-2 opacity-30" />
              <p className="text-sm font-semibold text-slate-600">No diagnostic referrals in this section</p>
              <p className="text-xs text-slate-400 mt-1">Laboratory queue is fully caught up with no pending backlogs.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {displayReferrals.map((ref) => {
                const isStat = ref.priority === 'STAT';
                const isUrgent = ref.priority === 'URGENT';

                return (
                  <div
                    key={ref.id}
                    className={`p-4 rounded-xl border text-xs transition-all shadow-xs ${
                      isStat
                        ? 'border-red-300 bg-red-50/30 ring-1 ring-red-200'
                        : isUrgent ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className={`font-mono font-extrabold px-2 py-0.5 rounded text-xs ${
                            isStat
                              ? 'bg-red-600 text-white'
                              : isUrgent ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-800'
                          }`}>
                            {ref.token}
                          </span>
                          <span className="font-bold text-clinical-navy text-sm">
                            {ref.patientName} ({ref.patientAge}y, {ref.patientGender})
                          </span>
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded uppercase tracking-wide ${
                            isStat
                              ? 'bg-red-100 text-red-800 border border-red-300'
                              : isUrgent ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-blue-50 text-blue-800'
                          }`}>
                            {ref.priority} Priority
                          </span>
                          <StatusBadge status={ref.status as any} size="sm" />
                        </div>

                        <div className="text-slate-700 font-semibold pt-0.5">
                          Ordered Test: <strong className="text-clinical-navy">{ref.requestedService}</strong>
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-500 text-[11px]">
                          <span>Referring Doctor: <strong className="text-slate-700">{ref.referringDoctorName}</strong></span>
                          {ref.followUpDoctorName && (
                            <span>Follow-Up: <strong className="text-slate-700">{ref.followUpDoctorName}</strong></span>
                          )}
                          <span>Referred: <strong className="text-slate-700">{ref.referredAt ? new Date(ref.referredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}</strong></span>
                          {ref.acknowledgedAt && (
                            <span className="text-emerald-700">Acknowledged: <strong>{new Date(ref.acknowledgedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} by {ref.acknowledgedBy}</strong></span>
                          )}
                        </div>

                        {ref.clinicalReason && (
                          <div className="p-2 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-700 mt-1">
                            <span className="font-bold text-slate-800">Clinical Rationale: </span>
                            {ref.clinicalReason}
                            {ref.clinicalInstructions && (
                              <span className="block mt-0.5 text-clinical-blue font-medium">
                                Directives: {ref.clinicalInstructions}
                              </span>
                            )}
                          </div>
                        )}

                        {ref.assistanceRequired !== 'NONE' && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-purple-50 text-purple-800 border border-purple-200 rounded text-[11px] font-bold">
                            <span>Assisted Transport En Route: {ref.assistanceRequired}</span>
                          </div>
                        )}

                        {ref.resultsSummary && (
                          <div className="p-2 bg-emerald-50 border border-emerald-200 rounded text-[11px] text-emerald-900 mt-1">
                            <span className="font-bold">Verified Findings: </span>
                            {ref.resultsSummary}
                          </div>
                        )}
                      </div>

                      {/* Action Pipeline Buttons */}
                      <div className="flex flex-wrap lg:flex-col gap-2 shrink-0">
                        {ref.status === 'REQUESTED' && (
                          <button
                            onClick={() => acknowledgeMutation.mutate(ref.id)}
                            disabled={acknowledgeMutation.isPending}
                            className={`px-3.5 py-2 text-white font-bold rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-all ${
                              isStat ? 'bg-red-600 hover:bg-red-700 animate-bounce' : 'bg-clinical-blue hover:bg-blue-700'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Acknowledge Order</span>
                          </button>
                        )}

                        {ref.status === 'ACKNOWLEDGED' && (
                          <button
                            onClick={() => startProcedureMutation.mutate(ref.id)}
                            disabled={startProcedureMutation.isPending}
                            className="px-3.5 py-2 bg-clinical-blue hover:bg-blue-700 text-white font-bold rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-all"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Start Procedure</span>
                          </button>
                        )}

                        {ref.status === 'IN_SERVICE' && (
                          <>
                            <button
                              onClick={() => sampleCollectedMutation.mutate(ref.visitId)}
                              disabled={sampleCollectedMutation.isPending}
                              className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-semibold rounded-lg shadow-xs flex items-center justify-center gap-1.5 transition-all text-xs"
                            >
                              <TestTube2 className="w-3.5 h-3.5" />
                              <span>Sample Collected</span>
                            </button>

                            <button
                              onClick={() => setSelectedForResults(ref)}
                              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-all text-xs"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Verify & Publish Results</span>
                            </button>
                          </>
                        )}

                        {ref.status === 'SAMPLE_COLLECTED' && (
                          <button
                            onClick={() => setSelectedForResults(ref)}
                            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-all text-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Verify & Publish Results</span>
                          </button>
                        )}

                        {ref.status === 'RESULTS_READY' && (
                          <div className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-center font-bold text-[11px] flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Transmitted to Doctor</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Results Verification & Publication Modal */}
      {selectedForResults && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b">
              <div>
                <h3 className="text-base font-bold text-clinical-navy flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>Verify & Transmit Diagnostic Results</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Patient: <strong>{selectedForResults.patientName}</strong> ({selectedForResults.token}) • Test: <strong>{selectedForResults.requestedService}</strong>
                </p>
              </div>
              <button
                onClick={() => setSelectedForResults(null)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold"
              >
                ×
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Referring Doctor:</span>
                  <span className="font-bold text-slate-800">{selectedForResults.referringDoctorName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Diagnostic Priority:</span>
                  <span className={`font-bold ${selectedForResults.priority === 'STAT' ? 'text-red-700' : 'text-slate-800'}`}>
                    {selectedForResults.priority}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Clinical Directives:</span>
                  <span className="font-semibold text-slate-800">{selectedForResults.clinicalInstructions || 'Standard report review'}</span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  Verified Clinical Laboratory Findings & Analyzers Output *
                </label>
                <textarea
                  rows={4}
                  value={resultsFindings}
                  onChange={(e) => setResultsFindings(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-mono text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-xl text-emerald-800 text-[11px]">
                <strong>Automatic Clinical Handshake:</strong> Submitting verified results immediately notifies {selectedForResults.referringDoctorName} and places {selectedForResults.patientName} in Consultation Round 2 follow-up queue.
              </div>
            </div>

            <div className="pt-2 flex gap-3">
              <button
                type="button"
                onClick={() => setSelectedForResults(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => publishResultsMutation.mutate({ visitId: selectedForResults.visitId, summary: resultsFindings })}
                disabled={publishResultsMutation.isPending}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-sm"
              >
                {publishResultsMutation.isPending ? 'Publishing...' : 'Publish & Transmit Results →'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
