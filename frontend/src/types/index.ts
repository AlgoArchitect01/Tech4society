// Domain Models for FlowCare Platform

export type UserRole = 
  | 'RECEPTIONIST' 
  | 'DOCTOR' 
  | 'LAB_STAFF' 
  | 'PHARMACY_STAFF' 
  | 'ADMINISTRATOR' 
  | 'PATIENT';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  doctorId?: string;
  departmentId?: string;
  departmentName?: string;
  specialization?: string;
  roomNumber?: string;
  dutyStatus?: string;
  floor?: string;
  shiftName?: string;
  shiftStart?: string;
  shiftEnd?: string;
  avatarUrl?: string;
}

export type QueueStatus = 
  | 'REFERRED' 
  | 'WAITING' 
  | 'CALLED' 
  | 'IN_SERVICE' 
  | 'COMPLETED' 
  | 'CANCELLED' 
  | 'NO_SHOW';

export type VisitStatus = 
  | 'REGISTERED' 
  | 'ACTIVE' 
  | 'COMPLETED' 
  | 'CANCELLED';

export type CongestionStatus = 
  | 'NORMAL' 
  | 'BUSY' 
  | 'CRITICAL' 
  | 'UNAVAILABLE';

export type DiagnosticStatus = 
  | 'NOT_STARTED' 
  | 'SAMPLE_COLLECTED' 
  | 'RESULTS_PENDING' 
  | 'RESULTS_READY';

export type RecommendationStatus = 
  | 'PENDING' 
  | 'APPROVED' 
  | 'REJECTED' 
  | 'EXPIRED';

export type PriorityLevel = 'NORMAL' | 'URGENT' | 'EMERGENCY';

export interface Patient {
  id: string; // PT-xxxx
  fullName: string;
  age: number;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  contactPhone?: string;
  registeredAt: string;
}

export interface Visit {
  id: string; // VIS-xxxx
  patientId: string;
  patientName: string;
  patientAge: number;
  visitReason: string;
  visitType: 'OPD' | 'EMERGENCY' | 'FOLLOW_UP';
  currentDepartmentId: string;
  currentDepartmentName: string;
  assignedDoctorId?: string;
  assignedDoctorName?: string;
  status: VisitStatus;
  startedAt: string;
  completedAt?: string;
  accessToken: string; // Secure token for mobile patient portal
}

export interface JourneyStage {
  id: string;
  visitId: string;
  stageName: string; // e.g. "Registration", "Consultation Round 1", "Diagnostic Laboratory", "Pharmacy"
  departmentId: string;
  departmentName: string;
  roomOrCounter?: string;
  token?: string;
  status: 'PENDING' | 'WAITING' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED';
  estimatedWaitMinutes?: number;
  startedAt?: string;
  completedAt?: string;
  instructions?: string;
  diagnosticStatus?: DiagnosticStatus;
}

export interface QueueEntry {
  id: string;
  visitId: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  token: string; // e.g. GM-024, LAB-012
  departmentId: string;
  departmentName: string;
  serviceCounterId?: string;
  serviceCounterName?: string;
  assignedDoctorId?: string;
  assignedDoctorName?: string;
  status: QueueStatus;
  priority: PriorityLevel;
  position: number;
  patientsAhead: number;
  estimatedWaitMinutes: number;
  waitingDurationMinutes: number;
  arrivedAt: string;
  consultationRound?: number;
  requestedService?: string;
}

export interface Doctor {
  id: string;
  name: string;
  departmentId: string;
  departmentName: string;
  roomNumber: string;
  specialization: string;
  isAvailable: boolean;
  currentPatientId?: string;
  activeConsultationsCount: number;
}

export interface Department {
  id: string;
  name: string;
  code: string; // e.g. "REG", "GM", "LAB", "PHARM"
  floor: string;
  location: string;
  totalWaiting: number;
  activePatients: number;
  activeCounters: number;
  totalCounters: number;
  estimatedWaitMinutes: number;
  congestionLevel: CongestionStatus;
}

export interface DepartmentMetrics {
  departmentId: string;
  departmentName: string;
  waitingPatients: number;
  patientsInService: number;
  completedToday: number;
  activeCounters: number;
  totalCounters: number;
  avgWaitTimeMinutes: number;
  avgServiceDurationMinutes: number;
  congestionStatus: CongestionStatus;
  hourlyArrivals: { hour: string; count: number }[];
}

export interface ServiceCounter {
  id: string; // LAB-C01
  departmentId: string;
  departmentName: string;
  counterName: string;
  serviceType: string;
  isActive: boolean;
  isOccupied: boolean;
  hasEquipment: boolean;
  assignedStaffId?: string;
  assignedStaffName?: string;
}

export interface Staff {
  id: string;
  name: string;
  role: UserRole;
  departmentId: string;
  departmentName: string;
  qualifications: string[];
  isAvailable: boolean;
  currentAssignment?: string;
}

export interface CongestionAlert {
  id: string;
  departmentId: string;
  departmentName: string;
  severity: 'WARNING' | 'CRITICAL';
  waitingPatients: number;
  activeCounters: number;
  avgServiceDurationMinutes: number;
  estimatedWaitMinutes: number;
  recommendedCounters: number;
  feasibleCounters: number;
  createdAt: string;
  message: string;
}

export interface SimulationInput {
  departmentId: string;
  waitingPatients: number;
  currentActiveCounters: number;
  proposedActiveCounters: number;
  avgServiceDurationMinutes: number;
  simulationHorizonMinutes: number;
  estimatedArrivalRatePerHour?: number;
}

export interface SimulationScenarioResult {
  scenarioName: string;
  activeCounters: number;
  queueClearanceMinutes: number;
  avgWaitTimeMinutes: number;
  maxWaitTimeMinutes: number;
  patientsServed: number;
  remainingQueue: number;
  resourceUtilizationPercent: number;
  queueOverTime: { minute: number; queueLength: number }[];
}

export interface SimulationResult {
  id: string;
  departmentId: string;
  departmentName: string;
  executedAt: string;
  baseline: SimulationScenarioResult;
  proposedScenarios: SimulationScenarioResult[];
  recommendedCounters: number;
  estimatedWaitReductionPercent: number;
  isFeasibleWithCurrentStaff: boolean;
  infeasibilityReason?: string;
}

export interface Recommendation {
  id: string;
  departmentId: string;
  departmentName: string;
  congestionReason: string;
  currentActiveCounters: number;
  recommendedActiveCounters: number;
  additionalStaffRequired: number;
  availableQualifiedStaff: number;
  equipmentReady: boolean;
  estimatedQueueReductionPercent: number;
  status: RecommendationStatus;
  createdAt: string;
  simulationId?: string;
  reviewedBy?: string;
  reviewNotes?: string;
}

export interface HospitalKPIs {
  totalActiveVisits: number;
  totalWaitingPatients: number;
  avgObservedWaitMinutes: number;
  patientsServedToday: number;
  activeCounters: number;
  congestedDepartmentsCount: number;
  systemConnectionStatus: 'CONNECTED' | 'DISCONNECTED' | 'DEGRADED';
  lastRefreshedAt: string;
  statReferralsCount?: number;
  urgentReferralsCount?: number;
  unacknowledgedDiagnosticsCount?: number;
  emergencyTransfersCount?: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'INFO' | 'WARNING' | 'CRITICAL' | 'SUCCESS';
  timestamp: string;
  read: boolean;
}

export interface ApiError {
  message: string;
  code?: string;
  fieldErrors?: Record<string, string>;
  status?: number;
}
