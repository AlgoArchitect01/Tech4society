import {
  User,
  Visit,
  QueueEntry,
  Department,
  DepartmentMetrics,
  Doctor,
  ServiceCounter,
  Staff,
  CongestionAlert,
  SimulationInput,
  SimulationResult,
  Recommendation,
  HospitalKPIs,
  NotificationItem,
} from '../types';

export interface RegisterVisitPayload {
  patientId?: string;
  fullName: string;
  age: number;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  contactPhone?: string;
  visitReason: string;
  visitType: 'OPD' | 'EMERGENCY' | 'FOLLOW_UP';
  priority?: 'NORMAL' | 'URGENT' | 'EMERGENCY';
  isEmergency?: boolean;
  departmentId: string;
  assignedDoctorId?: string;
  preferredLanguage?: string;
  navigationAssistanceRequested?: boolean;
  assistancePreference?: string;
  hasSmartphone?: boolean;
}

export interface RegisterVisitResponse {
  patientId: string;
  visitId: string;
  accessToken: string;
  token: string;
  doctorName: string;
  departmentName: string;
  departmentCode?: string;
  roomLocation: string;
  queuePosition: number;
  patientsAhead: number;
  estimatedWaitMinutes: number;
  status: string;
  preferredLanguage?: string;
  navigationAssistanceRequested?: boolean;
  assistancePreference?: string;
  hasSmartphone?: boolean;
  printedToken?: {
    hospitalName: string;
    token: string;
    departmentName: string;
    departmentCode: string;
    floor: string;
    roomOrCounter: string;
    registeredAt: string;
    estimatedWaitMinutes: number;
    preferredLanguage: string;
    instructions: string;
    portalUrl: string;
  };
}

export interface PatientPortalData {
  visitId: string;
  patientId: string;
  patientName: string;
  patientAge?: number;
  patientGender?: string;
  preferredLanguage?: string;
  navigationAssistanceRequested?: boolean;
  assistancePreference?: string;
  hasSmartphone?: boolean;
  assistanceStatus?: string;
  token: string;
  assignedDoctor?: string;
  currentDepartment: string;
  currentDepartmentCode?: string;
  departmentLocation: string;
  roomOrCounter?: string;
  callEventId?: string;
  queuePosition: number;
  patientsAhead: number;
  estimatedWaitMinutes: number;
  status: string;
  nextDestination?: {
    departmentName: string;
    floor: string;
    roomOrCounter: string;
    instructions: string;
    estimatedWaitMinutes?: number;
  };
  journeyTimeline: {
    id: string;
    stageName: string;
    status: 'COMPLETED' | 'IN_PROGRESS' | 'WAITING' | 'PENDING' | 'SKIPPED';
    roomOrCounter?: string;
    completedAt?: string;
    estimatedWaitMinutes?: number;
    instructions?: string;
  }[];
  notifications: NotificationItem[];
}

export type ConsultationNextAction =
  | 'ROUTINE_DIAGNOSTIC'
  | 'URGENT_DIAGNOSTIC'
  | 'STAT_DIAGNOSTIC'
  | 'EMERGENCY_TRANSFER'
  | 'SPECIALIST'
  | 'PHARMACY'
  | 'FOLLOW_UP'
  | 'DISCHARGE'
  | 'LAB'
  | 'EMERGENCY_DIAGNOSTIC';

export type DiagnosticPriority = 'ROUTINE' | 'URGENT' | 'STAT';

export interface DiagnosticReferralItem {
  id: string;
  visitId: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  patientGender: string;
  referringDoctorId?: string;
  referringDoctorName: string;
  followUpDoctorId?: string;
  followUpDoctorName?: string;
  departmentId: string;
  departmentName: string;
  requestedService: string;
  clinicalReason?: string;
  clinicalInstructions?: string;
  priority: DiagnosticPriority;
  assistanceRequired: 'NONE' | 'WHEELCHAIR' | 'STRETCHER' | 'STAFF_ESCORT';
  status: 'REQUESTED' | 'ACKNOWLEDGED' | 'IN_SERVICE' | 'SAMPLE_COLLECTED' | 'PROCESSING' | 'RESULTS_READY' | 'DOCTOR_REVIEW_PENDING' | 'REVIEWED';
  token: string;
  referredAt: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  sampleCollectedAt?: string;
  resultsReadyAt?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  resultsSummary?: string;
}

export interface CompleteConsultationPayload {
  visitId: string;
  clinicalNotes: string;
  nextAction?: ConsultationNextAction;
  diagnosticPriority?: DiagnosticPriority;
  referralDepartmentId?: string;
  requestedService?: string;
  clinicalReason?: string;
  clinicalInstructions?: string;
  assistanceRequired?: 'NONE' | 'WHEELCHAIR' | 'STRETCHER' | 'STAFF_ESCORT';
  transportMode?: string;
  transferReason?: string;
  clinicalVitals?: string;
  requiresFollowUp?: boolean;
  followUpDoctorId?: string;
  targetDoctorId?: string;
  referralNotes?: string;
  prescription?: string;
  priority?: string;
  doctorConfirmation?: boolean;
}

export interface FlowCareApiService {
  // Auth
  login(credentials: { username: string; password: string }): Promise<{ token: string; user: User }>;
  getCurrentUser(): Promise<User>;

  // Patient & Registration
  registerVisit(payload: RegisterVisitPayload): Promise<RegisterVisitResponse>;
  getPatientPortalData(accessToken: string): Promise<PatientPortalData>;

  // Departments & Queues
  getDepartments(): Promise<Department[]>;
  getDepartmentQueue(departmentId: string): Promise<{ departmentId: string; queue: QueueEntry[] }>;
  getDoctors(departmentId?: string): Promise<Doctor[]>;
  callPatient(queueId: string): Promise<QueueEntry>;
  startService(queueId: string): Promise<QueueEntry>;
  
  // Doctor Workflow
  completeConsultation(payload: CompleteConsultationPayload): Promise<{ success: boolean; nextToken?: string }>;

  // Laboratory & Priority Diagnostic Workflow
  getLaboratoryWorkstation(): Promise<{
    referrals: DiagnosticReferralItem[];
    statRequests: DiagnosticReferralItem[];
    urgentRequests: DiagnosticReferralItem[];
    routineRequests: DiagnosticReferralItem[];
    awaitingAcknowledgement: DiagnosticReferralItem[];
    inService: DiagnosticReferralItem[];
    resultsPending: DiagnosticReferralItem[];
    resultsReady: DiagnosticReferralItem[];
    counters: ServiceCounter[];
    metrics: {
      totalStatCount: number;
      unacknowledgedStatCount: number;
      urgentCount: number;
      routineCount: number;
      activeProceduresCount: number;
      resultsReadyCount: number;
      avgAcknowledgementSeconds: number;
    };
  }>;
  acknowledgeLaboratoryReferral(referralId: string, staffName?: string): Promise<{ success: boolean; status: string; acknowledgedAt: string }>;
  startLaboratoryProcedure(referralId: string, staffName?: string): Promise<{ success: boolean; status: string }>;
  reviewDiagnosticResults(referralId: string, doctorName?: string): Promise<{ success: boolean; status: string; reviewedAt: string }>;
  laboratoryCheckIn(visitId: string): Promise<QueueEntry>;
  markSampleCollected(visitId: string): Promise<{ success: boolean; status: string }>;
  markResultsReady(visitId: string, resultsSummary?: string): Promise<{ success: boolean; status: string; followUpDoctor?: string; roomNumber?: string }>;

  // Emergency Department Transfers
  getEmergencyTransfers(): Promise<any[]>;
  acknowledgeEmergencyTransfer(transferId: string, staffName?: string): Promise<{ success: boolean; status: string }>;

  // Pharmacy Workflow
  pharmacyDispense(visitId: string, completeVisit?: boolean): Promise<{ success: boolean; visitCompleted: boolean }>;

  // Administration, Digital Twin & Simulations
  getHospitalKPIs(): Promise<HospitalKPIs>;
  getDepartmentMetrics(departmentId?: string): Promise<DepartmentMetrics[]>;
  getCongestionAlerts(): Promise<CongestionAlert[]>;
  getServiceCounters(departmentId?: string): Promise<ServiceCounter[]>;
  toggleCounter(counterId: string, isActive: boolean, setAsDefault?: boolean): Promise<{ success: boolean; message: string; activeCounters?: number }>;
  setDefaultCounterConfig(departmentId?: string): Promise<{ success: boolean; message: string }>;
  getStaffResources(departmentId?: string): Promise<Staff[]>;
  getAdminDoctors(): Promise<any[]>;
  updateAdminDoctor(payload: any): Promise<any>;
  runSimulation(input: SimulationInput): Promise<SimulationResult>;
  getRecommendations(): Promise<Recommendation[]>;
  approveRecommendation(recommendationId: string): Promise<{ success: boolean; message: string; updatedWaitMinutes: number }>;
  rejectRecommendation(recommendationId: string, reason?: string): Promise<{ success: boolean; message: string }>;

  // Inclusive Patient Assistance & Public Display
  recallPatient(queueId: string): Promise<{ success: boolean; callEventId: string; token: string; destination: string; isRecall: boolean }>;
  getPublicQueueDisplay(department?: string): Promise<any>;
  getPublicAnnouncements(): Promise<any[]>;
  updatePatientPreferences(accessToken: string, prefs: { preferredLanguage?: string; navigationAssistanceRequested?: boolean; assistancePreference?: string; hasSmartphone?: boolean }): Promise<any>;
  getAssistedPatientsRoster(): Promise<any[]>;
  updateAssistedPatientStatus(patientId: string, status: string, escortName?: string): Promise<any>;

  // Multi-Doctor Roster, Status, Queue & Specialist Referrals
  getDoctorRoster(): Promise<any[]>;
  updateDoctorStatus(doctorId: string, dutyStatus: string): Promise<any>;
  getDoctorQueue(doctorId: string): Promise<any>;
  referSpecialist(payload: { visitId: string; targetDoctorId: string; referralNotes: string; priority?: string }): Promise<any>;

  // Queue Actions: No-Show & Defer
  noShowPatient(queueId: string, userName?: string): Promise<any>;
  deferPatient(queueId: string, positions?: number, userName?: string): Promise<any>;

  // Returning Patient Identification & Visit History
  searchPatients(query?: string): Promise<any[]>;
  getPatientHistory(patientId: string): Promise<any>;

  // Proactive Congestion Forecasting
  getCongestionForecast(): Promise<any>;

  // Appointments
  getAvailableAppointmentSlots(doctorId?: string, date?: string): Promise<any>;
  bookAppointment(payload: any): Promise<any>;
  checkInAppointment(bookingRef: string): Promise<any>;
  getAppointments(): Promise<any[]>;

  // Administrative Audit Logs
  getAuditLogs(eventType?: string): Promise<any[]>;

  // Patient Feedback & Analytics
  submitPatientFeedback(payload: any): Promise<any>;
  getFeedbackAnalytics(): Promise<any>;

  // Caregiver Access
  addCaregiver(visitId: string, payload: { caregiverName: string; caregiverPhone: string; relationship: string }): Promise<any>;
  getCaregiverPortalData(accessToken: string): Promise<any>;
}
