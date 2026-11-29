import { apiClient } from '../client';
import {
  FlowCareApiService,
  RegisterVisitPayload,
  RegisterVisitResponse,
  PatientPortalData,
  CompleteConsultationPayload,
} from '../contracts';
import {
  User,
  Department,
  QueueEntry,
  Doctor,
  DepartmentMetrics,
  CongestionAlert,
  ServiceCounter,
  Staff,
  SimulationInput,
  SimulationResult,
  Recommendation,
  HospitalKPIs,
} from '../../types';

export class RealFlowCareApi implements FlowCareApiService {
  async login(credentials: { username: string; password: string }): Promise<{ token: string; user: User }> {
    const res = await apiClient.post('/auth/login/', credentials);
    if (res.data.token) {
      localStorage.setItem('flowcare_auth_token', res.data.token);
    }
    return res.data;
  }

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout/');
    } catch {
      // Clear local session regardless of network hiccup
    }
  }

  async getCurrentUser(): Promise<User> {
    const res = await apiClient.get('/auth/me/');
    return res.data;
  }

  async registerVisit(payload: RegisterVisitPayload): Promise<RegisterVisitResponse> {
    const res = await apiClient.post('/visits/register/', payload);
    return res.data;
  }

  async getPatientPortalData(accessToken: string): Promise<PatientPortalData> {
    const res = await apiClient.get(`/patient/portal/${accessToken}/`);
    return res.data;
  }

  async getDepartments(): Promise<Department[]> {
    const res = await apiClient.get('/departments/');
    return res.data;
  }

  async getDepartmentQueue(departmentId: string): Promise<{ departmentId: string; queue: QueueEntry[] }> {
    const res = await apiClient.get(`/departments/${departmentId}/queue/`);
    return res.data;
  }

  async getDoctors(departmentId?: string): Promise<Doctor[]> {
    const res = await apiClient.get('/doctors/', { params: { department_id: departmentId } });
    return res.data;
  }

  async callPatient(queueId: string): Promise<QueueEntry> {
    const res = await apiClient.post(`/queues/${queueId}/call/`);
    return res.data;
  }

  async startService(queueId: string): Promise<QueueEntry> {
    const res = await apiClient.post(`/queues/${queueId}/start/`);
    return res.data;
  }

  async completeConsultation(payload: CompleteConsultationPayload): Promise<{ success: boolean; nextToken?: string }> {
    const res = await apiClient.post(`/doctor/consultations/${payload.visitId}/complete/`, payload);
    return res.data;
  }

  async doctorDischargeVisit(visitId: string, payload: { finalNotes?: string; finalInstructions?: string; followUpDate?: string; clinicalOverrideReason?: string }): Promise<any> {
    const res = await apiClient.post(`/doctor/visits/${visitId}/discharge/`, payload);
    return res.data;
  }

  async getLaboratoryWorkstation(): Promise<any> {
    const res = await apiClient.get('/laboratory/workstation/');
    return res.data;
  }

  async acknowledgeLaboratoryReferral(referralId: string, staffName?: string): Promise<{ success: boolean; status: string; acknowledgedAt: string }> {
    const res = await apiClient.post(`/laboratory/referrals/${referralId}/acknowledge/`, { staffName });
    return res.data;
  }

  async startLaboratoryProcedure(referralId: string, staffName?: string): Promise<{ success: boolean; status: string }> {
    const res = await apiClient.post(`/laboratory/referrals/${referralId}/start-service/`, { staffName });
    return res.data;
  }

  async finalizeLaboratoryReferral(referralId: string): Promise<any> {
    const res = await apiClient.post(`/laboratory/referrals/${referralId}/finalize/`);
    return res.data;
  }

  async transitionDiagnosticOrder(orderId: string, payload: { action: string; resultValue?: string; unit?: string; referenceRange?: string; findingsNotes?: string; amendmentReason?: string; reason?: string }): Promise<any> {
    const res = await apiClient.post(`/laboratory/orders/${orderId}/transition/`, payload);
    return res.data;
  }

  async uploadDiagnosticReport(orderId: string, file: File): Promise<any> {
    const form = new FormData();
    form.append('file', file);
    const res = await apiClient.post(`/laboratory/orders/${orderId}/upload-report/`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  }

  async reviewDiagnosticResults(referralId: string, doctorName?: string): Promise<{ success: boolean; status: string; reviewedAt: string }> {
    const res = await apiClient.post(`/doctor/referrals/${referralId}/review/`, { doctorName });
    return res.data;
  }

  async getEmergencyTransfers(): Promise<any[]> {
    const res = await apiClient.get('/emergency/transfers/');
    return res.data;
  }

  async acknowledgeEmergencyTransfer(transferId: string, staffName?: string): Promise<{ success: boolean; status: string }> {
    const res = await apiClient.post(`/emergency/transfers/${transferId}/acknowledge/`, { staffName });
    return res.data;
  }

  async laboratoryCheckIn(visitId: string): Promise<QueueEntry> {
    const res = await apiClient.post('/laboratory/check-in/', { visit_id: visitId });
    return res.data;
  }

  async markSampleCollected(visitId: string): Promise<{ success: boolean; status: string }> {
    const res = await apiClient.post(`/diagnostics/${visitId}/sample-collected/`);
    return res.data;
  }

  async markResultsReady(visitId: string, resultsSummary?: string): Promise<{ success: boolean; status: string; followUpDoctor?: string; roomNumber?: string }> {
    const res = await apiClient.post(`/diagnostics/${visitId}/results-ready/`, { resultsSummary });
    return res.data;
  }

  async getPharmacyWorkstation(): Promise<any> {
    const res = await apiClient.get('/pharmacy/workstation/');
    return res.data;
  }

  async acknowledgePrescription(rxId: string): Promise<any> {
    const res = await apiClient.post(`/pharmacy/prescriptions/${rxId}/acknowledge/`);
    return res.data;
  }

  async startPrescriptionVerification(rxId: string): Promise<any> {
    const res = await apiClient.post(`/pharmacy/prescriptions/${rxId}/start-verification/`);
    return res.data;
  }

  async dispensePrescriptionItem(rxId: string, itemId: string, payload: { action: 'DISPENSE' | 'PARTIAL' | 'UNAVAILABLE'; dispensedQuantity?: number; notes?: string }): Promise<any> {
    const res = await apiClient.post(`/pharmacy/prescriptions/${rxId}/items/${itemId}/dispense/`, payload);
    return res.data;
  }

  async completePrescription(rxId: string): Promise<any> {
    const res = await apiClient.post(`/pharmacy/prescriptions/${rxId}/complete/`);
    return res.data;
  }

  async sendPrescriptionForFinalReview(rxId: string, reassignedDoctorId?: string): Promise<any> {
    const res = await apiClient.post(`/pharmacy/prescriptions/${rxId}/send-final-review/`, { reassignedDoctorId });
    return res.data;
  }

  async pharmacyDispense(visitId: string, completeVisit?: boolean): Promise<{ success: boolean; visitCompleted: boolean }> {
    const res = await apiClient.post(`/pharmacy/dispense/${visitId}/`, { mark_visit_completed: completeVisit });
    return res.data;
  }

  async getHospitalKPIs(): Promise<HospitalKPIs> {
    const res = await apiClient.get('/admin/dashboard/');
    return res.data;
  }

  async getDepartmentMetrics(departmentId?: string): Promise<DepartmentMetrics[]> {
    const res = await apiClient.get('/admin/department-metrics/', { params: { department_id: departmentId } });
    return res.data;
  }

  async getCongestionAlerts(): Promise<CongestionAlert[]> {
    const res = await apiClient.get('/admin/alerts/');
    return res.data;
  }

  async getServiceCounters(departmentId?: string): Promise<ServiceCounter[]> {
    const res = await apiClient.get('/admin/counters/', { params: { department_id: departmentId } });
    return res.data;
  }

  async toggleCounter(counterId: string, isActive: boolean, setAsDefault = false): Promise<{ success: boolean; message: string; activeCounters?: number }> {
    const res = await apiClient.post('/admin/counters/', {
      counterId,
      isActive,
      setAsDefault
    });
    return res.data;
  }

  async setDefaultCounterConfig(departmentId?: string): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.post('/admin/counters/', {
      setAsDefault: true,
      departmentId
    });
    return res.data;
  }

  async getStaffResources(departmentId?: string): Promise<Staff[]> {
    const res = await apiClient.get('/admin/staff/', { params: { department_id: departmentId } });
    return res.data;
  }

  async getAdminDoctors(): Promise<any[]> {
    const res = await apiClient.get('/admin/doctors/');
    return res.data;
  }

  async updateAdminDoctor(payload: any): Promise<any> {
    const res = await apiClient.post('/admin/doctors/', payload);
    return res.data;
  }

  async getAdminStaffAccounts(): Promise<{ totalEmployees: number; accounts: any[] }> {
    const res = await apiClient.get('/admin/staff-accounts/');
    return res.data;
  }

  async updateAdminStaffAccount(payload: { username: string; isActive?: boolean; resetPassword?: boolean; password?: string }): Promise<any> {
    const res = await apiClient.post('/admin/staff-accounts/', payload);
    return res.data;
  }

  async runSimulation(input: SimulationInput): Promise<SimulationResult> {
    const res = await apiClient.post('/simulations/run/', input);
    const data = res.data;
    const mapScenario = (s: any) => ({
      scenarioName: s?.scenarioName ?? s?.scenario_name ?? 'Scenario',
      activeCounters: s?.activeCounters ?? s?.active_counters ?? 1,
      queueClearanceMinutes: s?.queueClearanceMinutes ?? s?.queue_clearance_minutes ?? 0,
      avgWaitTimeMinutes: s?.avgWaitTimeMinutes ?? s?.avg_wait_time_minutes ?? 0,
      maxWaitTimeMinutes: s?.maxWaitTimeMinutes ?? s?.max_wait_time_minutes ?? 0,
      patientsServed: s?.patientsServed ?? s?.patients_served ?? 0,
      remainingQueue: s?.remainingQueue ?? s?.remaining_queue ?? 0,
      resourceUtilizationPercent: s?.resourceUtilizationPercent ?? s?.resource_utilization_percent ?? 0,
      queueOverTime: (s?.queueOverTime ?? s?.queue_over_time ?? []).map((q: any) => ({
        minute: q?.minute ?? 0,
        queueLength: q?.queueLength ?? q?.queue_length ?? 0,
      })),
    });

    return {
      id: data?.id || `SIM-${Date.now()}`,
      departmentId: data?.departmentId ?? data?.department_id ?? input.departmentId,
      departmentName: data?.departmentName ?? data?.department_name ?? 'Diagnostic Laboratory',
      executedAt: data?.executedAt ?? new Date().toISOString(),
      baseline: mapScenario(data?.baseline),
      proposedScenarios: Array.isArray(data?.proposedScenarios ?? data?.proposed_scenarios)
        ? (data?.proposedScenarios ?? data?.proposed_scenarios).map(mapScenario)
        : [],
      recommendedCounters: data?.recommendedCounters ?? data?.recommended_counters ?? 3,
      estimatedWaitReductionPercent: data?.estimatedWaitReductionPercent ?? data?.estimated_wait_reduction_percent ?? 66.7,
      isFeasibleWithCurrentStaff: data?.isFeasibleWithCurrentStaff ?? data?.is_feasible_with_current_staff ?? true,
      infeasibilityReason: data?.infeasibilityReason,
    };
  }

  async getRecommendations(): Promise<Recommendation[]> {
    const res = await apiClient.get('/admin/recommendations/');
    return res.data;
  }

  async approveRecommendation(recommendationId: string): Promise<{ success: boolean; message: string; updatedWaitMinutes: number }> {
    const res = await apiClient.post(`/admin/recommendations/${recommendationId}/approve/`);
    return res.data;
  }

  async rejectRecommendation(recommendationId: string, reason?: string): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.post(`/admin/recommendations/${recommendationId}/reject/`, { reason });
    return res.data;
  }

  // Inclusive Patient Assistance & Public Queue Display
  async recallPatient(queueId: string): Promise<{ success: boolean; callEventId: string; token: string; destination: string; isRecall: boolean }> {
    const res = await apiClient.post(`/queues/${queueId}/recall/`);
    return res.data;
  }

  async getPublicQueueDisplay(department?: string): Promise<any> {
    const res = await apiClient.get('/display/queue/', { params: { department } });
    return res.data;
  }

  async getPublicAnnouncements(): Promise<any[]> {
    const res = await apiClient.get('/display/announcements/');
    return res.data;
  }

  async updatePatientPreferences(accessToken: string, prefs: { preferredLanguage?: string; navigationAssistanceRequested?: boolean; assistancePreference?: string; hasSmartphone?: boolean }): Promise<any> {
    const res = await apiClient.post(`/patient/preferences/${accessToken}/`, prefs);
    return res.data;
  }

  async getAssistedPatientsRoster(): Promise<any[]> {
    const res = await apiClient.get('/reception/assistance/');
    return res.data;
  }

  async updateAssistedPatientStatus(patientId: string, status: string, escortName?: string): Promise<any> {
    const res = await apiClient.post(`/reception/assistance/${patientId}/update/`, { status, escortName });
    return res.data;
  }

  // Doctor Roster & Workstation
  async getDoctorRoster(params?: import('../contracts').DoctorRosterQueryParams): Promise<any[]> {
    const res = await apiClient.get('/doctors/roster/', { params });
    return res.data;
  }

  async updateDoctorStatus(doctorId: string, dutyStatus: string): Promise<any> {
    const res = await apiClient.post(`/doctors/${doctorId}/status/`, { dutyStatus });
    return res.data;
  }

  async getDoctorQueue(doctorId: string): Promise<any> {
    const res = await apiClient.get(`/doctors/${doctorId}/queue/`);
    return res.data;
  }

  async referSpecialist(payload: { visitId: string; targetDoctorId: string; referralNotes: string; priority?: string }): Promise<any> {
    const res = await apiClient.post('/doctor/refer-specialist/', payload);
    return res.data;
  }

  // Queue Actions: No-Show & Defer
  async noShowPatient(queueId: string, userName?: string): Promise<any> {
    const res = await apiClient.post(`/queues/${queueId}/no-show/`, { userName });
    return res.data;
  }

  async deferPatient(queueId: string, positions?: number, userName?: string): Promise<any> {
    const res = await apiClient.post(`/queues/${queueId}/defer/`, { positions: positions || 3, userName });
    return res.data;
  }

  // Returning Patients
  async searchPatients(query?: string): Promise<any[]> {
    const res = await apiClient.get('/patients/search/', { params: { query } });
    return res.data;
  }

  async getPatientHistory(patientId: string): Promise<any> {
    const res = await apiClient.get(`/patients/${patientId}/history/`);
    return res.data;
  }

  // Proactive Congestion Forecasting
  async getCongestionForecast(): Promise<any> {
    const res = await apiClient.get('/admin/congestion-forecast/');
    return res.data;
  }

  // Appointments
  async getAvailableAppointmentSlots(doctorId?: string, date?: string): Promise<any> {
    const res = await apiClient.get('/appointments/available-slots/', { params: { doctorId, date } });
    return res.data;
  }

  async bookAppointment(payload: any): Promise<any> {
    const res = await apiClient.post('/appointments/book/', payload);
    return res.data;
  }

  async checkInAppointment(bookingRef: string): Promise<any> {
    const res = await apiClient.post(`/appointments/check-in/${bookingRef}/`);
    return res.data;
  }

  async getAppointments(): Promise<any[]> {
    const res = await apiClient.get('/appointments/');
    return res.data;
  }

  // Audit Logs
  async getAuditLogs(eventType?: string): Promise<any[]> {
    const res = await apiClient.get('/admin/audit-logs/', { params: { eventType } });
    return res.data;
  }

  // Feedback & Analytics
  async submitPatientFeedback(payload: any): Promise<any> {
    const res = await apiClient.post('/patient/feedback/', payload);
    return res.data;
  }

  async getFeedbackAnalytics(): Promise<any> {
    const res = await apiClient.get('/admin/feedback-analytics/');
    return res.data;
  }

  // Caregiver Access
  async addCaregiver(visitId: string, payload: { caregiverName: string; caregiverPhone: string; relationship: string }): Promise<any> {
    const res = await apiClient.post(`/visits/${visitId}/caregivers/`, payload);
    return res.data;
  }

  async getCaregiverPortalData(accessToken: string): Promise<any> {
    const res = await apiClient.get(`/caregiver/portal/${accessToken}/`);
    return res.data;
  }
}

export const realApi = new RealFlowCareApi();
