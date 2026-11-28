import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { api, RegisterVisitResponse } from '../api';
import { StatusBadge } from '../components/common/StatusBadge';
import { MetricCard } from '../components/common/MetricCard';
import { DepartmentSymbol } from '../components/common/DepartmentSymbol';
import { PhysicalQueueTicketModal } from '../components/hospital/PhysicalQueueTicketModal';
import { 
  UserPlus, 
  Users, 
  Clock, 
  UserCheck, 
  CheckCircle2, 
  ArrowRight, 
  Smartphone, 
  AlertCircle,
  QrCode,
  Copy,
  ExternalLink,
  Printer,
  Languages,
  HandHelping,
  Sparkles,
  Check,
  Building2,
  Tv,
  Search,
  CalendarCheck,
  Stethoscope,
  Flame,
  ShieldAlert,
  UserCheck2,
  History
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useNavigate } from 'react-router-dom';

const registrationSchema = z.object({
  patientId: z.string().optional(),
  fullName: z.string().min(2, 'Patient full name is required'),
  age: z.number().min(0, 'Age must be positive').max(120, 'Invalid age'),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  contactPhone: z.string().optional(),
  visitReason: z.string().min(3, 'Primary visit complaint required'),
  visitType: z.enum(['OPD', 'EMERGENCY', 'FOLLOW_UP']),
  priority: z.enum(['NORMAL', 'URGENT', 'EMERGENCY']),
  isEmergency: z.boolean(),
  departmentId: z.string().min(1, 'Department selection required'),
  assignedDoctorId: z.string().optional(),
  preferredLanguage: z.enum(['en', 'hi', 'pa', 'mr', 'or', 'te', 'bn']),
  navigationAssistanceRequested: z.boolean(),
  assistancePreference: z.string().optional(),
  hasSmartphone: z.boolean(),
});

type RegistrationFormData = {
  patientId?: string;
  fullName: string;
  age: number;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  contactPhone?: string;
  visitReason: string;
  visitType: 'OPD' | 'EMERGENCY' | 'FOLLOW_UP';
  priority: 'NORMAL' | 'URGENT' | 'EMERGENCY';
  isEmergency: boolean;
  departmentId: string;
  assignedDoctorId?: string;
  preferredLanguage: 'en' | 'hi' | 'pa' | 'mr' | 'or' | 'te' | 'bn';
  navigationAssistanceRequested: boolean;
  assistancePreference?: string;
  hasSmartphone: boolean;
};

export const ReceptionPage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'REGISTER' | 'ASSISTANCE_ROSTER' | 'APPOINTMENTS' | 'RETURNING_PATIENTS'>('REGISTER');
  const [successData, setSuccessData] = useState<RegisterVisitResponse | null>(null);
  const [showPrintTicket, setShowPrintTicket] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReturningPatient, setSelectedReturningPatient] = useState<any | null>(null);
  const [patientHistoryModal, setPatientHistoryModal] = useState<any | null>(null);

  const { register, handleSubmit, watch, setValue, reset, formState: { errors, isSubmitting } } = useForm<RegistrationFormData>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      fullName: 'Rahul Sharma',
      age: 34,
      gender: 'MALE',
      contactPhone: '+91 98765 43210',
      visitReason: 'High fever, severe headache and fatigue',
      visitType: 'OPD',
      priority: 'NORMAL',
      isEmergency: false,
      departmentId: 'DEP-GM',
      assignedDoctorId: 'DOC-001',
      preferredLanguage: 'hi',
      navigationAssistanceRequested: false,
      assistancePreference: 'VOICE',
      hasSmartphone: true,
    },
  });

  const watchAssistance = watch('navigationAssistanceRequested');
  const watchHasSmartphone = watch('hasSmartphone');
  const watchDepartmentId = watch('departmentId');
  const watchAssignedDoctorId = watch('assignedDoctorId');
  const watchPriority = watch('priority');

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => api.getDepartments(),
  });

  const { data: doctorRoster = [] } = useQuery({
    queryKey: ['doctorRoster'],
    queryFn: () => api.getDoctorRoster(),
    refetchInterval: 5000,
  });

  const { data: gmQueueData } = useQuery({
    queryKey: ['queue', watchDepartmentId || 'DEP-GM'],
    queryFn: () => api.getDepartmentQueue(watchDepartmentId || 'DEP-GM'),
    refetchInterval: 5000,
  });

  const { data: assistanceRoster = [], refetch: refetchAssistance } = useQuery({
    queryKey: ['assistedPatientsRoster'],
    queryFn: () => api.getAssistedPatientsRoster(),
    refetchInterval: 5000,
  });

  const { data: appointments = [], refetch: refetchAppointments } = useQuery({
    queryKey: ['appointments'],
    queryFn: () => api.getAppointments(),
    refetchInterval: 5000,
  });

  const { data: searchResults = [] } = useQuery({
    queryKey: ['patientSearch', searchQuery],
    queryFn: () => api.searchPatients(searchQuery),
    enabled: searchQuery.length >= 2,
  });

  const registerMutation = useMutation({
    mutationFn: (data: RegistrationFormData) => api.registerVisit(data),
    onSuccess: (res) => {
      setSuccessData(res);
      queryClient.invalidateQueries({ queryKey: ['queue'] });
      queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
      queryClient.invalidateQueries({ queryKey: ['hospitalKPIs'] });
      queryClient.invalidateQueries({ queryKey: ['assistedPatientsRoster'] });
      queryClient.invalidateQueries({ queryKey: ['doctorRoster'] });
    },
  });

  const checkInAppointmentMutation = useMutation({
    mutationFn: (bookingRef: string) => api.checkInAppointment(bookingRef),
    onSuccess: (res) => {
      refetchAppointments();
      queryClient.invalidateQueries({ queryKey: ['queue'] });
      setSuccessData({
        patientId: res.patientId,
        visitId: res.visitId,
        accessToken: res.accessToken,
        token: res.token,
        doctorName: res.doctorName,
        departmentName: 'General Medicine',
        roomLocation: res.roomNumber || 'Room 101',
        queuePosition: 1,
        patientsAhead: 0,
        estimatedWaitMinutes: 10,
        status: 'WAITING',
      });
      setActiveTab('REGISTER');
    },
  });

  const completeAssistanceMutation = useMutation({
    mutationFn: ({ patientId, escort }: { patientId: string; escort: string }) =>
      api.updateAssistedPatientStatus(patientId, 'COMPLETED', escort),
    onSuccess: () => {
      refetchAssistance();
    },
  });

  const onSubmit = (data: RegistrationFormData) => {
    registerMutation.mutate(data);
  };

  const handleSelectReturningPatient = (patient: any) => {
    setSelectedReturningPatient(patient);
    setValue('patientId', patient.id);
    setValue('fullName', patient.fullName);
    setValue('age', patient.age);
    setValue('gender', patient.gender);
    setValue('contactPhone', patient.contactPhone || '');
    if (['en', 'hi', 'pa', 'mr', 'or', 'te', 'bn'].includes(patient.preferredLanguage)) {
      setValue('preferredLanguage', patient.preferredLanguage);
    }
    setActiveTab('REGISTER');
  };

  const filteredDoctors = doctorRoster.filter(
    (d: any) => !watchDepartmentId || d.departmentId === watchDepartmentId || watchDepartmentId === 'DEP-GM'
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-clinical-navy">
            Patient Registration & Triage Desk
          </h1>
          <p className="text-xs text-clinical-secondary mt-1">
            Issue digital tokens, physical paper slips, assign doctors, and coordinate inclusive navigation assistance.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => window.open('/display/queue', '_blank')}
            className="px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-bold hover:bg-slate-700 flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Tv className="w-3.5 h-3.5 text-amber-400" />
            <span>Open Waiting Area TV Display</span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard
          title="Patients Registered Today"
          value="184"
          subtext="+18 from last hour"
          icon={Users}
        />
        <MetricCard
          title="Available Doctors"
          value={String(doctorRoster.filter((d: any) => d.dutyStatus === 'AVAILABLE').length || 12)}
          subtext={`Out of ${doctorRoster.length || 15} on duty`}
          icon={Stethoscope}
        />
        <MetricCard
          title="Scheduled Appointments"
          value={String(appointments.filter((a: any) => a.status === 'BOOKED').length || 2)}
          subtext="Pending Check-In"
          icon={CalendarCheck}
        />
        <MetricCard
          title="Navigation Guides Requested"
          value={String(assistanceRoster.filter((p: any) => p.assistanceStatus === 'PENDING').length || 2)}
          subtext="Elderly / Assisted Patients"
          icon={HandHelping}
        />
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap border-b border-clinical-border">
        <button
          onClick={() => setActiveTab('REGISTER')}
          className={`py-2.5 px-4 font-bold text-xs border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'REGISTER'
              ? 'border-clinical-blue text-clinical-blue bg-blue-50/50'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <UserPlus className="w-4 h-4" />
          <span>Patient Registration & Token</span>
        </button>

        <button
          onClick={() => setActiveTab('RETURNING_PATIENTS')}
          className={`py-2.5 px-4 font-bold text-xs border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'RETURNING_PATIENTS'
              ? 'border-clinical-teal text-clinical-teal bg-teal-50/50'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Search className="w-4 h-4 text-clinical-teal" />
          <span>Returning Patient Search</span>
          {selectedReturningPatient && (
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('APPOINTMENTS')}
          className={`py-2.5 px-4 font-bold text-xs border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'APPOINTMENTS'
              ? 'border-amber-500 text-amber-700 bg-amber-50/50'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <CalendarCheck className="w-4 h-4 text-amber-600" />
          <span>Online Appointments ({appointments.filter((a: any) => a.status === 'BOOKED').length})</span>
        </button>

        <button
          onClick={() => setActiveTab('ASSISTANCE_ROSTER')}
          className={`py-2.5 px-4 font-bold text-xs border-b-2 transition-all flex items-center gap-2 ${
            activeTab === 'ASSISTANCE_ROSTER'
              ? 'border-purple-600 text-purple-700 bg-purple-50/50'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <HandHelping className="w-4 h-4 text-purple-600" />
          <span>Assistance Roster ({assistanceRoster.filter((p: any) => p.assistanceStatus === 'PENDING').length})</span>
        </button>
      </div>

      {/* TAB 1: REGISTRATION FORM */}
      {activeTab === 'REGISTER' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-clinical-navy flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-clinical-blue" />
                <span>Patient Registration & Inclusive Preferences</span>
              </h2>
              {selectedReturningPatient && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 border border-emerald-300 rounded-lg text-[11px] font-bold text-emerald-800">
                  <UserCheck2 className="w-3.5 h-3.5" />
                  <span>Returning Patient: {selectedReturningPatient.id}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedReturningPatient(null);
                      setValue('patientId', undefined);
                      reset();
                    }}
                    className="ml-1 text-slate-400 hover:text-slate-700"
                  >
                    ×
                  </button>
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {/* Emergency & Priority Triage Selector */}
              <div className="p-3.5 rounded-xl border-2 transition-all bg-slate-50 border-slate-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-clinical-navy flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-clinical-blue" />
                    <span>Triage Priority Level</span>
                  </span>
                  {watchPriority === 'EMERGENCY' && (
                    <span className="text-[11px] font-extrabold text-red-600 bg-red-100 px-2 py-0.5 rounded-md animate-pulse">
                      🚨 Queue Jump: Position 1
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { val: 'NORMAL', label: 'Routine OPD', desc: 'Standard order', color: 'border-slate-300 hover:bg-white' },
                    { val: 'URGENT', label: 'Urgent Care', desc: 'Higher priority', color: 'border-amber-300 hover:bg-amber-50' },
                    { val: 'EMERGENCY', label: 'Emergency', desc: 'Immediate doctor call', color: 'border-red-400 hover:bg-red-50 text-red-700 font-bold' },
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => {
                        setValue('priority', p.val as any);
                        setValue('isEmergency', p.val === 'EMERGENCY');
                        setValue('visitType', p.val === 'EMERGENCY' ? 'EMERGENCY' : 'OPD');
                      }}
                      className={`p-2 rounded-lg border text-left transition-all ${
                        watchPriority === p.val
                          ? p.val === 'EMERGENCY'
                            ? 'bg-red-500 text-white border-red-600 shadow-sm'
                            : 'bg-clinical-blue text-white border-clinical-blue shadow-sm'
                          : `bg-white ${p.color}`
                      }`}
                    >
                      <div className="text-xs font-bold">{p.label}</div>
                      <div className={`text-[10px] ${watchPriority === p.val ? 'text-white/80' : 'text-slate-500'}`}>
                        {p.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-clinical-navy mb-1">
                    Patient Full Name *
                  </label>
                  <input
                    {...register('fullName')}
                    type="text"
                    placeholder="e.g. Rahul Sharma"
                    className="w-full text-xs p-2.5 rounded-md border border-clinical-border focus:outline-none focus:ring-1 focus:ring-clinical-blue focus:border-clinical-blue bg-slate-50/50"
                  />
                  {errors.fullName && <p className="text-[11px] text-clinical-critical mt-1">{errors.fullName.message}</p>}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-clinical-navy mb-1">
                      Age *
                    </label>
                    <input
                      {...register('age', { valueAsNumber: true })}
                      type="number"
                      placeholder="34"
                      className="w-full text-xs p-2.5 rounded-md border border-clinical-border focus:outline-none focus:ring-1 focus:ring-clinical-blue focus:border-clinical-blue bg-slate-50/50"
                    />
                    {errors.age && <p className="text-[11px] text-clinical-critical mt-1">{errors.age.message}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-clinical-navy mb-1">
                      Gender *
                    </label>
                    <select
                      {...register('gender')}
                      className="w-full text-xs p-2.5 rounded-md border border-clinical-border focus:outline-none focus:ring-1 focus:ring-clinical-blue focus:border-clinical-blue bg-slate-50/50"
                    >
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Language Selection & Smartphone Availability */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/70 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-xs font-bold text-clinical-navy mb-1 flex items-center gap-1.5">
                    <Languages className="w-3.5 h-3.5 text-clinical-blue" />
                    <span>Preferred Spoken Language *</span>
                  </label>
                  <select
                    {...register('preferredLanguage')}
                    className="w-full text-xs p-2 rounded-md border border-clinical-border bg-white font-medium"
                  >
                    <option value="en">English (English)</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="pa">ਪੰਜਾਬੀ (Punjabi)</option>
                    <option value="mr">मराठी (Marathi)</option>
                    <option value="or">ଓଡ଼ିଆ (Odia)</option>
                    <option value="te">తెలుగు (Telugu)</option>
                    <option value="bn">বাংলা (Bengali)</option>
                  </select>
                  <span className="text-[10px] text-clinical-secondary mt-0.5 block">
                    Voice announcements and portal speak this language.
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-clinical-navy mb-1 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-clinical-teal" />
                    <span>Device Availability</span>
                  </label>
                  <div className="mt-1 flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        {...register('hasSmartphone')}
                        type="checkbox"
                        className="rounded text-clinical-blue focus:ring-clinical-blue"
                      />
                      <span>Patient owns a smartphone</span>
                    </label>
                  </div>
                  {!watchHasSmartphone && (
                    <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 inline-block mt-1">
                      ⚠️ Physical printed slip will be issued
                    </span>
                  )}
                </div>
              </div>

              {/* Navigation Assistance Request Section */}
              <div className="p-3.5 rounded-xl bg-purple-50/60 border border-purple-200 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-purple-900">
                    <input
                      {...register('navigationAssistanceRequested')}
                      type="checkbox"
                      className="rounded text-purple-600 focus:ring-purple-500 w-4 h-4"
                    />
                    <HandHelping className="w-4 h-4 text-purple-700" />
                    <span>Patient Requests Hospital Navigation Assistance</span>
                  </label>
                </div>

                {watchAssistance && (
                  <div className="pt-2 border-t border-purple-200 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[11px] font-semibold text-purple-800 block mb-1">
                        Assistance Mode / Preference:
                      </span>
                      <select
                        {...register('assistancePreference')}
                        className="w-full text-xs p-1.5 rounded border border-purple-300 bg-white"
                      >
                        <option value="STAFF_ESCORT">Staff Escort / Volunteer Guide</option>
                        <option value="VOICE">Voice Guidance Preferred</option>
                        <option value="PHYSICAL_TOKEN">Physical Printed Token Preferred</option>
                        <option value="LARGE_TEXT">Large Text Interface</option>
                        <option value="NO_SMARTPHONE">Non-Smartphone Waiting Area Display</option>
                      </select>
                    </div>
                    <div className="text-[11px] text-purple-700 flex items-center">
                      <span>Alerts reception volunteer roster to assist patient to clinic.</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-clinical-navy mb-1">
                    Contact Phone (Optional)
                  </label>
                  <input
                    {...register('contactPhone')}
                    type="tel"
                    placeholder="+91 98765 43210"
                    className="w-full text-xs p-2.5 rounded-md border border-clinical-border bg-slate-50/50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-clinical-navy mb-1">
                    Target Department *
                  </label>
                  <select
                    {...register('departmentId')}
                    className="w-full text-xs p-2.5 rounded-md border border-clinical-border bg-slate-50/50"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.name} ({d.floor})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Doctor Roster & Workstation Selector */}
              <div>
                <label className="block text-xs font-bold text-clinical-navy mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Stethoscope className="w-3.5 h-3.5 text-clinical-blue" />
                    <span>Doctor Assignment ({filteredDoctors.length} available)</span>
                  </span>
                  <span className="text-[10px] text-slate-500 font-normal">
                    Shows live wait & duty status
                  </span>
                </label>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-1 border border-slate-200 rounded-xl bg-slate-50/40">
                  {filteredDoctors.map((doc: any) => {
                    const isSelected = watchAssignedDoctorId === doc.id;
                    const isAvail = doc.dutyStatus === 'AVAILABLE';
                    return (
                      <div
                        key={doc.id}
                        onClick={() => setValue('assignedDoctorId', doc.id)}
                        className={`p-2.5 rounded-lg border text-left cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-blue-50 border-clinical-blue shadow-sm'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-clinical-navy">{doc.name}</span>
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                            isAvail ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {doc.dutyStatus}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {doc.specialization} • {doc.roomNumber}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
                          <span>Queue: {doc.waitingPatientsCount || 0} waiting</span>
                          <span className="font-semibold text-clinical-teal">~{(doc.waitingPatientsCount || 0) * 8 + 8}m wait</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-clinical-navy mb-1">
                  Primary Reason for Visit *
                </label>
                <input
                  {...register('visitReason')}
                  type="text"
                  placeholder="Chief complaints & symptoms (e.g. Fever, persistent cough)"
                  className="w-full text-xs p-2.5 rounded-md border border-clinical-border bg-slate-50/50"
                />
                {errors.visitReason && <p className="text-[11px] text-clinical-critical mt-1">{errors.visitReason.message}</p>}
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting || registerMutation.isPending}
                  className={`w-full py-3 px-4 text-white text-xs font-bold rounded-xl transition-colors shadow-subtle flex items-center justify-center gap-2 ${
                    watchPriority === 'EMERGENCY'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-clinical-blue hover:bg-blue-700'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {registerMutation.isPending
                      ? 'Generating Token...'
                      : watchPriority === 'EMERGENCY'
                      ? 'Issue Emergency Token (Priority 1)'
                      : 'Register Patient & Issue Token'}
                  </span>
                </button>
              </div>
            </form>

            {/* Registration Success Feedback */}
            {successData && (
              <div className="mt-5 p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-left space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs uppercase tracking-wide">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Registration Completed</span>
                  </div>
                  <span className="text-3xl font-mono font-black text-clinical-navy px-3 py-1 bg-clinical-white rounded-xl border border-emerald-300 shadow-sm">
                    {successData.token}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <span className="text-clinical-secondary block">Patient ID:</span>
                    <span className="font-semibold text-clinical-navy">{successData.patientId}</span>
                  </div>
                  <div>
                    <span className="text-clinical-secondary block">Assigned Doctor:</span>
                    <span className="font-semibold text-clinical-navy">{successData.doctorName}</span>
                  </div>
                  <div>
                    <span className="text-clinical-secondary block">Location:</span>
                    <span className="font-semibold text-clinical-navy">{successData.roomLocation}</span>
                  </div>
                  <div>
                    <span className="text-clinical-secondary block">Est. Wait:</span>
                    <span className="font-bold text-clinical-teal">~{successData.estimatedWaitMinutes} mins</span>
                  </div>
                </div>

                {/* Printable Token Action Bar */}
                <div className="p-3 bg-white rounded-xl border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Printer className="w-5 h-5 text-clinical-blue" />
                    <div>
                      <span className="text-xs font-bold text-clinical-navy block">Physical Thermal Slip</span>
                      <span className="text-[11px] text-slate-500">Essential for elderly patients or non-smartphone users</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowPrintTicket(true)}
                    className="px-4 py-2 bg-clinical-blue hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-sm transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Token Slip</span>
                  </button>
                </div>

                {/* Mobile Portal Companion QR Code */}
                <div className="flex flex-col sm:flex-row items-center gap-4 bg-clinical-white p-3.5 rounded-xl border border-emerald-200">
                  <div className="bg-white p-2 rounded-lg border border-slate-200 shrink-0 shadow-subtle">
                    <QRCodeSVG 
                      value={`${window.location.origin}/patient/visit/${successData.accessToken || 'demo-access-token'}`} 
                      size={80}
                      level="M"
                    />
                  </div>

                  <div className="flex-1 text-center sm:text-left">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-clinical-navy justify-center sm:justify-start">
                      <QrCode className="w-4 h-4 text-clinical-teal" />
                      <span>Mobile Patient Portal Link</span>
                    </div>
                    <p className="text-[11px] text-clinical-secondary mt-1">
                      For smartphone users to track live queue position, hear 7-language voice prompts, or request an escort.
                    </p>

                    <div className="mt-2.5 flex flex-wrap gap-2 justify-center sm:justify-start">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(`${window.location.origin}/patient/visit/${successData.accessToken || 'demo-access-token'}`);
                          alert('Copied patient portal link to clipboard!');
                        }}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-medium flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy Link</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate(`/patient/visit/${successData.accessToken || 'demo-access-token'}`)}
                        className="px-3 py-1 bg-clinical-teal text-clinical-white rounded text-xs font-medium hover:bg-teal-700 flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open Mobile Companion</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Live Queue Preview */}
          <div className="lg:col-span-5 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-clinical-border mb-4">
              <div>
                <h3 className="text-sm font-bold text-clinical-navy">
                  {departments.find((d) => d.id === watchDepartmentId)?.name || 'General Medicine'} Queue
                </h3>
                <span className="text-xs text-clinical-secondary">
                  {departments.find((d) => d.id === watchDepartmentId)?.floor || 'Ground Floor'}
                </span>
              </div>
              <StatusBadge status="BUSY" label="Live Queue" size="sm" />
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 max-h-[500px]">
              {gmQueueData?.queue.map((item) => (
                <div 
                  key={item.id}
                  className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between hover:bg-slate-100/80 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-blue-100 text-clinical-blue text-xs font-bold flex items-center justify-center">
                      {item.position}
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-xs text-clinical-navy">{item.token}</span>
                        {item.priority === 'EMERGENCY' && (
                          <span className="px-1.5 py-0.2 bg-red-100 text-red-700 text-[10px] font-bold rounded">EMERGENCY</span>
                        )}
                        {item.priority === 'URGENT' && (
                          <span className="px-1.5 py-0.2 bg-amber-100 text-amber-800 text-[10px] font-bold rounded">URGENT</span>
                        )}
                      </div>
                      <span className="text-[11px] text-clinical-secondary block">{item.patientName}</span>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-xs font-bold text-clinical-teal block">~{item.estimatedWaitMinutes}m</span>
                    <span className="text-[10px] text-slate-500 uppercase">{item.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RETURNING PATIENT SEARCH */}
      {activeTab === 'RETURNING_PATIENTS' && (
        <div className="bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-clinical-navy flex items-center gap-2">
                <Search className="w-4 h-4 text-clinical-teal" />
                <span>Returning Patient Identification & Electronic History</span>
              </h2>
              <p className="text-xs text-clinical-secondary mt-0.5">
                Quickly locate registered patients by Name, Phone, or Patient ID to prefill records and review prior visits.
              </p>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Patient Name (e.g. Rahul), Phone (+91 98765...), or ID (PT-1001)..."
              className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-1 focus:ring-clinical-teal"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
            {(searchQuery.length >= 2 ? searchResults : [
              { id: 'PT-1001', fullName: 'Rahul Sharma', age: 34, gender: 'MALE', contactPhone: '+91 98765 43210', preferredLanguage: 'hi', registeredAt: '2026-11-20', totalVisits: 3, lastVisitDate: '28 Nov 2026', lastVisitReason: 'High fever, severe headache and fatigue', lastDoctor: 'Dr. Ramesh Mehta' },
              { id: 'PT-1002', fullName: 'Sunita Devi', age: 58, gender: 'FEMALE', contactPhone: '+91 98111 22334', preferredLanguage: 'pa', registeredAt: '2026-11-15', totalVisits: 2, lastVisitDate: '25 Nov 2026', lastVisitReason: 'Joint Pain (Knee osteoarthritis)', lastDoctor: 'Dr. Harpreet Kaur' },
              { id: 'PT-1003', fullName: 'Manoj Kumar Roy', age: 47, gender: 'MALE', contactPhone: '+91 94333 55667', preferredLanguage: 'bn', registeredAt: '2026-11-10', totalVisits: 1, lastVisitDate: '10 Nov 2026', lastVisitReason: 'Type 2 Diabetes Routine Checkup', lastDoctor: 'Dr. Anjali Sen' },
            ]).map((pt: any) => (
              <div
                key={pt.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-blue-50/30 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono font-bold text-xs text-clinical-blue">{pt.id}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                      {pt.totalVisits || 1} Visits
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-clinical-navy">{pt.fullName}</h3>
                  <div className="text-xs text-slate-600 mt-1">
                    {pt.age} yrs • {pt.gender} • {pt.contactPhone}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-2 p-2 rounded-lg bg-white border border-slate-100">
                    <span className="font-semibold block text-slate-700">Last Visit: {pt.lastVisitDate}</span>
                    <span>{pt.lastVisitReason}</span>
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => handleSelectReturningPatient(pt)}
                    className="flex-1 py-1.5 px-3 bg-clinical-teal hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Select for New Visit</span>
                  </button>
                  <button
                    onClick={async () => {
                      const hist = await api.getPatientHistory(pt.id);
                      setPatientHistoryModal(hist);
                    }}
                    className="p-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold"
                    title="View Past Medical Visits"
                  >
                    <History className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: ONLINE APPOINTMENTS CHECK-IN */}
      {activeTab === 'APPOINTMENTS' && (
        <div className="bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-clinical-navy flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-amber-600" />
                <span>Scheduled Online Appointments</span>
              </h2>
              <p className="text-xs text-clinical-secondary mt-0.5">
                Verify patients who booked appointments online and check them in to issue live queue tokens.
              </p>
            </div>
            <button
              onClick={() => navigate('/book-appointment')}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-colors"
            >
              + Book New Appointment
            </button>
          </div>

          <div className="space-y-3">
            {appointments.map((apt: any) => (
              <div
                key={apt.id || apt.bookingReference}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono font-bold text-xs text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                      {apt.bookingReference}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      apt.status === 'CHECKED_IN' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                    }`}>
                      {apt.status}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-clinical-navy">{apt.patientName}</h3>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {apt.patientPhone} • {apt.departmentName} • {apt.doctorName}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-3">
                    <span>📅 {apt.appointmentDate} at {apt.timeSlot}</span>
                    <span>Reason: {apt.symptoms || 'General'}</span>
                  </div>
                </div>

                <div>
                  {apt.status === 'BOOKED' ? (
                    <button
                      onClick={() => checkInAppointmentMutation.mutate(apt.bookingReference)}
                      disabled={checkInAppointmentMutation.isPending}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Check-In & Issue Token</span>
                    </button>
                  ) : (
                    <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Already In Queue</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: PATIENT ASSISTANCE ROSTER */}
      {activeTab === 'ASSISTANCE_ROSTER' && (
        <div className="bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle">
          <div className="flex items-center justify-between pb-3 border-b border-clinical-border mb-4">
            <div>
              <h2 className="text-base font-bold text-clinical-navy flex items-center gap-2">
                <HandHelping className="w-4 h-4 text-purple-700" />
                <span>Hospital Navigation Assistance Roster</span>
              </h2>
              <p className="text-xs text-clinical-secondary mt-0.5">
                Patients with limited mobility, visual difficulties, elderly status, or non-smartphones requiring assistance.
              </p>
            </div>
            <button
              onClick={() => refetchAssistance()}
              className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
            >
              Refresh
            </button>
          </div>

          {assistanceRoster.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              No patients currently requesting assistance.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {assistanceRoster.map((patient: any) => (
                <div
                  key={patient.patientId}
                  className="p-4 rounded-xl border border-purple-200 bg-purple-50/30 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-mono font-bold text-xs text-purple-900">{patient.token}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          patient.assistanceStatus === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800 animate-pulse'
                        }`}
                      >
                        {patient.assistanceStatus}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-clinical-navy">{patient.patientName}</h3>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {patient.age} yrs • {patient.gender} • Language: {patient.preferredLanguage.toUpperCase()}
                    </div>

                    <div className="mt-2 text-xs space-y-1 text-slate-700">
                      <div>
                        <span className="font-semibold text-purple-900">Destination:</span>{' '}
                        {patient.destination} ({patient.currentDepartment}, {patient.currentFloor})
                      </div>
                      <div>
                        <span className="font-semibold text-purple-900">Mode:</span>{' '}
                        {patient.assistancePreference}
                      </div>
                    </div>
                  </div>

                  {patient.assistanceStatus === 'PENDING' && (
                    <div className="mt-3 flex justify-end">
                      <button
                        onClick={() =>
                          completeAssistanceMutation.mutate({
                            patientId: patient.patientId,
                            escort: 'Reception Staff (Priya Verma)',
                          })
                        }
                        disabled={completeAssistanceMutation.isPending}
                        className="px-3.5 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Mark Assistance Provided</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Patient History Modal */}
      {patientHistoryModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b">
              <div>
                <h3 className="text-base font-bold text-clinical-navy">
                  Patient Medical History
                </h3>
                <span className="text-xs text-slate-500">
                  {patientHistoryModal.patient.fullName} ({patientHistoryModal.patient.id})
                </span>
              </div>
              <button
                onClick={() => setPatientHistoryModal(null)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold"
              >
                ×
              </button>
            </div>

            <div className="space-y-3">
              {patientHistoryModal.history.map((v: any) => (
                <div key={v.visitId} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                  <div className="flex justify-between font-bold text-slate-800 mb-1">
                    <span>{v.date}</span>
                    <span className="text-clinical-blue">{v.doctorName} ({v.specialization})</span>
                  </div>
                  <div className="text-slate-600">Reason: {v.reason}</div>
                  {v.referralNotes && (
                    <div className="text-amber-800 bg-amber-50 p-1.5 rounded mt-1.5 font-medium">
                      Specialist Note: {v.referralNotes}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <button
              onClick={() => setPatientHistoryModal(null)}
              className="w-full py-2 bg-slate-800 text-white rounded-xl text-xs font-bold"
            >
              Close History
            </button>
          </div>
        </div>
      )}

      {/* Printable Physical Queue Slip Modal */}
      {successData && (
        <PhysicalQueueTicketModal
          isOpen={showPrintTicket}
          onClose={() => setShowPrintTicket(false)}
          tokenData={{
            hospitalName: 'FlowCare Central Multi-Specialty Hospital',
            token: successData.token,
            patientName: successData.patientId,
            departmentName: successData.departmentName,
            departmentCode: successData.departmentCode || 'GM',
            floor: '1st Floor, Wing A',
            roomOrCounter: successData.roomLocation || 'Room 103',
            doctorName: successData.doctorName,
            registeredAt: new Date().toLocaleTimeString(),
            estimatedWaitMinutes: successData.estimatedWaitMinutes,
            preferredLanguage: (successData as any).preferredLanguage || 'hi',
            portalUrl: `/patient/visit/${successData.accessToken || 'demo-access-token'}`,
          }}
        />
      )}
    </div>
  );
};
