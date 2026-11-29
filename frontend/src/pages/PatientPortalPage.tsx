import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { StatusBadge } from '../components/common/StatusBadge';
import { DepartmentSymbol } from '../components/common/DepartmentSymbol';
import { VoiceAssistantCard } from '../components/common/VoiceAssistantCard';
import { SectionAudioButton } from '../components/common/SectionAudioButton';
import { DischargeSummaryModal } from '../components/hospital/DischargeSummaryModal';
import { IndoorNavigationModal } from '../components/hospital/IndoorNavigationModal';
import { PatientFeedbackModal } from '../components/hospital/PatientFeedbackModal';
import { useLanguage, SupportedLanguage } from '../i18n/LanguageContext';
import { useVoice } from '../context/VoiceContext';
import { getSectionNarration } from '../utils/speechAssistant';
import { 
  Clock, 
  MapPin, 
  User, 
  Bell, 
  CheckCircle2, 
  AlertCircle, 
  ArrowRight, 
  Activity, 
  RefreshCw,
  FileText,
  HandHelping,
  Volume2,
  Check,
  Building2,
  Sparkles,
  Headphones,
  Compass,
  Star,
  Heart,
  Share2,
  Copy
} from 'lucide-react';

export const PatientPortalPage: React.FC = () => {
  const { accessToken = 'demo-access-token' } = useParams<{ accessToken: string }>();
  const queryClient = useQueryClient();
  const { t, language, setLanguage, isEasyMode } = useLanguage();
  const { currentSectionId, startGuidedTour, stopGuidedTour, isGuidedMode } = useVoice();
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [showNavModal, setShowNavModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showCaregiverModal, setShowCaregiverModal] = useState(false);
  const [caregiverName, setCaregiverName] = useState('Ananya Sharma');
  const [caregiverPhone, setCaregiverPhone] = useState('+91 98765 11223');
  const [caregiverRel, setCaregiverRel] = useState('SPOUSE');
  const [caregiverPortalUrl, setCaregiverPortalUrl] = useState<string | null>(null);
  const [assistanceRequestedLocal, setAssistanceRequestedLocal] = useState(false);

  // Poll patient portal data every 4 seconds for live queue updates
  const { data: portalData, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['patientPortal', accessToken],
    queryFn: () => api.getPatientPortalData(accessToken),
    refetchInterval: 4000,
  });

  // Automatically align display language with backend record on initial fetch
  useEffect(() => {
    if (portalData?.preferredLanguage && portalData.preferredLanguage !== language) {
      if (['en', 'hi', 'pa', 'mr', 'or', 'te', 'bn'].includes(portalData.preferredLanguage)) {
        setLanguage(portalData.preferredLanguage as any);
      }
    }
    if (portalData?.navigationAssistanceRequested) {
      setAssistanceRequestedLocal(true);
    }
  }, [portalData?.preferredLanguage, portalData?.navigationAssistanceRequested]);

  // Request Staff Navigation Assistance Mutation
  const assistanceMutation = useMutation({
    mutationFn: () =>
      api.updatePatientPreferences(accessToken, {
        navigationAssistanceRequested: true,
        assistancePreference: 'STAFF_ESCORT',
      }),
    onSuccess: () => {
      setAssistanceRequestedLocal(true);
      queryClient.invalidateQueries({ queryKey: ['patientPortal', accessToken] });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-44 bg-clinical-white rounded-xl border border-clinical-border p-6" />
        <div className="h-32 bg-clinical-white rounded-xl border border-clinical-border p-6" />
        <div className="h-48 bg-clinical-white rounded-xl border border-clinical-border p-6" />
      </div>
    );
  }

  if (isError || !portalData) {
    return (
      <div className="bg-clinical-white border border-red-200 rounded-xl p-6 text-center shadow-subtle">
        <AlertCircle className="w-10 h-10 text-clinical-critical mx-auto mb-2" />
        <h3 className="text-base font-bold text-clinical-navy">Visit Record Unavailable</h3>
        <p className="text-xs text-clinical-secondary mt-1">
          Unable to synchronize with hospital queue server. Please check your token or ask reception.
        </p>
        <button 
          onClick={() => refetch()}
          className="mt-4 px-4 py-2 bg-clinical-blue text-clinical-white rounded-md text-xs font-semibold"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  const isCalled = portalData.status === 'CALLED';
  const isCompleted = portalData.visitStatus === 'COMPLETED' || portalData.status === 'COMPLETED';
  const currentDeptCode = portalData.currentDepartmentCode || 'GM';
  const roomOrCounter = portalData.roomOrCounter || portalData.nextDestination?.roomOrCounter || 'Room 103';

  // Compute dynamic stage completion over actual required stages (omitting NOT_REQUIRED / CANCELLED)
  const requiredStages = (portalData.journeyTimeline || []).filter(
    (s) => !['NOT_REQUIRED', 'CANCELLED', 'SKIPPED'].includes(s.status)
  );
  const completedRequiredCount = requiredStages.filter((s) => s.status === 'COMPLETED').length;
  const progressPercent = requiredStages.length > 0
    ? Math.round((completedRequiredCount / requiredStages.length) * 100)
    : 0;

  const diagSummary = portalData.diagnosticSummary;
  const pharmSummary = portalData.pharmacySummary;
  const isLabProcessing = (portalData.journeyTimeline || []).some(
    (j) => j.stageType === 'DIAGNOSTIC' && ['PROCESSING', 'SAMPLE_COLLECTED'].includes(j.status)
  );
  const isLabInProgress = (portalData.journeyTimeline || []).some(
    (j) => j.stageType === 'DIAGNOSTIC' && j.status === 'IN_PROGRESS'
  );
  const isFinalReviewStage = (portalData.journeyTimeline || []).some(
    (j) => j.stageType === 'FINAL_REVIEW' && ['WAITING', 'CALLED', 'IN_PROGRESS'].includes(j.status)
  );

  // Voice Assistant parameters derived strictly from authoritative backend state
  const voiceParams = {
    token: portalData.token,
    waitMinutes: portalData.estimatedWaitMinutes,
    patientsAhead: portalData.patientsAhead,
    departmentName: portalData.currentDepartment,
    departmentCode: currentDeptCode,
    roomOrCounter: roomOrCounter,
    floor: portalData.nextDestination?.floor || '1st Floor',
    doctorName: portalData.assignedDoctor || 'Doctor',
    status: portalData.status,
    confirmedNextAction: portalData.confirmedNextAction,
    isLabResultsReady: Boolean(diagSummary?.allReportsReady && portalData.confirmedNextAction === 'DOCTOR_REPORT_REVIEW'),
    isDiagnosticProcessing: isLabProcessing,
    isDiagnosticInProgress: isLabInProgress,
    isProceedToLab: currentDeptCode === 'LAB' && portalData.status === 'WAITING',
    isProceedToPharmacy: currentDeptCode === 'PHARM' && ['WAITING', 'CALLED'].includes(portalData.status),
    isPharmacyDispensed: pharmSummary?.status === 'DISPENSED' && !isFinalReviewStage && !isCompleted,
    isFinalReview: isFinalReviewStage,
    isVisitComplete: isCompleted,
  };

  // Structured Guided Tour sequence covering each hospital section
  const guidedTourSections = [
    {
      id: 'welcome',
      title: t('portalTitle'),
      getNarration: (lang: SupportedLanguage) => getSectionNarration('welcome', lang, voiceParams),
    },
    {
      id: 'token',
      title: t('yourToken'),
      getNarration: (lang: SupportedLanguage) => getSectionNarration('token', lang, voiceParams),
    },
    {
      id: 'wait',
      title: t('estimatedWait'),
      getNarration: (lang: SupportedLanguage) => getSectionNarration('wait', lang, voiceParams),
    },
    {
      id: 'department',
      title: t('currentDepartment'),
      getNarration: (lang: SupportedLanguage) => getSectionNarration('department', lang, voiceParams),
    },
    {
      id: 'destination',
      title: t('nextDestination'),
      getNarration: (lang: SupportedLanguage) => getSectionNarration('destination', lang, voiceParams),
    },
    {
      id: 'timeline',
      title: t('timeline'),
      getNarration: (lang: SupportedLanguage) => getSectionNarration('timeline', lang, voiceParams),
    },
    {
      id: 'assistance',
      title: t('requestHelp'),
      getNarration: (lang: SupportedLanguage) => getSectionNarration('assistance', lang, voiceParams),
    },
  ];

  // ==========================================
  // EASY PATIENT MODE (FOR ELDERLY / LIMITED LITERACY)
  // ==========================================
  if (isEasyMode) {
    return (
      <div className="space-y-5 animate-in fade-in duration-200">
        {/* Prominent Callout Banner If Turn Arrived */}
        {isCalled && (
          <div 
            id="section-called"
            className="p-5 bg-amber-500 text-white rounded-3xl shadow-xl text-center space-y-2 border-4 border-amber-300 animate-bounce"
            role="alert"
            aria-live="assertive"
          >
            <div className="flex items-center justify-center gap-2">
              <Bell className="w-8 h-8 animate-spin" />
              <span className="text-xl font-black uppercase tracking-wider">
                {t('statusCalled')}
              </span>
            </div>
            <p className="text-base font-bold bg-white/20 p-2 rounded-xl">
              {roomOrCounter}
            </p>
          </div>
        )}

        {/* Guided Walkthrough Action Bar */}
        <div className="bg-gradient-to-r from-teal-50 to-blue-50 border border-teal-200 rounded-2xl p-3 flex items-center justify-between gap-2 shadow-sm">
          <div className="flex items-center gap-2">
            <Headphones className="w-5 h-5 text-clinical-teal shrink-0" />
            <div>
              <span className="text-xs font-bold text-clinical-navy block">{t('guidedMode')}</span>
              <span className="text-[10px] text-slate-500">Listen step-by-step to all instructions</span>
            </div>
          </div>

          <button
            onClick={() => {
              if (isGuidedMode) stopGuidedTour();
              else startGuidedTour(guidedTourSections);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm ${
              isGuidedMode
                ? 'bg-amber-500 text-white animate-pulse'
                : 'bg-clinical-teal hover:bg-teal-700 text-white'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>{isGuidedMode ? 'Stop Tour' : 'Start Tour'}</span>
          </button>
        </div>

        {/* Massive Queue Token Card */}
        <div 
          id="section-token"
          className={`bg-clinical-white border-4 rounded-3xl p-6 shadow-modal text-center space-y-4 transition-all duration-300 ${
            currentSectionId === 'token'
              ? 'border-amber-400 ring-4 ring-amber-200'
              : 'border-clinical-blue'
          }`}
        >
          <div className="flex items-center justify-between border-b pb-3 border-slate-100">
            <span className="text-xs font-extrabold uppercase tracking-wider text-clinical-secondary">
              {t('yourToken')}
            </span>
            <div className="flex items-center gap-2">
              <SectionAudioButton
                sectionId="token"
                sectionTitle={t('yourToken')}
                narration={getSectionNarration('token', language, voiceParams)}
                size="md"
              />
              <StatusBadge status={portalData.status} size="sm" />
            </div>
          </div>

          {/* Large Token Typography */}
          <div className="py-2">
            <span className="text-6xl sm:text-7xl font-black tracking-tight text-clinical-navy font-mono block">
              {portalData.token}
            </span>
          </div>

          {/* Department Symbol & Target Station */}
          <div 
            id="section-department"
            className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex items-center justify-center gap-4 relative"
          >
            <DepartmentSymbol code={currentDeptCode} size="xl" />
            <div className="text-left flex-1">
              <span className="text-xs text-clinical-secondary uppercase font-bold block">
                {t('currentDepartment')}
              </span>
              <span className="text-base font-black text-clinical-navy block leading-tight">
                {portalData.currentDepartment}
              </span>
              <span className="text-xs font-bold text-clinical-blue block mt-0.5">
                {roomOrCounter}
              </span>
            </div>
            <SectionAudioButton
              sectionId="department"
              sectionTitle={t('currentDepartment')}
              narration={getSectionNarration('department', language, voiceParams)}
              size="sm"
            />
          </div>

          {/* Large Wait Metrics */}
          {!isCompleted && !isCalled && (
            <div id="section-wait" className="grid grid-cols-2 gap-3 pt-2">
              <div className="bg-clinical-ice p-3 rounded-2xl border border-blue-100">
                <span className="text-xs font-bold text-clinical-secondary block">
                  {t('patientsAhead')}
                </span>
                <span className="text-3xl font-black text-clinical-navy block mt-1">
                  {portalData.patientsAhead}
                </span>
              </div>

              <div className="bg-teal-50 p-3 rounded-2xl border border-teal-100 relative">
                <span className="text-xs font-bold text-clinical-teal block">
                  {t('estimatedWait')}
                </span>
                <div className="flex items-center justify-center gap-1 text-clinical-teal font-black text-2xl mt-1">
                  <Clock className="w-5 h-5 shrink-0" />
                  <span>~{portalData.estimatedWaitMinutes} {t('min')}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Large Voice Assistant Card */}
        <VoiceAssistantCard params={voiceParams} autoAnnounceIfCalled />

        {/* Single-Tap Staff Navigation Guide Request */}
        <div 
          id="section-assistance"
          className={`bg-clinical-white border-2 rounded-3xl p-5 shadow-card text-center space-y-3 transition-all ${
            currentSectionId === 'assistance'
              ? 'border-purple-500 ring-4 ring-purple-200'
              : 'border-purple-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-purple-700">
              <HandHelping className="w-6 h-6" />
              <span className="text-sm font-black uppercase tracking-wide">
                {t('requestHelp')}
              </span>
            </div>
            <SectionAudioButton
              sectionId="assistance"
              sectionTitle={t('requestHelp')}
              narration={getSectionNarration('assistance', language, voiceParams)}
              size="sm"
            />
          </div>

          <p className="text-xs text-slate-600 font-medium">
            {t('requestHelpDesc')}
          </p>

          {assistanceRequestedLocal ? (
            <div className="p-3 bg-purple-50 border border-purple-200 text-purple-800 rounded-2xl text-xs font-bold flex items-center justify-center gap-2">
              <Check className="w-4 h-4 text-purple-600" />
              <span>{t('assistancePending')}</span>
            </div>
          ) : (
            <button
              onClick={() => assistanceMutation.mutate()}
              disabled={assistanceMutation.isPending}
              className="w-full py-3.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm rounded-2xl shadow-md transition-all active:scale-98 flex items-center justify-center gap-2"
            >
              <HandHelping className="w-5 h-5" />
              <span>{t('requestAssistanceBtn')}</span>
            </button>
          )}
        </div>

        {/* Printable Summary Button */}
        <div className="text-center pt-2">
          <button
            onClick={() => setShowSummaryModal(true)}
            className="px-4 py-2.5 bg-white border border-slate-300 text-slate-700 font-bold text-xs rounded-xl shadow-sm hover:bg-slate-50 flex items-center justify-center gap-2 mx-auto"
          >
            <FileText className="w-4 h-4 text-clinical-blue" />
            <span>{t('dischargeSummary')}</span>
          </button>
        </div>

        <DischargeSummaryModal
          isOpen={showSummaryModal}
          onClose={() => setShowSummaryModal(false)}
          patientName={portalData.patientName}
          patientId={portalData.patientId}
          visitId={portalData.visitId}
          doctorName={portalData.assignedDoctor || 'Dr. Ramesh Mehta'}
        />
      </div>
    );
  }

  // ==========================================
  // STANDARD PATIENT VIEW (SECTION-BY-SECTION AUDIO)
  // ==========================================
  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Patient Welcome Header */}
      <div 
        id="section-welcome"
        className={`flex items-center justify-between bg-clinical-white border p-3.5 rounded-xl shadow-subtle transition-all ${
          currentSectionId === 'welcome' ? 'border-clinical-blue ring-2 ring-blue-100 bg-blue-50/20' : 'border-clinical-border'
        }`}
      >
        <div>
          <span className="text-[11px] font-semibold text-clinical-secondary uppercase tracking-wider">
            {t('portalTitle')}
          </span>
          <h2 className="text-sm font-bold text-clinical-navy">
            {portalData.patientName}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <SectionAudioButton
            sectionId="welcome"
            sectionTitle={t('portalTitle')}
            narration={getSectionNarration('welcome', language, voiceParams)}
            size="sm"
          />
          <button 
            onClick={() => refetch()}
            title="Refresh Queue Status"
            className="p-1.5 text-clinical-secondary hover:text-clinical-blue hover:bg-slate-50 rounded-full transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Guided Voice Walkthrough Header Banner */}
      <div className="bg-gradient-to-r from-teal-50 to-blue-50 border border-teal-200/80 rounded-xl p-3 flex items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2">
          <Headphones className="w-4 h-4 text-clinical-teal shrink-0" />
          <div>
            <span className="text-xs font-bold text-clinical-navy block">{t('guidedMode')}</span>
            <span className="text-[10px] text-slate-500">Listen section-by-section with auto-advance</span>
          </div>
        </div>

        <button
          onClick={() => {
            if (isGuidedMode) stopGuidedTour();
            else startGuidedTour(guidedTourSections);
          }}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm ${
            isGuidedMode
              ? 'bg-amber-500 text-white animate-pulse'
              : 'bg-clinical-teal hover:bg-teal-700 text-white'
          }`}
        >
          <Volume2 className="w-3.5 h-3.5" />
          <span>{isGuidedMode ? 'Stop Tour' : 'Start Tour'}</span>
        </button>
      </div>

      {/* Prominent Voice Assistant Component */}
      <VoiceAssistantCard params={voiceParams} autoAnnounceIfCalled />

      {/* Primary Queue Token Card */}
      <div 
        id="section-token"
        className={`bg-clinical-white border-2 rounded-xl p-5 shadow-card text-center relative overflow-hidden transition-all ${
          currentSectionId === 'token' ? 'border-amber-400 ring-2 ring-amber-200' : 'border-clinical-blue'
        }`}
      >
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-clinical-blue" />
        
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-clinical-secondary">
            {t('yourToken')}
          </span>
          <div className="flex items-center gap-1.5">
            <SectionAudioButton
              sectionId="token"
              sectionTitle={t('yourToken')}
              narration={getSectionNarration('token', language, voiceParams)}
              size="sm"
            />
            <StatusBadge status={portalData.status} />
          </div>
        </div>

        <div className="my-2">
          <span className="text-5xl font-black tracking-tight text-clinical-navy font-mono">
            {portalData.token}
          </span>
        </div>

        {/* Live Wait Metrics */}
        <div id="section-wait" className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-clinical-border">
          <div className="bg-clinical-ice rounded-lg p-2.5 text-center">
            <span className="text-[11px] font-medium text-clinical-secondary block">
              {t('patientsAhead')}
            </span>
            <span className="text-2xl font-bold text-clinical-navy">
              {portalData.patientsAhead}
            </span>
          </div>

          <div className="bg-clinical-ice rounded-lg p-2.5 text-center">
            <span className="text-[11px] font-medium text-clinical-secondary block">
              {t('estimatedWait')}
            </span>
            <div className="flex items-center justify-center gap-1 text-clinical-teal font-bold text-xl">
              <Clock className="w-4 h-4" />
              <span>~{portalData.estimatedWaitMinutes} {t('min')}</span>
            </div>
          </div>
        </div>

        {/* Doctor and Department Location with Department Symbol */}
        <div id="section-department" className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-3 text-left">
          <div className="flex items-center gap-3">
            <DepartmentSymbol code={currentDeptCode} size="lg" />
            <div className="text-xs space-y-0.5">
              <div className="flex items-center gap-1.5 text-clinical-navy font-semibold">
                <User className="w-3.5 h-3.5 text-clinical-blue shrink-0" />
                <span>{portalData.assignedDoctor || 'On-duty Specialist'}</span>
              </div>
              <div className="flex items-center gap-1.5 text-clinical-secondary">
                <MapPin className="w-3.5 h-3.5 text-clinical-teal shrink-0" />
                <span>{portalData.currentDepartment} • {portalData.departmentLocation}</span>
              </div>
              <div className="text-[11px] font-bold text-clinical-blue">
                {t('assignedRoom')}: {roomOrCounter}
              </div>
            </div>
          </div>

          <SectionAudioButton
            sectionId="department"
            sectionTitle={t('currentDepartment')}
            narration={getSectionNarration('department', language, voiceParams)}
            size="sm"
          />
        </div>
      </div>

      {/* Next Destination Action Card */}
      {portalData.nextDestination && (
        <div 
          id="section-destination"
          className={`bg-teal-50 border rounded-xl p-4 shadow-subtle transition-all ${
            currentSectionId === 'destination' ? 'border-teal-500 ring-2 ring-teal-200' : 'border-teal-200'
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2 text-clinical-teal font-bold text-xs uppercase tracking-wider">
              <ArrowRight className="w-4 h-4" />
              <span>{t('nextDestination')}</span>
            </div>
            <SectionAudioButton
              sectionId="destination"
              sectionTitle={t('nextDestination')}
              narration={getSectionNarration('destination', language, voiceParams)}
              size="sm"
            />
          </div>

          <h4 className="text-sm font-bold text-clinical-navy">
            {portalData.nextDestination.departmentName}
          </h4>

          <div className="mt-1 flex items-center gap-2 text-xs text-clinical-secondary">
            <span>{portalData.nextDestination.floor}</span>
            <span>•</span>
            <span className="font-semibold text-clinical-navy">{portalData.nextDestination.roomOrCounter}</span>
          </div>

          <p className="mt-2 text-xs text-clinical-navy bg-clinical-white/80 p-2.5 rounded-lg border border-teal-100">
            {portalData.nextDestination.instructions}
          </p>

          {(portalData.nextDestination.instructions?.toLowerCase().includes('remain seated') ||
            portalData.nextDestination.instructions?.toLowerCase().includes('assisted') ||
            portalData.nextDestination.instructions?.toLowerCase().includes('stretcher') ||
            portalData.nextDestination.instructions?.toLowerCase().includes('wheelchair')) && (
            <div className="mt-3 p-3 bg-purple-100/80 border border-purple-300 rounded-lg text-purple-950 flex items-start gap-2.5">
              <HandHelping className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
              <div>
                <strong className="block text-xs text-purple-900">Hospital Staff Escort Assigned</strong>
                <span className="text-[11px] text-purple-800">
                  Please remain seated in the clinical clinic. Authorized transport staff is en route with mobility assistance. Do not navigate alone.
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Staff Navigation Assistance Request Box */}
      <div 
        id="section-assistance"
        className={`bg-purple-50 border rounded-xl p-3.5 shadow-subtle flex items-center justify-between gap-3 transition-all ${
          currentSectionId === 'assistance' ? 'border-purple-500 ring-2 ring-purple-200' : 'border-purple-200'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
            <HandHelping className="w-4 h-4" />
          </div>
          <div>
            <span className="text-xs font-bold text-purple-900 block">{t('requestHelp')}</span>
            <span className="text-[11px] text-purple-700 block">{t('requestHelpDesc')}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <SectionAudioButton
            sectionId="assistance"
            sectionTitle={t('requestHelp')}
            narration={getSectionNarration('assistance', language, voiceParams)}
            size="sm"
          />
          {assistanceRequestedLocal ? (
            <span className="px-2.5 py-1 bg-purple-200 text-purple-900 rounded-md text-[11px] font-bold">
              {t('assistancePending')}
            </span>
          ) : (
            <button
              onClick={() => assistanceMutation.mutate()}
              disabled={assistanceMutation.isPending}
              className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
            >
              {t('requestAssistanceBtn')}
            </button>
          )}
        </div>
      </div>

      {/* Patient Journey Timeline (Authoritative Backend State Machine) */}
      <div 
        id="section-timeline"
        className={`bg-clinical-white border rounded-xl p-5 shadow-subtle transition-all ${
          currentSectionId === 'timeline' ? 'border-blue-400 ring-2 ring-blue-100' : 'border-clinical-border'
        }`}
      >
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-clinical-navy flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-clinical-blue" />
              <span>{t('timeline')} ({completedRequiredCount}/{requiredStages.length} Completed • {progressPercent}%)</span>
            </h3>
            <p className="text-[10px] text-clinical-secondary mt-0.5 flex items-center gap-2">
              <span>Stage: <strong>{portalData.currentStage || portalData.currentDepartment}</strong></span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <RefreshCw className={`w-2.5 h-2.5 ${isFetching ? 'animate-spin text-clinical-blue' : ''}`} />
                Synced: {portalData.lastUpdatedAt ? new Date(portalData.lastUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Live'}
              </span>
            </p>
          </div>
          <SectionAudioButton
            sectionId="timeline"
            sectionTitle={t('timeline')}
            narration={getSectionNarration('timeline', language, voiceParams)}
            size="sm"
          />
        </div>

        {/* Dynamic Progress Bar over Authorized Required Stages */}
        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mb-4 border border-slate-200">
          <div
            className={`h-full transition-all duration-500 ${isCompleted ? 'bg-emerald-600' : 'bg-clinical-blue'}`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="relative pl-6 space-y-5 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
          {portalData.journeyTimeline.map((stage) => {
            const st = stage.status;
            const isDone = st === 'COMPLETED';
            const isActiveBlue = ['IN_PROGRESS', 'CALLED', 'RESULTS_READY'].includes(st);
            const isWaitAmber = ['WAITING', 'PROCESSING', 'SAMPLE_COLLECTED', 'DEFERRED'].includes(st);
            const isAlertRed = ['EMERGENCY', 'REVIEW_REQUIRED'].includes(st);
            const isNeutralGrey = ['PENDING', 'SKIPPED', 'NOT_REQUIRED', 'CANCELLED'].includes(st);

            return (
              <div key={stage.id} className="relative">
                <div 
                  className={`absolute -left-6 top-0 w-4 h-4 rounded-full border-2 flex items-center justify-center 
                    ${isDone ? 'bg-emerald-600 border-white text-white' : 
                      isActiveBlue ? 'bg-clinical-blue border-white text-white animate-pulse' : 
                      isWaitAmber ? 'bg-amber-500 border-white text-white' : 
                      isAlertRed ? 'bg-red-600 border-white text-white' :
                      'bg-slate-200 border-slate-300'}
                  `}
                >
                  {isDone && <CheckCircle2 className="w-3 h-3" />}
                </div>

                <div className="text-left">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold ${
                      isDone ? 'text-clinical-navy opacity-85' :
                      isActiveBlue ? 'text-clinical-blue' :
                      isWaitAmber ? 'text-amber-800' :
                      isAlertRed ? 'text-red-700' :
                      'text-clinical-secondary'
                    }`}>
                      {stage.stageName}
                    </span>
                    <StatusBadge status={st} size="sm" />
                  </div>

                  <span className="text-[11px] text-clinical-secondary block mt-0.5">
                    {stage.departmentName ? `${stage.departmentName} • ` : ''}
                    {stage.roomOrCounter || 'Hospital Service Desk'}
                    {stage.token && ` • Token ${stage.token}`}
                    {stage.completedAt && ` • ${stage.completedAt}`}
                  </span>
                  {stage.instructions && !isNeutralGrey && (
                    <p className="text-[11px] text-slate-600 mt-1 bg-slate-50 px-2 py-1 rounded border border-slate-200">
                      {stage.instructions}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Diagnostic Tests & Protected Reports Card */}
      {diagSummary?.hasDiagnostics && (
        <div className="bg-clinical-white border border-clinical-border rounded-xl p-4 shadow-subtle space-y-3 text-left">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-clinical-navy">
              Diagnostic Orders & Reports ({diagSummary.resultsReadyCount}/{diagSummary.referralsCount} Referrals Ready)
            </h3>
            <StatusBadge status={diagSummary.allReportsReady ? 'COMPLETED' : 'PROCESSING'} size="sm" />
          </div>
          <div className="space-y-2">
            {(diagSummary.referrals || []).map((ref: any) => (
              <div key={ref.id} className="p-3 rounded-lg bg-clinical-ice border border-slate-200 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-clinical-navy">{ref.requestedService}</span>
                  <StatusBadge status={ref.status} size="sm" />
                </div>
                {(ref.testOrders || []).length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-slate-200">
                    {ref.testOrders.map((ord: any) => (
                      <div key={ord.id} className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-slate-700">{ord.testName}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-clinical-teal">{ord.status}</span>
                          {ord.reportDownloadUrl && (
                            <a
                              href={ord.reportDownloadUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2 py-0.5 bg-clinical-blue text-white rounded text-[10px] font-bold hover:bg-blue-700"
                            >
                              Download Report
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Pharmacy & Medication Status Card */}
      {pharmSummary?.hasPrescription && (
        <div className="bg-clinical-white border border-clinical-border rounded-xl p-4 shadow-subtle space-y-3 text-left">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-clinical-navy">
              Pharmacy Prescription & Dispensing Status
            </h3>
            <StatusBadge status={pharmSummary.status || 'ISSUED'} size="sm" />
          </div>
          {(pharmSummary.prescriptions || []).map((rx: any) => (
            <div key={rx.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-clinical-secondary">
                <span>Prescribed by: <strong className="text-clinical-navy">{rx.prescribingDoctorName}</strong></span>
                {rx.requiresFinalReview && (
                  <span className="text-purple-700 font-semibold">Final Doctor Review Included</span>
                )}
              </div>
              <div className="space-y-1 pt-1">
                {(rx.items || []).map((it: any) => (
                  <div key={it.id} className="flex items-center justify-between text-[11px] bg-white px-2 py-1 rounded border border-slate-200">
                    <span><strong>{it.medicationName}</strong> ({it.dosage} • {it.frequency})</span>
                    <span className="font-semibold text-clinical-teal">
                      {it.dispensedQuantity}/{it.prescribedQuantity} • {it.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Live Hospital Notifications */}
      {portalData.notifications && portalData.notifications.length > 0 && (
        <div id="section-notifications" className="bg-clinical-white border border-clinical-border rounded-xl p-4 shadow-subtle">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-clinical-navy flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-clinical-teal" />
              <span>{t('notifications')}</span>
            </h3>
            <SectionAudioButton
              sectionId="notifications"
              sectionTitle={t('notifications')}
              narration={portalData.notifications.map((n) => `${n.title}: ${n.message}`).join('. ')}
              size="sm"
            />
          </div>

          <div className="space-y-2">
            {portalData.notifications.map((n) => (
              <div key={n.id} className="p-2.5 rounded-lg bg-clinical-ice border border-slate-200 text-left">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-clinical-navy">{n.title}</span>
                  <span className="text-[10px] text-clinical-secondary">{n.timestamp}</span>
                </div>
                <p className="text-xs text-clinical-secondary mt-1">{n.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hospital Wayfinding, Caregiver Share & Feedback Action Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setShowNavModal(true)}
          className="p-3 bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl shadow-subtle flex items-center justify-center gap-2 text-xs font-bold transition-all"
        >
          <Compass className="w-4 h-4" />
          <span>Interactive 2D Indoor Map</span>
        </button>

        <button
          type="button"
          onClick={() => setShowCaregiverModal(true)}
          className="p-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl shadow-subtle flex items-center justify-center gap-2 text-xs font-bold transition-all"
        >
          <Share2 className="w-4 h-4" />
          <span>Share with Caregiver / Family</span>
        </button>

        <button
          type="button"
          onClick={() => setShowFeedbackModal(true)}
          className="p-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl shadow-subtle flex items-center justify-center gap-2 text-xs font-bold transition-all"
        >
          <Star className="w-4 h-4" />
          <span>Rate Hospital Experience</span>
        </button>
      </div>

      {/* Patient Actions / Discharge Summary */}
      <div className="bg-clinical-white border border-clinical-border rounded-xl p-4 shadow-subtle flex items-center justify-between">
        <div>
          <span className="text-xs font-bold text-clinical-navy block">{t('dischargeSummary')}</span>
          <span className="text-[11px] text-clinical-secondary">View or print clinical prescription slip</span>
        </div>
        <button
          type="button"
          onClick={() => setShowSummaryModal(true)}
          className="px-3 py-1.5 bg-clinical-ice border border-blue-200 text-clinical-blue text-xs font-semibold rounded-lg hover:bg-blue-100 flex items-center gap-1.5 shadow-subtle"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>View Sheet</span>
        </button>
      </div>

      {/* Caregiver Share Link Modal */}
      {showCaregiverModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b">
              <div>
                <h3 className="text-base font-bold text-clinical-navy flex items-center gap-2">
                  <Heart className="w-4 h-4 text-purple-600" />
                  <span>Caregiver & Family Access Link</span>
                </h3>
                <span className="text-xs text-slate-500">Allow family members to track queue status remotely</span>
              </div>
              <button
                onClick={() => setShowCaregiverModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold"
              >
                ×
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-clinical-navy mb-1">Caregiver Name</label>
                <input
                  type="text"
                  value={caregiverName}
                  onChange={(e) => setCaregiverName(e.target.value)}
                  className="w-full p-2 border rounded-lg bg-slate-50"
                />
              </div>

              <div>
                <label className="block font-semibold text-clinical-navy mb-1">Relationship</label>
                <select
                  value={caregiverRel}
                  onChange={(e) => setCaregiverRel(e.target.value)}
                  className="w-full p-2 border rounded-lg bg-white"
                >
                  <option value="SPOUSE">Spouse</option>
                  <option value="CHILD">Son / Daughter</option>
                  <option value="PARENT">Parent</option>
                  <option value="GUARDIAN">Guardian / Attendant</option>
                  <option value="FRIEND">Friend / Relative</option>
                </select>
              </div>

              {caregiverPortalUrl ? (
                <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 space-y-2">
                  <span className="text-[11px] font-bold text-purple-900 block">Personal Caregiver Portal Link:</span>
                  <div className="p-2 bg-white rounded-lg border text-[11px] font-mono break-all text-slate-700">
                    {window.location.origin}{caregiverPortalUrl}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(`${window.location.origin}${caregiverPortalUrl}`);
                        alert('Copied Caregiver link to clipboard!');
                      }}
                      className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Link</span>
                    </button>
                    <button
                      onClick={() => window.open(caregiverPortalUrl, '_blank')}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold"
                    >
                      Open Portal
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await api.addCaregiver(portalData.visitId, {
                      caregiverName,
                      caregiverPhone,
                      relationship: caregiverRel,
                    });
                    setCaregiverPortalUrl(res.portalUrl);
                  }}
                  className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Generate Caregiver Link</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2D Indoor Navigation Modal */}
      <IndoorNavigationModal
        isOpen={showNavModal}
        onClose={() => setShowNavModal(false)}
        destinationName={portalData.currentDepartment}
        destinationRoom={roomOrCounter}
        floor={portalData.nextDestination?.floor || '1st Floor'}
        language={language}
      />

      {/* Patient Feedback Modal */}
      <PatientFeedbackModal
        isOpen={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
        token={portalData.token}
        language={language}
      />

      <DischargeSummaryModal
        isOpen={showSummaryModal}
        onClose={() => setShowSummaryModal(false)}
        patientName={portalData.patientName}
        patientAge={portalData.patientAge}
        patientGender={portalData.patientGender}
        patientId={portalData.patientId}
        visitId={portalData.visitId}
        doctorName={portalData.assignedDoctor || 'Attending Physician'}
        dischargeSummary={portalData.dischargeSummary}
      />
    </div>
  );
};
