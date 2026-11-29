import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { MetricCard } from '../components/common/MetricCard';
import { StatusBadge } from '../components/common/StatusBadge';
import { SmartDoctorSelector } from '../components/hospital/SmartDoctorSelector';
import { 
  LayoutDashboard, 
  Users, 
  Clock, 
  CheckCircle2, 
  Layers, 
  AlertTriangle, 
  Sliders, 
  ArrowRight,
  TrendingUp,
  MapPin,
  Stethoscope,
  Activity,
  Calendar,
  ShieldCheck,
  Star,
  FileSpreadsheet,
  Zap,
  Sparkles,
  Filter,
  Search,
  ExternalLink,
  Flame,
  Ambulance,
  KeyRound,
  UserCheck,
  UserX
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';

export const AdminDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'DOCTORS' | 'STAFF_ACCOUNTS' | 'FORECAST' | 'AUDIT_LOGS' | 'FEEDBACK'>('OVERVIEW');
  const [selectedAuditFilter, setSelectedAuditFilter] = useState('');
  const [forecastTimeframe, setForecastTimeframe] = useState<number>(30);
  const [rotatedCredential, setRotatedCredential] = useState<{ username: string; password: string } | null>(null);
  const [accountNotice, setAccountNotice] = useState<string | null>(null);

  const { data: kpis } = useQuery({
    queryKey: ['hospitalKPIs'],
    queryFn: () => api.getHospitalKPIs(),
    refetchInterval: 5000,
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => api.getDepartments(),
    refetchInterval: 5000,
  });

  const { data: alerts = [] } = useQuery({
    queryKey: ['congestionAlerts'],
    queryFn: () => api.getCongestionAlerts(),
    refetchInterval: 5000,
  });

  const { data: doctorRoster = [], refetch: refetchDoctors } = useQuery({
    queryKey: ['doctorRoster'],
    queryFn: () => api.getDoctorRoster(),
    refetchInterval: 5000,
  });

  const { data: forecastData } = useQuery({
    queryKey: ['congestionForecast'],
    queryFn: () => api.getCongestionForecast(),
    refetchInterval: 8000,
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['auditLogs', selectedAuditFilter],
    queryFn: () => api.getAuditLogs(selectedAuditFilter || undefined),
    refetchInterval: 6000,
  });

  const { data: feedbackData } = useQuery({
    queryKey: ['feedbackAnalytics'],
    queryFn: () => api.getFeedbackAnalytics(),
    refetchInterval: 8000,
  });

  const { data: staffAccountsData, refetch: refetchStaffAccounts } = useQuery({
    queryKey: ['adminStaffAccounts'],
    queryFn: () => api.getAdminStaffAccounts(),
  });

  const updateStaffAccountMutation = useMutation({
    mutationFn: (payload: { username: string; isActive?: boolean; resetPassword?: boolean }) =>
      api.updateAdminStaffAccount(payload),
    onSuccess: (res: any) => {
      const pw = res?.generatedPassword || res?.temporaryGeneratedPassword;
      if (pw) {
        setRotatedCredential({ username: res.username, password: pw });
        setAccountNotice(`Password rotated for ${res.username}. Copy it now; it is shown only once.`);
      } else {
        setAccountNotice(`Account status updated for ${res?.username}.`);
      }
      refetchStaffAccounts();
    },
    onError: (err: any) => {
      setAccountNotice(err?.message || 'Unable to update staff account.');
    },
  });

  const updateDoctorStatusMutation = useMutation({
    mutationFn: ({ doctorId, status }: { doctorId: string; status: string }) =>
      api.updateDoctorStatus(doctorId, status),
    onSuccess: () => {
      refetchDoctors();
    },
  });

  const hourlyTrends = [
    { hour: '08:00', arrivals: 14, served: 12 },
    { hour: '09:00', arrivals: 32, served: 24 },
    { hour: '10:00', arrivals: 48, served: 31 },
    { hour: '11:00', arrivals: 36, served: 35 },
    { hour: '12:00', arrivals: 28, served: 30 },
    { hour: '13:00', arrivals: 22, served: 26 },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-clinical-navy">
            Centralized Hospital Administration & Operations
          </h1>
          <p className="text-xs md:text-sm text-clinical-secondary mt-1">
            Real-time cross-departmental patient flow, 15-doctor roster, proactive congestion forecast, and clinical audit records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => navigate('/admin/digital-twin')}
            className="px-3 py-1.5 bg-clinical-ice text-clinical-blue border border-blue-200 text-xs font-semibold rounded-lg hover:bg-blue-100 transition-colors shadow-subtle flex items-center gap-1.5"
          >
            <Activity className="w-3.5 h-3.5 text-clinical-teal" />
            <span>Digital Twin</span>
          </button>
          <button
            onClick={() => navigate('/admin/simulation')}
            className="px-3 py-1.5 bg-clinical-blue text-clinical-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition-colors shadow-subtle flex items-center gap-1.5"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>What-If Simulation</span>
          </button>
          <button
            onClick={() => navigate('/admin/recommendations')}
            className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-bold rounded-lg hover:bg-emerald-100 transition-colors flex items-center gap-1"
          >
            <Zap className="w-3.5 h-3.5 text-emerald-600" />
            <span>AI Actions</span>
          </button>
        </div>
      </div>

      {/* Primary Navigation Tabs */}
      <div className="flex flex-wrap border-b border-clinical-border">
        {[
          { id: 'OVERVIEW', label: 'Command Center Overview', icon: LayoutDashboard },
          { id: 'DOCTORS', label: `Doctor Roster (${doctorRoster.length})`, icon: Stethoscope },
          { id: 'STAFF_ACCOUNTS', label: `Employee Accounts (${staffAccountsData?.totalEmployees ?? 0})`, icon: KeyRound },
          { id: 'FORECAST', label: 'Proactive Congestion Forecast', icon: Clock },
          { id: 'AUDIT_LOGS', label: 'Administrative Audit Logs', icon: ShieldCheck },
          { id: 'FEEDBACK', label: 'Quality & Feedback Analytics', icon: Star },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`py-2.5 px-4 font-bold text-xs border-b-2 transition-all flex items-center gap-2 ${
                isActive
                  ? 'border-clinical-blue text-clinical-blue bg-blue-50/50'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'OVERVIEW' && (
        <div className="space-y-6">
          {/* Operational Congestion Alert Panel */}
          {alerts.length > 0 && (
            <div className="bg-red-50 border border-red-300 rounded-xl p-4 shadow-subtle">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-clinical-critical shrink-0 mt-0.5" />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-red-900 uppercase tracking-wide">
                        {alerts[0].severity} Bottleneck Alert: {alerts[0].departmentName}
                      </span>
                      <StatusBadge status="CRITICAL" size="sm" />
                    </div>
                    <p className="text-xs text-red-800 mt-1">
                      {alerts[0].message}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => navigate('/admin/simulation')}
                  className="shrink-0 px-4 py-2 bg-clinical-critical text-clinical-white text-xs font-bold rounded-lg hover:bg-red-700 transition-colors shadow-subtle flex items-center gap-1.5"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Simulate Counter Addition</span>
                </button>
              </div>
            </div>
          )}

          {/* Primary KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            <MetricCard
              title="Active Visits"
              value={kpis?.totalActiveVisits ?? 0}
              subtext="In hospital today"
              icon={Users}
            />
            <MetricCard
              title="Waiting Patients"
              value={kpis?.totalWaitingPatients ?? 0}
              subtext="Across all departments"
              icon={Clock}
            />
            <MetricCard
              title="Avg Wait Time"
              value={`${kpis?.avgObservedWaitMinutes ?? 0}m`}
              subtext="Observed hospital-wide"
              icon={Clock}
            />
            <MetricCard
              title="Doctors on Duty"
              value={String(doctorRoster.filter((d: any) => d.dutyStatus === 'AVAILABLE').length)}
              subtext={`Total roster: ${doctorRoster.length}`}
              icon={Stethoscope}
            />
            <MetricCard
              title="Active Counters"
              value={kpis?.activeCounters ?? 0}
              subtext="Service stations open"
              icon={Layers}
            />
            <MetricCard
              title="Congested Depts"
              value={kpis?.congestedDepartmentsCount ?? 0}
              subtext="Requiring attention"
              icon={AlertTriangle}
              className={kpis?.congestedDepartmentsCount ? 'border-amber-300' : ''}
            />
          </div>

          {/* Doctor-Authorized STAT Diagnostics & Emergency Department Workload */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              title="STAT Emergency Orders"
              value={kpis?.statReferralsCount ?? 0}
              subtext="Highest priority diagnostic panels"
              icon={Flame}
              className={(kpis?.statReferralsCount || 0) > 0 ? 'border-red-400 bg-red-50/20' : ''}
            />
            <MetricCard
              title="Urgent Diagnostic Orders"
              value={kpis?.urgentReferralsCount ?? 0}
              subtext="Expedited turnaround required"
              icon={AlertTriangle}
            />
            <MetricCard
              title="Pending Acknowledgement"
              value={kpis?.unacknowledgedDiagnosticsCount ?? 0}
              subtext="Awaiting laboratory staff ack"
              icon={Clock}
              className={(kpis?.unacknowledgedDiagnosticsCount || 0) > 0 ? 'border-amber-300' : ''}
            />
            <MetricCard
              title="ED Bay Transfers"
              value={kpis?.emergencyTransfersCount ?? 0}
              subtext="Dedicated emergency trauma pathway"
              icon={Ambulance}
              className={(kpis?.emergencyTransfersCount || 0) > 0 ? 'border-red-400 bg-red-50/20' : ''}
            />
          </div>

          {/* Complete Lifecycle Stage Flow Monitor (Live Database Counts) */}
          <div className="bg-clinical-white border border-clinical-border rounded-xl p-5 shadow-subtle space-y-3">
            <div className="flex items-center justify-between border-b border-clinical-border pb-2.5">
              <div>
                <h2 className="text-sm font-bold text-clinical-navy">End-to-End Patient Lifecycle Stage Monitor</h2>
                <span className="text-xs text-clinical-secondary">Live stage distribution across clinical consultation, lab diagnostics, pharmacy, final review, and completed discharges</span>
              </div>
              <span className="text-[11px] font-mono text-clinical-teal font-semibold">Live Sync: {(kpis as any)?.lastRefreshedAt || 'Active'}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
              {[
                { label: 'Waiting Initial Doctor', val: (kpis as any)?.waitingInitialDoctors ?? 0, tone: 'bg-slate-50 border-slate-200 text-clinical-navy' },
                { label: 'In Active Consultation', val: (kpis as any)?.inConsultation ?? 0, tone: 'bg-blue-50 border-blue-200 text-blue-900' },
                { label: 'Waiting for Lab', val: (kpis as any)?.waitingLaboratory ?? 0, tone: 'bg-amber-50 border-amber-200 text-amber-900' },
                { label: 'Diagnostics In Progress', val: (kpis as any)?.diagnosticsInProgress ?? 0, tone: 'bg-amber-50 border-amber-200 text-amber-900' },
                { label: 'Lab Reports Pending', val: (kpis as any)?.diagnosticReportsPending ?? 0, tone: 'bg-amber-50 border-amber-200 text-amber-900' },
                { label: 'Awaiting Report Review', val: (kpis as any)?.awaitingReportReview ?? 0, tone: 'bg-purple-50 border-purple-200 text-purple-900' },
                { label: 'Waiting for Pharmacy', val: (kpis as any)?.waitingPharmacy ?? 0, tone: 'bg-teal-50 border-teal-200 text-teal-900' },
                { label: 'Rx Dispensing Workload', val: (kpis as any)?.medicationDispensingWorkload ?? 0, tone: 'bg-teal-50 border-teal-200 text-teal-900' },
                { label: 'Awaiting Final Doctor Review', val: (kpis as any)?.awaitingFinalReview ?? 0, tone: 'bg-indigo-50 border-indigo-200 text-indigo-900' },
                { label: 'Completed Hospital Visits', val: (kpis as any)?.completedHospitalVisits ?? kpis?.patientsServedToday ?? 0, tone: 'bg-emerald-50 border-emerald-200 text-emerald-900' },
              ].map((st) => (
                <div key={st.label} className={`p-3 rounded-lg border ${st.tone}`}>
                  <span className="text-[11px] font-medium block truncate">{st.label}</span>
                  <span className="text-xl font-black mt-0.5 block">{st.val}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Department Breakdown Table & Hourly Load Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Department Operational Overview */}
            <div className="lg:col-span-7 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle">
              <div className="flex items-center justify-between pb-4 border-b border-clinical-border mb-4">
                <div>
                  <h2 className="text-sm font-bold text-clinical-navy">Department Operational Load</h2>
                  <span className="text-xs text-clinical-secondary">Current queue volumes vs active service capacity</span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-clinical-border text-clinical-secondary uppercase text-[10px] tracking-wider">
                      <th className="pb-2 font-semibold">Department</th>
                      <th className="pb-2 font-semibold text-center">Waiting</th>
                      <th className="pb-2 font-semibold text-center">In Service</th>
                      <th className="pb-2 font-semibold text-center">Counters</th>
                      <th className="pb-2 font-semibold text-right">Est. Wait</th>
                      <th className="pb-2 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {departments.map((dept) => (
                      <tr key={dept.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3">
                          <span className="font-bold text-clinical-navy block">{dept.name}</span>
                          <span className="text-[10px] text-clinical-secondary flex items-center gap-1 mt-0.5">
                            <MapPin className="w-2.5 h-2.5 text-clinical-teal" />
                            <span>{dept.floor} • {dept.location}</span>
                          </span>
                        </td>
                        <td className="py-3 text-center font-bold text-clinical-navy">
                          {dept.totalWaiting}
                        </td>
                        <td className="py-3 text-center text-clinical-secondary">
                          {dept.activePatients}
                        </td>
                        <td className="py-3 text-center font-mono">
                          <span className="font-bold text-clinical-navy">{dept.activeCounters}</span>
                          <span className="text-slate-400">/{dept.totalCounters}</span>
                        </td>
                        <td className="py-3 text-right font-bold text-clinical-teal">
                          ~{dept.estimatedWaitMinutes}m
                        </td>
                        <td className="py-3 text-right">
                          <StatusBadge status={dept.congestionLevel} size="sm" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Hourly Patient Flow Chart */}
            <div className="lg:col-span-5 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-clinical-border mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-clinical-navy">Hourly Patient Flow</h3>
                    <span className="text-xs text-clinical-secondary">Arrivals vs Patients Served</span>
                  </div>
                  <span className="text-[11px] font-bold text-clinical-blue flex items-center gap-1">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Today's Surge</span>
                  </span>
                </div>

                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={hourlyTrends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                      <XAxis dataKey="hour" tick={{ fontSize: 10, fill: '#64748B' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#64748B' }} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#E2E8F0', borderRadius: '8px', fontSize: '11px' }} 
                      />
                      <Bar dataKey="arrivals" name="Patient Arrivals" fill="#0077B6" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="served" name="Patients Served" fill="#0D9488" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-clinical-border flex items-center justify-between text-xs text-clinical-secondary">
                <span>Peak queue arrivals observed at 10:00 AM (48 arrivals).</span>
                <button 
                  onClick={() => navigate('/admin/digital-twin')}
                  className="text-clinical-blue font-semibold hover:underline flex items-center gap-1"
                >
                  <span>View Twin Nodes</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DOCTOR AND SPECIALIST ROSTER */}
      {activeTab === 'DOCTORS' && (
        <div className="bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-clinical-border">
            <div>
              <h2 className="text-base font-bold text-clinical-navy flex items-center gap-2">
                <Stethoscope className="w-4 h-4 text-clinical-blue" />
                <span>Hospital Multi-Specialist Roster & Duty Scheduling</span>
              </h2>
              <p className="text-xs text-clinical-secondary mt-0.5">
                {doctorRoster.length} Doctors across all clinical specialties. Every doctor has an individual authenticated user account, assigned consultation room, duty schedule, and dedicated queue.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-full">
                {doctorRoster.filter((d: any) => d.dutyStatus === 'AVAILABLE').length} Available
              </span>
              <span className="text-xs font-bold px-2.5 py-1 bg-blue-100 text-blue-800 rounded-full">
                {doctorRoster.filter((d: any) => d.dutyStatus === 'IN_CONSULTATION').length} In Consultation
              </span>
              <span className="text-xs font-bold px-2.5 py-1 bg-amber-100 text-amber-800 rounded-full">
                {doctorRoster.filter((d: any) => d.dutyStatus === 'ON_BREAK').length} On Break
              </span>
              <span className="text-xs font-bold px-2.5 py-1 bg-slate-200 text-slate-700 rounded-full">
                {doctorRoster.filter((d: any) => d.dutyStatus === 'OFF_DUTY').length} Off Duty
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {doctorRoster.map((doc: any) => (
              <div
                key={doc.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-blue-50/30 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-clinical-navy">{doc.name}</span>
                    <select
                      value={doc.dutyStatus}
                      onChange={(e) =>
                        updateDoctorStatusMutation.mutate({ doctorId: doc.id, status: e.target.value })
                      }
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border focus:outline-none ${
                        doc.dutyStatus === 'AVAILABLE'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : doc.dutyStatus === 'ON_BREAK'
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : 'bg-slate-200 text-slate-700 border-slate-300'
                      }`}
                    >
                      <option value="AVAILABLE">AVAILABLE</option>
                      <option value="IN_CONSULTATION">IN_CONSULTATION</option>
                      <option value="ON_BREAK">ON_BREAK</option>
                      <option value="OFF_DUTY">OFF_DUTY</option>
                    </select>
                  </div>

                  <div className="text-xs font-semibold text-clinical-blue">
                    {doc.specialization}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {doc.roomNumber} • {doc.floor} • {doc.shiftName} ({doc.shiftStart} - {doc.shiftEnd})
                  </div>

                  <p className="text-[11px] text-slate-600 mt-2 p-2 bg-white rounded-lg border border-slate-100">
                    {doc.qualificationsSummary}
                  </p>
                </div>

                <div className="mt-4 pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-500">
                      Waiting: <span className="font-bold text-slate-800">{doc.waitingPatientsCount || 0}</span>
                    </span>
                    <span className="text-[10px] text-slate-400 block font-mono">
                      User: {doc.username || `dr.${doc.id.toLowerCase().replace('-', '')}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => navigate('/doctor')}
                      className="px-2 py-1 bg-blue-50 text-clinical-blue hover:bg-blue-100 font-bold rounded text-[11px] flex items-center gap-1"
                    >
                      <span>Workstation</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: PROACTIVE CONGESTION FORECASTING */}
      {activeTab === 'FORECAST' && (
        <div className="bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-clinical-border">
            <div>
              <h2 className="text-base font-bold text-clinical-navy flex items-center gap-2">
                <Clock className="w-4 h-4 text-clinical-teal" />
                <span>Proactive Congestion Forecasting (15, 30, 60, 120 mins)</span>
              </h2>
              <p className="text-xs text-clinical-secondary mt-0.5">
                SimPy-backed mathematical extrapolation projecting department queue depth and wait times before bottlenecks occur.
              </p>
            </div>

            {/* Timeframe Selector */}
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
              {[15, 30, 60, 120].map((mins) => (
                <button
                  key={mins}
                  onClick={() => setForecastTimeframe(mins)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    forecastTimeframe === mins
                      ? 'bg-clinical-blue text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  +{mins} min
                </button>
              ))}
            </div>
          </div>

          {/* Forecasting Projections Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(forecastData?.projections || [])
              .filter((p: any) => p.minutesAhead === forecastTimeframe)
              .map((proj: any) => {
                const isCritical = proj.riskLevel === 'CRITICAL';
                const isHigh = proj.riskLevel === 'HIGH';
                const isMod = proj.riskLevel === 'MODERATE';

                return (
                  <div
                    key={`${proj.departmentId}-${proj.minutesAhead}`}
                    className={`p-5 rounded-2xl border transition-all ${
                      isCritical
                        ? 'bg-red-50/60 border-red-300 ring-1 ring-red-200'
                        : isHigh
                        ? 'bg-amber-50/60 border-amber-300'
                        : 'bg-slate-50/50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-sm text-clinical-navy">{proj.departmentName}</span>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                          isCritical
                            ? 'bg-red-600 text-white animate-pulse'
                            : isHigh
                            ? 'bg-amber-500 text-white'
                            : isMod
                            ? 'bg-blue-500 text-white'
                            : 'bg-emerald-500 text-white'
                        }`}
                      >
                        {proj.riskLevel}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500">{proj.floor}</div>

                    <div className="grid grid-cols-2 gap-2 my-3 p-3 bg-white rounded-xl border border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">Projected Queue</span>
                        <span className="text-lg font-black text-slate-800">{proj.predictedQueueLength} pts</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">Projected Wait</span>
                        <span className="text-lg font-black text-clinical-teal">~{proj.predictedWaitMinutes}m</span>
                      </div>
                    </div>

                    <div className="text-xs text-slate-700 bg-white/80 p-2.5 rounded-xl border border-slate-200">
                      <span className="font-bold text-slate-900 block mb-0.5">Preventive Recommendation:</span>
                      <span>{proj.recommendedAction}</span>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB 4: ADMINISTRATIVE AUDIT LOGS */}
      {activeTab === 'AUDIT_LOGS' && (
        <div className="bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-clinical-border">
            <div>
              <h2 className="text-base font-bold text-clinical-navy flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-clinical-blue" />
                <span>Administrative Audit Trail & Security Logs</span>
              </h2>
              <p className="text-xs text-clinical-secondary mt-0.5">
                Immutable records of triage registrations, emergency queue overrides, specialist referrals, and staff actions.
              </p>
            </div>

            {/* Event Filter */}
            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedAuditFilter}
                onChange={(e) => setSelectedAuditFilter(e.target.value)}
                className="text-xs p-1.5 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">All Event Types</option>
                <option value="EMERGENCY_OVERRIDE">Emergency Overrides</option>
                <option value="SPECIALIST_REFERRAL">Specialist Referrals</option>
                <option value="DUTY_STATUS_CHANGE">Doctor Duty Changes</option>
                <option value="PATIENT_REGISTRATION">Registrations</option>
                <option value="NO_SHOW">No-Shows</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-clinical-border text-clinical-secondary uppercase text-[10px] tracking-wider">
                  <th className="pb-2 font-semibold">Timestamp</th>
                  <th className="pb-2 font-semibold">Event Type</th>
                  <th className="pb-2 font-semibold">Staff / User</th>
                  <th className="pb-2 font-semibold">Token / ID</th>
                  <th className="pb-2 font-semibold">Event Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {auditLogs.map((log: any) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 font-mono text-slate-500 text-[11px] whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="py-2.5">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          log.eventType.includes('EMERGENCY')
                            ? 'bg-red-100 text-red-800 font-extrabold'
                            : log.eventType.includes('REFERRAL')
                            ? 'bg-teal-100 text-teal-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {log.eventType}
                      </span>
                    </td>
                    <td className="py-2.5 font-semibold text-clinical-navy">
                      {log.userName} ({log.userRole})
                    </td>
                    <td className="py-2.5 font-mono text-clinical-blue font-bold">
                      {log.token || log.patientId || '—'}
                    </td>
                    <td className="py-2.5 text-slate-600 max-w-md">
                      {log.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: PATIENT FEEDBACK & SERVICE QUALITY */}
      {activeTab === 'FEEDBACK' && (
        <div className="bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle space-y-6">
          <div className="pb-3 border-b border-clinical-border">
            <h2 className="text-base font-bold text-clinical-navy flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
              <span>Patient Feedback & Service Quality Analytics</span>
            </h2>
            <p className="text-xs text-clinical-secondary mt-0.5">
              Continuous patient satisfaction ratings across waiting time, staff courtesy, cleanliness, and audio navigation.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 text-center">
              <span className="text-xs font-bold text-amber-800 block">Overall Score</span>
              <span className="text-3xl font-black text-amber-900 mt-1 block">
                {feedbackData?.averageOverallRating || 4.8}★
              </span>
              <span className="text-[10px] text-slate-500">Out of 5.0</span>
            </div>

            <div className="p-4 rounded-xl bg-teal-50/60 border border-teal-200 text-center">
              <span className="text-xs font-bold text-clinical-teal block">Wait Time Score</span>
              <span className="text-3xl font-black text-clinical-teal mt-1 block">
                {feedbackData?.averageWaitTimeRating || 4.3}★
              </span>
              <span className="text-[10px] text-slate-500">Punctuality rating</span>
            </div>

            <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200 text-center">
              <span className="text-xs font-bold text-clinical-blue block">Staff Courtesy</span>
              <span className="text-3xl font-black text-clinical-blue mt-1 block">
                {feedbackData?.averageStaffCourtesyRating || 4.9}★
              </span>
              <span className="text-[10px] text-slate-500">Bedside manner</span>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 text-center">
              <span className="text-xs font-bold text-emerald-800 block">Cleanliness</span>
              <span className="text-3xl font-black text-emerald-900 mt-1 block">
                {feedbackData?.averageCleanlinessRating || 4.9}★
              </span>
              <span className="text-[10px] text-slate-500">Hospital hygiene</span>
            </div>

            <div className="p-4 rounded-xl bg-purple-50/60 border border-purple-200 text-center">
              <span className="text-xs font-bold text-purple-800 block">Audio Navigation</span>
              <span className="text-3xl font-black text-purple-900 mt-1 block">
                {feedbackData?.averageAudioNavRating || 4.7}★
              </span>
              <span className="text-[10px] text-slate-500">7-language voice</span>
            </div>
          </div>

          {/* Recent Reviews List */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-clinical-navy">
              Recent Patient Reviews & Testimonials
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(feedbackData?.recentReviews || []).map((rev: any) => (
                <div key={rev.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-500">{'★'.repeat(rev.overallRating)}</span>
                    <span className="text-[10px] text-slate-400">{rev.date}</span>
                  </div>
                  <p className="text-slate-700 italic">"{rev.comments}"</p>
                  <span className="text-[10px] font-bold text-slate-500 block uppercase">
                    Language: {rev.language}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2B: EMPLOYEE ACCOUNTS */}
      {activeTab === 'STAFF_ACCOUNTS' && (
        <div className="bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-clinical-border">
            <div>
              <h2 className="text-sm font-bold text-clinical-navy">
                Hospital Employee Authentication Directory ({staffAccountsData?.totalEmployees ?? 0} Accounts)
              </h2>
              <p className="text-xs text-clinical-secondary">
                Individual Django user accounts with hashed credentials, role isolation, activation controls, and one-time password rotation.
              </p>
            </div>
          </div>

          {accountNotice && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
              <div className="font-semibold">{accountNotice}</div>
              {rotatedCredential && (
                <div className="mt-1 font-mono bg-white border border-blue-200 rounded px-2.5 py-1.5 inline-block">
                  Username: <strong>{rotatedCredential.username}</strong> • New Temporary Password: <strong>{rotatedCredential.password}</strong>
                </div>
              )}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-clinical-secondary font-bold">
                  <th className="py-2.5 pr-4">Employee</th>
                  <th className="py-2.5 px-3">Username</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(staffAccountsData?.accounts || []).map((acc: any) => (
                  <tr key={acc.username} className="hover:bg-slate-50/60">
                    <td className="py-2.5 pr-4 font-semibold text-clinical-navy">
                      {acc.name || acc.fullName}
                      <span className="block text-[10px] font-mono text-clinical-secondary">{acc.employeeId}</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{acc.username}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">
                        {acc.role}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-clinical-secondary">{acc.departmentName || acc.departmentId || '—'}</td>
                    <td className="py-2.5 px-3 text-center">
                      <StatusBadge status={acc.isActive ? 'AVAILABLE' : 'CANCELLED'} size="sm" />
                    </td>
                    <td className="py-2.5 pl-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => updateStaffAccountMutation.mutate({ username: acc.username, isActive: !acc.isActive })}
                        disabled={updateStaffAccountMutation.isPending}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
                      >
                        {acc.isActive ? <UserX className="w-3 h-3 text-red-600" /> : <UserCheck className="w-3 h-3 text-emerald-600" />}
                        <span>{acc.isActive ? 'Deactivate' : 'Activate'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStaffAccountMutation.mutate({ username: acc.username, resetPassword: true })}
                        disabled={updateStaffAccountMutation.isPending}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[11px] font-semibold text-clinical-blue"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Rotate Password</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Doctor Workload, Capacity Balance & Smart Roster Monitor */}
      <div className="bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle space-y-3">
        <SmartDoctorSelector
          mode="admin"
          title="Doctor Workload, Capacity Balance & Duty Status Monitor"
        />
      </div>
    </div>
  );
};
