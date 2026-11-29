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

// In-Memory Realistic Synthetic State for Hackathon Demonstration
class MockFlowCareApi implements FlowCareApiService {
  private users: User[] = [
    {
      id: 'USR-001',
      name: 'Priya Verma',
      email: 'priya.reception@flowcare.hospital',
      role: 'RECEPTIONIST',
      departmentId: 'DEP-REG',
      departmentName: 'Reception & Triage',
    },
    {
      id: 'USR-002',
      name: 'Dr. Ramesh Mehta',
      email: 'dr.mehta@flowcare.hospital',
      role: 'DOCTOR',
      departmentId: 'DEP-GM',
      departmentName: 'General Medicine',
    },
    {
      id: 'USR-003',
      name: 'Arun Nair',
      email: 'arun.lab@flowcare.hospital',
      role: 'LAB_STAFF',
      departmentId: 'DEP-LAB',
      departmentName: 'Diagnostic Laboratory',
    },
    {
      id: 'USR-004',
      name: 'Sunita Rao',
      email: 'sunita.pharmacy@flowcare.hospital',
      role: 'PHARMACY_STAFF',
      departmentId: 'DEP-PHARM',
      departmentName: 'Pharmacy',
    },
    {
      id: 'USR-005',
      name: 'Dr. Vikram Anand (COO)',
      email: 'admin@flowcare.hospital',
      role: 'ADMINISTRATOR',
    },
  ];

  private currentUser: User = this.users[4]; // Default to Administrator for demo convenience

  private departments: Department[] = [
    {
      id: 'DEP-REG',
      name: 'Reception & Triage',
      code: 'REG',
      floor: 'Ground Floor',
      location: 'Main Hospital Entrance',
      totalWaiting: 5,
      activePatients: 2,
      activeCounters: 2,
      totalCounters: 3,
      estimatedWaitMinutes: 8,
      congestionLevel: 'NORMAL',
    },
    {
      id: 'DEP-GM',
      name: 'General Medicine',
      code: 'GM',
      floor: 'Ground Floor',
      location: 'Wing A, Rooms 101-105',
      totalWaiting: 14,
      activePatients: 3,
      activeCounters: 3,
      totalCounters: 4,
      estimatedWaitMinutes: 25,
      congestionLevel: 'BUSY',
    },
    {
      id: 'DEP-LAB',
      name: 'Diagnostic Laboratory',
      code: 'LAB',
      floor: '1st Floor',
      location: 'Wing B, Diagnostics Core',
      totalWaiting: 30,
      activePatients: 1,
      activeCounters: 1,
      totalCounters: 3,
      estimatedWaitMinutes: 150,
      congestionLevel: 'CRITICAL',
    },
    {
      id: 'DEP-PHARM',
      name: 'Central Pharmacy',
      code: 'PHARM',
      floor: 'Ground Floor',
      location: 'Outpatient Exit Lobby',
      totalWaiting: 3,
      activePatients: 2,
      activeCounters: 2,
      totalCounters: 3,
      estimatedWaitMinutes: 6,
      congestionLevel: 'NORMAL',
    },
  ];

  private doctors: Doctor[] = [
    {
      id: 'DOC-001',
      name: 'Dr. Ramesh Mehta',
      departmentId: 'DEP-GM',
      departmentName: 'General Medicine',
      roomNumber: 'Room 103',
      specialization: 'Internal Medicine',
      isAvailable: true,
      activeConsultationsCount: 1,
    },
    {
      id: 'DOC-002',
      name: 'Dr. Anjali Sen',
      departmentId: 'DEP-GM',
      departmentName: 'General Medicine',
      roomNumber: 'Room 104',
      specialization: 'General Practice',
      isAvailable: true,
      activeConsultationsCount: 1,
    },
    {
      id: 'DOC-003',
      name: 'Dr. Rajesh Kothari',
      departmentId: 'DEP-GM',
      departmentName: 'General Medicine',
      roomNumber: 'Room 105',
      specialization: 'Infectious Diseases',
      isAvailable: true,
      activeConsultationsCount: 1,
    },
  ];

  private queues: Record<string, QueueEntry[]> = {
    'DEP-GM': [
      {
        id: 'Q-GM-021',
        visitId: 'VIS-2026-0001',
        patientId: 'PT-1001',
        patientName: 'Rahul Sharma',
        patientAge: 24,
        token: 'GM-024',
        departmentId: 'DEP-GM',
        departmentName: 'General Medicine',
        assignedDoctorId: 'DOC-001',
        assignedDoctorName: 'Dr. Mehta',
        status: 'WAITING',
        priority: 'NORMAL',
        position: 5,
        patientsAhead: 4,
        estimatedWaitMinutes: 20,
        waitingDurationMinutes: 15,
        arrivedAt: '2026-11-28T09:15:00Z',
        consultationRound: 1,
        requestedService: 'Fever Consultation',
      },
      {
        id: 'Q-GM-022',
        visitId: 'VIS-2026-0002',
        patientId: 'PT-1002',
        patientName: 'Anita Roy',
        patientAge: 42,
        token: 'GM-021',
        departmentId: 'DEP-GM',
        departmentName: 'General Medicine',
        assignedDoctorId: 'DOC-001',
        assignedDoctorName: 'Dr. Mehta',
        status: 'IN_SERVICE',
        priority: 'NORMAL',
        position: 1,
        patientsAhead: 0,
        estimatedWaitMinutes: 0,
        waitingDurationMinutes: 30,
        arrivedAt: '2026-11-28T09:00:00Z',
        consultationRound: 1,
      },
      {
        id: 'Q-GM-023',
        visitId: 'VIS-2026-0003',
        patientId: 'PT-1003',
        patientName: 'Vikram Joshi',
        patientAge: 58,
        token: 'GM-022',
        departmentId: 'DEP-GM',
        departmentName: 'General Medicine',
        assignedDoctorId: 'DOC-001',
        assignedDoctorName: 'Dr. Mehta',
        status: 'WAITING',
        priority: 'NORMAL',
        position: 2,
        patientsAhead: 1,
        estimatedWaitMinutes: 5,
        waitingDurationMinutes: 25,
        arrivedAt: '2026-11-28T09:05:00Z',
        consultationRound: 1,
      },
      {
        id: 'Q-GM-024',
        visitId: 'VIS-2026-0004',
        patientId: 'PT-1004',
        patientName: 'Meera Patel',
        patientAge: 31,
        token: 'GM-023',
        departmentId: 'DEP-GM',
        departmentName: 'General Medicine',
        assignedDoctorId: 'DOC-001',
        assignedDoctorName: 'Dr. Mehta',
        status: 'WAITING',
        priority: 'NORMAL',
        position: 3,
        patientsAhead: 2,
        estimatedWaitMinutes: 10,
        waitingDurationMinutes: 20,
        arrivedAt: '2026-11-28T09:10:00Z',
        consultationRound: 1,
      },
    ],
    'DEP-LAB': [
      {
        id: 'Q-LAB-001',
        visitId: 'VIS-2026-0005',
        patientId: 'PT-1005',
        patientName: 'Sanjay Gupta',
        patientAge: 51,
        token: 'LAB-015',
        departmentId: 'DEP-LAB',
        departmentName: 'Diagnostic Laboratory',
        status: 'IN_SERVICE',
        priority: 'NORMAL',
        position: 1,
        patientsAhead: 0,
        estimatedWaitMinutes: 0,
        waitingDurationMinutes: 45,
        arrivedAt: '2026-11-28T08:45:00Z',
        requestedService: 'Lipid Profile',
      },
      {
        id: 'Q-LAB-002',
        visitId: 'VIS-2026-0006',
        patientId: 'PT-1006',
        patientName: 'Pooja Singhania',
        patientAge: 29,
        token: 'LAB-016',
        departmentId: 'DEP-LAB',
        departmentName: 'Diagnostic Laboratory',
        status: 'WAITING',
        priority: 'NORMAL',
        position: 2,
        patientsAhead: 1,
        estimatedWaitMinutes: 10,
        waitingDurationMinutes: 40,
        arrivedAt: '2026-11-28T08:50:00Z',
        requestedService: 'Thyroid Panel',
      },
    ],
    'DEP-PHARM': [
      {
        id: 'Q-PH-001',
        visitId: 'VIS-2026-0007',
        patientId: 'PT-1007',
        patientName: 'Kavita Das',
        patientAge: 38,
        token: 'PH-009',
        departmentId: 'DEP-PHARM',
        departmentName: 'Central Pharmacy',
        status: 'WAITING',
        priority: 'NORMAL',
        position: 1,
        patientsAhead: 0,
        estimatedWaitMinutes: 3,
        waitingDurationMinutes: 5,
        arrivedAt: '2026-11-28T09:40:00Z',
      },
    ],
  };

  private serviceCounters: ServiceCounter[] = [
    {
      id: 'LAB-C01',
      departmentId: 'DEP-LAB',
      departmentName: 'Diagnostic Laboratory',
      counterName: 'Phlebotomy Station 1',
      serviceType: 'Blood Sample Collection',
      isActive: true,
      isOccupied: true,
      hasEquipment: true,
      assignedStaffId: 'STF-011',
      assignedStaffName: 'Arun Nair',
    },
    {
      id: 'LAB-C02',
      departmentId: 'DEP-LAB',
      departmentName: 'Diagnostic Laboratory',
      counterName: 'Phlebotomy Station 2',
      serviceType: 'Blood Sample Collection',
      isActive: false,
      isOccupied: false,
      hasEquipment: true, // equipment available!
    },
    {
      id: 'LAB-C03',
      departmentId: 'DEP-LAB',
      departmentName: 'Diagnostic Laboratory',
      counterName: 'Phlebotomy Station 3',
      serviceType: 'Blood Sample Collection',
      isActive: false,
      isOccupied: false,
      hasEquipment: true, // equipment available!
    },
    {
      id: 'GM-C01',
      departmentId: 'DEP-GM',
      departmentName: 'General Medicine',
      counterName: 'Consultation Desk 103',
      serviceType: 'OPD Consultation',
      isActive: true,
      isOccupied: true,
      hasEquipment: true,
      assignedStaffId: 'DOC-001',
      assignedStaffName: 'Dr. Ramesh Mehta',
    },
    {
      id: 'GM-C02',
      departmentId: 'DEP-GM',
      departmentName: 'General Medicine',
      counterName: 'Consultation Desk 104',
      serviceType: 'OPD Consultation',
      isActive: true,
      isOccupied: true,
      hasEquipment: true,
      assignedStaffId: 'DOC-002',
      assignedStaffName: 'Dr. Anjali Sen',
    },
    {
      id: 'GM-C03',
      departmentId: 'DEP-GM',
      departmentName: 'General Medicine',
      counterName: 'Consultation Desk 105',
      serviceType: 'OPD Consultation',
      isActive: true,
      isOccupied: false,
      hasEquipment: true,
      assignedStaffId: 'DOC-003',
      assignedStaffName: 'Dr. Rajesh Kothari',
    },
  ];

  private staffResources: Staff[] = [
    {
      id: 'STF-011',
      name: 'Arun Nair',
      role: 'LAB_STAFF',
      departmentId: 'DEP-LAB',
      departmentName: 'Diagnostic Laboratory',
      qualifications: ['Certified Phlebotomist', 'Clinical Bioanalyzer'],
      isAvailable: false,
      currentAssignment: 'Station LAB-C01',
    },
    {
      id: 'STF-014',
      name: 'Manoj Pillai',
      role: 'LAB_STAFF',
      departmentId: 'DEP-LAB',
      departmentName: 'Diagnostic Laboratory',
      qualifications: ['Certified Phlebotomist', 'Rapid Hematology'],
      isAvailable: true, // Available qualified staff!
      currentAssignment: 'Float / Break',
    },
    {
      id: 'STF-019',
      name: 'Geeta Menon',
      role: 'LAB_STAFF',
      departmentId: 'DEP-LAB',
      departmentName: 'Diagnostic Laboratory',
      qualifications: ['Certified Phlebotomist', 'Sample Processing'],
      isAvailable: true, // Available qualified staff!
      currentAssignment: 'On-Call Reserve',
    },
  ];

  private recommendations: Recommendation[] = [
    {
      id: 'REC-001',
      departmentId: 'DEP-LAB',
      departmentName: 'Diagnostic Laboratory',
      congestionReason: '30 waiting patients with only 1 active phlebotomy counter (10 min avg service)',
      currentActiveCounters: 1,
      recommendedActiveCounters: 3,
      additionalStaffRequired: 2,
      availableQualifiedStaff: 2,
      equipmentReady: true,
      estimatedQueueReductionPercent: 66.7,
      status: 'PENDING',
      createdAt: '2026-11-28T09:45:00Z',
    },
  ];

  private portalState: PatientPortalData = {
    visitId: 'VIS-2026-0001',
    patientId: 'PT-1001',
    patientName: 'Rahul Sharma',
    token: 'GM-024',
    assignedDoctor: 'Dr. Mehta',
    currentDepartment: 'General Medicine',
    departmentLocation: 'Ground Floor, Room 103',
    queuePosition: 5,
    patientsAhead: 4,
    estimatedWaitMinutes: 20,
    status: 'WAITING',
    nextDestination: {
      departmentName: 'General Medicine',
      floor: 'Ground Floor',
      roomOrCounter: 'Room 103',
      instructions: 'Please be seated in Waiting Area A. Have your previous prescriptions ready.',
      estimatedWaitMinutes: 20,
    },
    journeyTimeline: [
      {
        id: 'JRN-01',
        stageName: 'Hospital Registration & Triage',
        status: 'COMPLETED',
        roomOrCounter: 'Desk 1',
        completedAt: '09:15 AM',
      },
      {
        id: 'JRN-02',
        stageName: 'Consultation Round 1 (Dr. Mehta)',
        status: 'WAITING',
        roomOrCounter: 'Room 103',
        estimatedWaitMinutes: 20,
      },
      {
        id: 'JRN-03',
        stageName: 'Diagnostic Laboratory',
        status: 'PENDING',
        roomOrCounter: 'Counter LAB-C01',
      },
      {
        id: 'JRN-04',
        stageName: 'Follow-up Consultation',
        status: 'PENDING',
        roomOrCounter: 'Room 103',
      },
      {
        id: 'JRN-05',
        stageName: 'Central Pharmacy Dispensing',
        status: 'PENDING',
        roomOrCounter: 'Counter 2',
      },
    ],
    notifications: [
      {
        id: 'NOT-1',
        title: 'Registration Successful',
        message: 'Your token GM-024 is registered with Dr. Mehta in General Medicine.',
        type: 'SUCCESS',
        timestamp: '09:15 AM',
        read: false,
      },
    ],
  };

  async login(credentials: { username: string; password: string }): Promise<{ token: string; user: User }> {
    const matched = this.users.find(
      (u) => u.email.toLowerCase().includes(credentials.username.toLowerCase()) || 
             u.name.toLowerCase().includes(credentials.username.toLowerCase())
    ) || this.users[4];

    this.currentUser = matched;
    return {
      token: 'mock-jwt-flowcare-session-token',
      user: matched,
    };
  }

  async logout(): Promise<void> {
    return;
  }

  async getCurrentUser(): Promise<User> {
    return this.currentUser;
  }

  async getAdminStaffAccounts(): Promise<{ totalEmployees: number; accounts: any[] }> {
    return { totalEmployees: this.users.length, accounts: [] };
  }

  async updateAdminStaffAccount(payload: { username: string; isActive?: boolean; resetPassword?: boolean; password?: string }): Promise<any> {
    return { success: true, username: payload.username, isActive: payload.isActive ?? true };
  }

  async doctorDischargeVisit(visitId: string, _payload: any): Promise<any> {
    return { success: true, visitId, visitStatus: 'COMPLETED', dischargeStatus: 'AUTHORIZED' };
  }

  async finalizeLaboratoryReferral(_referralId: string): Promise<any> {
    return { success: true, status: 'RESULTS_READY' };
  }

  async transitionDiagnosticOrder(orderId: string, payload: any): Promise<any> {
    return { success: true, order: { id: orderId, status: payload.action } };
  }

  async uploadDiagnosticReport(orderId: string, file: File): Promise<any> {
    return { success: true, order: { id: orderId, reportFilename: file.name } };
  }

  async getPharmacyWorkstation(): Promise<any> {
    return { myEmployee: { name: this.currentUser.name, role: 'PHARMACY_STAFF', departmentName: 'Central Pharmacy' }, prescriptions: [], metrics: {} };
  }

  async acknowledgePrescription(rxId: string): Promise<any> {
    return { success: true, prescription: { id: rxId, status: 'ACKNOWLEDGED' } };
  }

  async startPrescriptionVerification(rxId: string): Promise<any> {
    return { success: true, prescription: { id: rxId, status: 'IN_VERIFICATION' } };
  }

  async dispensePrescriptionItem(rxId: string, _itemId: string, _payload: any): Promise<any> {
    return { success: true, prescription: { id: rxId, status: 'DISPENSED' } };
  }

  async completePrescription(rxId: string): Promise<any> {
    return { success: true, prescription: { id: rxId, status: 'DISPENSED' } };
  }

  async sendPrescriptionForFinalReview(rxId: string): Promise<any> {
    return { success: true, prescription: { id: rxId, finalReviewRequested: true } };
  }

  async registerVisit(payload: RegisterVisitPayload): Promise<RegisterVisitResponse> {
    const nextTokenNum = 25;
    const token = `GM-0${nextTokenNum}`;
    const visitId = `VIS-2026-${String(Math.floor(Math.random() * 9000) + 1000)}`;
    const patientId = `PT-${String(Math.floor(Math.random() * 9000) + 1000)}`;

    const response: RegisterVisitResponse = {
      patientId,
      visitId,
      accessToken: 'demo-access-token',
      token,
      doctorName: 'Dr. Mehta',
      departmentName: 'General Medicine',
      roomLocation: 'Ground Floor, Room 103',
      queuePosition: 6,
      patientsAhead: 5,
      estimatedWaitMinutes: 25,
      status: 'WAITING',
    };

    // Add to GM queue
    this.queues['DEP-GM'].push({
      id: `Q-GM-${nextTokenNum}`,
      visitId,
      patientId,
      patientName: payload.fullName,
      patientAge: payload.age,
      token,
      departmentId: 'DEP-GM',
      departmentName: 'General Medicine',
      assignedDoctorId: payload.assignedDoctorId || 'DOC-001',
      assignedDoctorName: 'Dr. Mehta',
      status: 'WAITING',
      priority: 'NORMAL',
      position: 6,
      patientsAhead: 5,
      estimatedWaitMinutes: 25,
      waitingDurationMinutes: 1,
      arrivedAt: new Date().toISOString(),
      consultationRound: 1,
      requestedService: payload.visitReason,
    });

    return response;
  }

  async getPatientPortalData(_accessToken: string): Promise<PatientPortalData> {
    return { ...this.portalState };
  }

  async getDepartments(): Promise<Department[]> {
    return [...this.departments];
  }

  async getDepartmentQueue(departmentId: string): Promise<{ departmentId: string; queue: QueueEntry[] }> {
    return {
      departmentId,
      queue: this.queues[departmentId] || [],
    };
  }

  async getDoctors(departmentId?: string): Promise<Doctor[]> {
    if (departmentId) {
      return this.doctors.filter((d) => d.departmentId === departmentId);
    }
    return [...this.doctors];
  }

  async callPatient(queueId: string): Promise<QueueEntry> {
    for (const depId in this.queues) {
      const entry = this.queues[depId].find((q) => q.id === queueId);
      if (entry) {
        entry.status = 'CALLED';
        if (entry.visitId === this.portalState.visitId) {
          this.portalState.status = 'CALLED';
          this.portalState.notifications.unshift({
            id: `NOT-${Date.now()}`,
            title: 'Your Turn Called!',
            message: `Please proceed to ${entry.assignedDoctorName ? entry.assignedDoctorName : 'service counter'}.`,
            type: 'INFO',
            timestamp: 'Just now',
            read: false,
          });
        }
        return entry;
      }
    }
    throw new Error('Queue item not found');
  }

  async startService(queueId: string): Promise<QueueEntry> {
    for (const depId in this.queues) {
      const entry = this.queues[depId].find((q) => q.id === queueId);
      if (entry) {
        entry.status = 'IN_SERVICE';
        if (entry.visitId === this.portalState.visitId) {
          this.portalState.status = 'IN_SERVICE';
        }
        return entry;
      }
    }
    throw new Error('Queue item not found');
  }

  async completeConsultation(payload: CompleteConsultationPayload): Promise<{ success: boolean; nextToken?: string }> {
    // Complete consultation for Rahul Sharma
    const gmQueue = this.queues['DEP-GM'];
    const idx = gmQueue.findIndex((q) => q.visitId === payload.visitId);
    if (idx !== -1) {
      gmQueue[idx].status = 'COMPLETED';
    }

    if (payload.referralDepartmentId === 'DEP-LAB') {
      const nextToken = 'LAB-031';
      // Create Lab referral queue entry
      if (!this.queues['DEP-LAB']) this.queues['DEP-LAB'] = [];
      this.queues['DEP-LAB'].push({
        id: `Q-LAB-${Date.now()}`,
        visitId: payload.visitId,
        patientId: 'PT-1001',
        patientName: 'Rahul Sharma',
        patientAge: 24,
        token: nextToken,
        departmentId: 'DEP-LAB',
        departmentName: 'Diagnostic Laboratory',
        status: 'REFERRED',
        priority: 'NORMAL',
        position: 31,
        patientsAhead: 30,
        estimatedWaitMinutes: 150,
        waitingDurationMinutes: 0,
        arrivedAt: new Date().toISOString(),
        requestedService: payload.requestedService || 'Complete Blood Count & Serology',
      });

      // Update patient portal
      this.portalState.currentDepartment = 'Diagnostic Laboratory';
      this.portalState.departmentLocation = '1st Floor, Wing B';
      this.portalState.token = nextToken;
      this.portalState.status = 'REFERRED';
      this.portalState.patientsAhead = 30;
      this.portalState.estimatedWaitMinutes = 150;
      this.portalState.nextDestination = {
        departmentName: 'Diagnostic Laboratory',
        floor: '1st Floor',
        roomOrCounter: 'Counter LAB-C01',
        instructions: 'Please report to Diagnostic Lab for Blood Sample Collection. Maintain calm breathing.',
        estimatedWaitMinutes: 150,
      };

      // Update timeline
      const round1 = this.portalState.journeyTimeline.find((j) => j.id === 'JRN-02');
      if (round1) round1.status = 'COMPLETED';
      const labStage = this.portalState.journeyTimeline.find((j) => j.id === 'JRN-03');
      if (labStage) {
        labStage.status = 'WAITING';
        labStage.estimatedWaitMinutes = 150;
      }

      this.portalState.notifications.unshift({
        id: `NOT-${Date.now()}`,
        title: 'Referral to Diagnostic Lab',
        message: 'Dr. Mehta requested a blood test. Please proceed to the 1st Floor Diagnostic Lab.',
        type: 'WARNING',
        timestamp: 'Just now',
        read: false,
      });

      return { success: true, nextToken };
    }

    return { success: true };
  }

  async laboratoryCheckIn(visitId: string): Promise<QueueEntry> {
    const labQueue = this.queues['DEP-LAB'];
    const entry = labQueue.find((q) => q.visitId === visitId);
    if (entry) {
      entry.status = 'WAITING';
      this.portalState.status = 'WAITING';
      return entry;
    }
    throw new Error('Referral not found');
  }

  async markSampleCollected(visitId: string): Promise<{ success: boolean; status: string }> {
    const labQueue = this.queues['DEP-LAB'];
    const entry = labQueue.find((q) => q.visitId === visitId);
    if (entry) {
      entry.status = 'COMPLETED';
    }

    const labStage = this.portalState.journeyTimeline.find((j) => j.id === 'JRN-03');
    if (labStage) {
      labStage.status = 'IN_PROGRESS';
      labStage.instructions = 'Sample collected. Diagnostic results pending.';
    }

    this.portalState.notifications.unshift({
      id: `NOT-${Date.now()}`,
      title: 'Blood Sample Collected',
      message: 'Your sample has been collected and sent to the hematology analyzer. Results pending (~20 mins).',
      type: 'INFO',
      timestamp: 'Just now',
      read: false,
    });

    return { success: true, status: 'SAMPLE_COLLECTED' };
  }

  async getLaboratoryWorkstation(): Promise<any> {
    return {
      referrals: [],
      statRequests: [],
      urgentRequests: [],
      routineRequests: [],
      awaitingAcknowledgement: [],
      inService: [],
      resultsPending: [],
      resultsReady: [],
      counters: await this.getServiceCounters('DEP-LAB'),
      metrics: {
        totalStatCount: 0,
        unacknowledgedStatCount: 0,
        urgentCount: 0,
        routineCount: 0,
        activeProceduresCount: 1,
        resultsReadyCount: 0,
        avgAcknowledgementSeconds: 32.5,
      },
    };
  }

  async acknowledgeLaboratoryReferral(referralId: string, staffName?: string): Promise<{ success: boolean; status: string; acknowledgedAt: string }> {
    return { success: true, status: 'ACKNOWLEDGED', acknowledgedAt: new Date().toISOString() };
  }

  async startLaboratoryProcedure(referralId: string, staffName?: string): Promise<{ success: boolean; status: string }> {
    return { success: true, status: 'IN_SERVICE' };
  }

  async reviewDiagnosticResults(referralId: string, doctorName?: string): Promise<{ success: boolean; status: string; reviewedAt: string }> {
    return { success: true, status: 'REVIEWED', reviewedAt: new Date().toISOString() };
  }

  async getEmergencyTransfers(): Promise<any[]> {
    return [];
  }

  async acknowledgeEmergencyTransfer(transferId: string, staffName?: string): Promise<{ success: boolean; status: string }> {
    return { success: true, status: 'ACKNOWLEDGED' };
  }

  async markResultsReady(visitId: string, resultsSummary?: string): Promise<{ success: boolean; status: string; followUpDoctor?: string; roomNumber?: string }> {
    const labStage = this.portalState.journeyTimeline.find((j) => j.id === 'JRN-03');
    if (labStage) {
      labStage.status = 'COMPLETED';
      labStage.completedAt = 'Just now';
    }

    // Set next destination to Doctor Round 2
    const round2 = this.portalState.journeyTimeline.find((j) => j.id === 'JRN-04');
    if (round2) {
      round2.status = 'WAITING';
      round2.estimatedWaitMinutes = 10;
    }

    this.portalState.currentDepartment = 'General Medicine';
    this.portalState.departmentLocation = 'Ground Floor, Room 103';
    this.portalState.nextDestination = {
      departmentName: 'General Medicine (Follow-up)',
      floor: 'Ground Floor',
      roomOrCounter: 'Room 103',
      instructions: 'Diagnostic lab results are ready. Return to Dr. Mehta for prescription & review.',
      estimatedWaitMinutes: 10,
    };

    this.portalState.notifications.unshift({
      id: `NOT-${Date.now()}`,
      title: 'Diagnostic Results Ready',
      message: 'Your lab report has been transmitted to Dr. Mehta. Please return to Room 103 for follow-up.',
      type: 'SUCCESS',
      timestamp: 'Just now',
      read: false,
    });

    return { success: true, status: 'RESULTS_READY' };
  }

  async pharmacyDispense(visitId: string, completeVisit?: boolean): Promise<{ success: boolean; visitCompleted: boolean }> {
    const pharmStage = this.portalState.journeyTimeline.find((j) => j.id === 'JRN-05');
    if (pharmStage) {
      pharmStage.status = 'COMPLETED';
      pharmStage.completedAt = 'Just now';
    }

    if (completeVisit) {
      this.portalState.status = 'COMPLETED';
      this.portalState.nextDestination = undefined;
      this.portalState.notifications.unshift({
        id: `NOT-${Date.now()}`,
        title: 'Visit Completed',
        message: 'Your outpatient visit at FlowCare Hospital is complete. Take medications as directed. Get well soon!',
        type: 'SUCCESS',
        timestamp: 'Just now',
        read: false,
      });
    }

    return { success: true, visitCompleted: !!completeVisit };
  }

  async getHospitalKPIs(): Promise<HospitalKPIs> {
    return {
      totalActiveVisits: 58,
      totalWaitingPatients: 42,
      avgObservedWaitMinutes: 28,
      patientsServedToday: 184,
      activeCounters: this.departments.reduce((sum, d) => sum + d.activeCounters, 0),
      congestedDepartmentsCount: this.departments.filter((d) => d.congestionLevel === 'CRITICAL' || d.congestionLevel === 'BUSY').length,
      systemConnectionStatus: 'CONNECTED',
      lastRefreshedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    };
  }

  async getDepartmentMetrics(_departmentId?: string): Promise<DepartmentMetrics[]> {
    return this.departments.map((d) => ({
      departmentId: d.id,
      departmentName: d.name,
      waitingPatients: d.totalWaiting,
      patientsInService: d.activePatients,
      completedToday: d.id === 'DEP-REG' ? 120 : d.id === 'DEP-GM' ? 64 : d.id === 'DEP-LAB' ? 38 : 52,
      activeCounters: d.activeCounters,
      totalCounters: d.totalCounters,
      avgWaitTimeMinutes: d.estimatedWaitMinutes,
      avgServiceDurationMinutes: d.id === 'DEP-LAB' ? 10 : d.id === 'DEP-GM' ? 8 : 4,
      congestionStatus: d.congestionLevel,
      hourlyArrivals: [
        { hour: '08:00', count: 12 },
        { hour: '09:00', count: 28 },
        { hour: '10:00', count: 34 },
        { hour: '11:00', count: 24 },
        { hour: '12:00', count: 18 },
      ],
    }));
  }

  async getCongestionAlerts(): Promise<CongestionAlert[]> {
    const lab = this.departments.find((d) => d.id === 'DEP-LAB');
    if (!lab || lab.activeCounters >= 3) return [];

    return [
      {
        id: 'ALT-LAB-01',
        departmentId: 'DEP-LAB',
        departmentName: 'Diagnostic Laboratory',
        severity: 'CRITICAL',
        waitingPatients: lab.totalWaiting,
        activeCounters: lab.activeCounters,
        avgServiceDurationMinutes: 10,
        estimatedWaitMinutes: lab.estimatedWaitMinutes,
        recommendedCounters: 3,
        feasibleCounters: 3,
        createdAt: '10 mins ago',
        message: 'Severe congestion in Phlebotomy. 30 patients waiting with only 1 counter active. Estimated wait time exceeds 2.5 hours.',
      },
    ];
  }

  async getServiceCounters(departmentId?: string): Promise<ServiceCounter[]> {
    if (departmentId) {
      return this.serviceCounters.filter((c) => c.departmentId === departmentId);
    }
    return [...this.serviceCounters];
  }

  async toggleCounter(counterId: string, isActive: boolean, setAsDefault = false): Promise<{ success: boolean; message: string; activeCounters?: number }> {
    const counter = this.serviceCounters.find((c) => c.id === counterId);
    if (counter) {
      counter.isActive = isActive;
      if (isActive && !counter.assignedStaffName) {
        const avail = this.staffResources.find((s) => s.isAvailable);
        if (avail) {
          counter.assignedStaffName = avail.name;
          avail.isAvailable = false;
        }
      } else if (!isActive && counter.assignedStaffName) {
        const assigned = this.staffResources.find((s) => s.name === counter.assignedStaffName);
        if (assigned) assigned.isAvailable = true;
        counter.assignedStaffName = undefined;
      }
    }
    const dept = this.departments.find((d) => d.id === counter?.departmentId);
    if (dept) {
      const activeCount = this.serviceCounters.filter((c) => c.departmentId === dept.id && c.isActive).length;
      dept.activeCounters = Math.max(1, activeCount);
      dept.estimatedWaitMinutes = Math.max(5, Math.floor(((dept.totalWaiting || 10) * 10) / dept.activeCounters));
      dept.congestionLevel = dept.estimatedWaitMinutes <= 45 ? 'NORMAL' : 'BUSY';
    }
    return {
      success: true,
      message: `Counter ${counter?.counterName} updated. Crowd divided across ${dept?.activeCounters || 1} active equipment stations.${setAsDefault ? ' Saved as default baseline.' : ''}`,
      activeCounters: dept?.activeCounters
    };
  }

  async setDefaultCounterConfig(departmentId?: string): Promise<{ success: boolean; message: string }> {
    return {
      success: true,
      message: 'Current counter allocation and crowd division saved as default operational baseline.'
    };
  }

  async getStaffResources(departmentId?: string): Promise<Staff[]> {
    if (departmentId) {
      return this.staffResources.filter((s) => s.departmentId === departmentId);
    }
    return [...this.staffResources];
  }

  async getAdminDoctors(): Promise<any[]> {
    const docs = await this.getDoctorRoster();
    return docs.map((d: any) => ({
      id: d.id,
      name: d.name,
      username: `dr.${d.id.toLowerCase().replace('-', '')}`,
      email: `${d.id.toLowerCase()}@flowcare.hospital`,
      hasAccount: true,
      departmentId: d.departmentId,
      departmentName: d.departmentName,
      floor: d.floor,
      roomNumber: d.roomNumber,
      specialization: d.specialization,
      isAvailable: d.isAvailable,
      dutyStatus: d.dutyStatus,
      shiftName: d.shiftName,
      shiftStart: d.shiftStart,
      shiftEnd: d.shiftEnd,
      waitingPatientsCount: 2,
      currentServingToken: null,
      completedCount: 5,
    }));
  }

  async updateAdminDoctor(_payload: any): Promise<any> {
    return { success: true, message: 'Doctor updated' };
  }

  async runSimulation(input: SimulationInput): Promise<SimulationResult> {
    // Deterministic mathematical modeling simulating backend SimPy discrete-event simulation
    const waiting = input.waitingPatients || 30;
    const duration = input.avgServiceDurationMinutes || 10;

    // Baseline (1 counter)
    const baseClearance = waiting * duration; // 300 mins
    const baseAvgWait = Math.round(baseClearance / 2 - 5); // 145 mins
    const baseMaxWait = baseClearance - duration; // 290 mins

    // Proposed 2 counters
    const c2Clearance = Math.round(waiting / 2) * duration; // 150 mins
    const c2AvgWait = Math.round(c2Clearance / 2 - 5); // 70 mins
    const c2MaxWait = c2Clearance - duration; // 140 mins

    // Proposed 3 counters
    const c3Clearance = Math.round(waiting / 3) * duration; // 100 mins
    const c3AvgWait = Math.round(c3Clearance / 2 - 5); // 45 mins
    const c3MaxWait = c3Clearance - duration; // 90 mins

    const queueOverTimeBaseline = [
      { minute: 0, queueLength: waiting },
      { minute: 60, queueLength: Math.max(0, waiting - 6) },
      { minute: 120, queueLength: Math.max(0, waiting - 12) },
      { minute: 180, queueLength: Math.max(0, waiting - 18) },
      { minute: 240, queueLength: Math.max(0, waiting - 24) },
      { minute: 300, queueLength: 0 },
    ];

    const queueOverTime2 = [
      { minute: 0, queueLength: waiting },
      { minute: 30, queueLength: Math.max(0, waiting - 6) },
      { minute: 60, queueLength: Math.max(0, waiting - 12) },
      { minute: 90, queueLength: Math.max(0, waiting - 18) },
      { minute: 120, queueLength: Math.max(0, waiting - 24) },
      { minute: 150, queueLength: 0 },
    ];

    const queueOverTime3 = [
      { minute: 0, queueLength: waiting },
      { minute: 20, queueLength: Math.max(0, waiting - 6) },
      { minute: 40, queueLength: Math.max(0, waiting - 12) },
      { minute: 60, queueLength: Math.max(0, waiting - 18) },
      { minute: 80, queueLength: Math.max(0, waiting - 24) },
      { minute: 100, queueLength: 0 },
    ];

    return {
      id: `SIM-${Date.now()}`,
      departmentId: input.departmentId,
      departmentName: 'Diagnostic Laboratory',
      executedAt: new Date().toLocaleTimeString(),
      baseline: {
        scenarioName: 'Scenario A: Baseline (1 Counter)',
        activeCounters: 1,
        queueClearanceMinutes: baseClearance,
        avgWaitTimeMinutes: baseAvgWait,
        maxWaitTimeMinutes: baseMaxWait,
        patientsServed: waiting,
        remainingQueue: 0,
        resourceUtilizationPercent: 98.5,
        queueOverTime: queueOverTimeBaseline,
      },
      proposedScenarios: [
        {
          scenarioName: 'Scenario B: Dual Counter (2 Counters)',
          activeCounters: 2,
          queueClearanceMinutes: c2Clearance,
          avgWaitTimeMinutes: c2AvgWait,
          maxWaitTimeMinutes: c2MaxWait,
          patientsServed: waiting,
          remainingQueue: 0,
          resourceUtilizationPercent: 89.2,
          queueOverTime: queueOverTime2,
        },
        {
          scenarioName: 'Scenario C: Recommended Tri-Counter (3 Counters)',
          activeCounters: 3,
          queueClearanceMinutes: c3Clearance,
          avgWaitTimeMinutes: c3AvgWait,
          maxWaitTimeMinutes: c3MaxWait,
          patientsServed: waiting,
          remainingQueue: 0,
          resourceUtilizationPercent: 81.4,
          queueOverTime: queueOverTime3,
        },
      ],
      recommendedCounters: 3,
      estimatedWaitReductionPercent: 66.7,
      isFeasibleWithCurrentStaff: true,
    };
  }

  async getRecommendations(): Promise<Recommendation[]> {
    return [...this.recommendations];
  }

  async approveRecommendation(recommendationId: string): Promise<{ success: boolean; message: string; updatedWaitMinutes: number }> {
    const rec = this.recommendations.find((r) => r.id === recommendationId);
    if (!rec) throw new Error('Recommendation not found');

    rec.status = 'APPROVED';

    // Apply resource changes in Diagnostic Laboratory
    const lab = this.departments.find((d) => d.id === 'DEP-LAB');
    if (lab) {
      lab.activeCounters = 3;
      lab.estimatedWaitMinutes = 45;
      lab.congestionLevel = 'NORMAL';
    }

    // Activate the two counters
    this.serviceCounters.forEach((c) => {
      if (c.departmentId === 'DEP-LAB') {
        c.isActive = true;
      }
    });

    // Reallocate the available qualified staff
    const stf1 = this.staffResources.find((s) => s.id === 'STF-014');
    if (stf1) {
      stf1.isAvailable = false;
      stf1.currentAssignment = 'Station LAB-C02';
    }
    const stf2 = this.staffResources.find((s) => s.id === 'STF-019');
    if (stf2) {
      stf2.isAvailable = false;
      stf2.currentAssignment = 'Station LAB-C03';
    }

    // Update patient portal estimated wait
    if (this.portalState.currentDepartment === 'Diagnostic Laboratory') {
      this.portalState.estimatedWaitMinutes = 45;
      if (this.portalState.nextDestination) {
        this.portalState.nextDestination.estimatedWaitMinutes = 45;
      }
    }

    return {
      success: true,
      message: 'Recommendation approved. Activated Phlebotomy Stations 2 & 3 with staff Manoj Pillai & Geeta Menon. Wait time reduced by 66.7%.',
      updatedWaitMinutes: 45,
    };
  }

  async rejectRecommendation(recommendationId: string, reason?: string): Promise<{ success: boolean; message: string }> {
    const rec = this.recommendations.find((r) => r.id === recommendationId);
    if (!rec) throw new Error('Recommendation not found');

    rec.status = 'REJECTED';
    rec.reviewNotes = reason || 'Rejected by Administrator';
    return {
      success: true,
      message: 'Recommendation marked as rejected.',
    };
  }

  // Inclusive Patient Assistance & Public Queue Display
  async recallPatient(queueId: string): Promise<{ success: boolean; callEventId: string; token: string; destination: string; isRecall: boolean }> {
    return {
      success: true,
      callEventId: `RECALL-${Date.now()}`,
      token: 'GM-024',
      destination: 'Room 103',
      isRecall: true,
    };
  }

  async getPublicQueueDisplay(department?: string): Promise<any> {
    return {
      hospitalName: 'FlowCare Multi-Specialty Hospital',
      serverTime: new Date().toLocaleTimeString(),
      currentFilter: department || 'ALL',
      nowServing: [
        {
          id: 'Q-01',
          token: 'GM-024',
          departmentName: 'General Medicine',
          departmentCode: 'GM',
          destination: 'Room 103',
          floor: '1st Floor',
          status: 'CALLED',
          callEventId: 'CALL-001',
          calledAt: 'Just now',
        },
        {
          id: 'Q-02',
          token: 'LAB-012',
          departmentName: 'Diagnostic Laboratory',
          departmentCode: 'LAB',
          destination: 'Phlebotomy Counter 1',
          floor: 'Ground Floor',
          status: 'IN_SERVICE',
          callEventId: 'CALL-002',
          calledAt: '3 mins ago',
        },
      ],
      recentlyCalled: [
        { token: 'GM-024', departmentCode: 'GM', destination: 'Room 103', time: '11:45', callEventId: 'CALL-001' },
        { token: 'LAB-012', departmentCode: 'LAB', destination: 'Counter 1', time: '11:42', callEventId: 'CALL-002' },
        { token: 'PH-008', departmentCode: 'PHARM', destination: 'Counter 2', time: '11:38', callEventId: 'CALL-003' },
      ],
      departmentSummary: [
        { code: 'GM', name: 'General Medicine', waitingCount: 4, activeCounters: 2 },
        { code: 'LAB', name: 'Diagnostic Laboratory', waitingCount: 30, activeCounters: 1 },
        { code: 'PHARM', name: 'Central Pharmacy', waitingCount: 3, activeCounters: 1 },
      ],
    };
  }

  async getPublicAnnouncements(): Promise<any[]> {
    return [
      {
        id: 'ANN-01',
        token: 'GM-024',
        departmentName: 'General Medicine',
        departmentCode: 'GM',
        destination: 'Room 103',
        isRecall: false,
        timestamp: new Date().toISOString(),
      },
    ];
  }

  async updatePatientPreferences(accessToken: string, prefs: any): Promise<any> {
    if (prefs.preferredLanguage) {
      this.portalState.preferredLanguage = prefs.preferredLanguage;
    }
    if (prefs.navigationAssistanceRequested !== undefined) {
      this.portalState.navigationAssistanceRequested = prefs.navigationAssistanceRequested;
      this.portalState.assistanceStatus = prefs.navigationAssistanceRequested ? 'PENDING' : 'NONE';
    }
    return { success: true, ...prefs };
  }

  async getAssistedPatientsRoster(): Promise<any[]> {
    return [
      {
        patientId: 'PT-1001',
        patientName: 'Rahul Sharma',
        age: 34,
        gender: 'MALE',
        preferredLanguage: 'hi',
        assistancePreference: 'VOICE',
        hasSmartphone: true,
        assistanceStatus: 'PENDING',
        assignedEscortName: null,
        token: 'GM-024',
        currentDepartment: 'General Medicine',
        currentDepartmentCode: 'GM',
        currentFloor: '1st Floor',
        destination: 'Room 103',
        registeredAt: '09:15 AM',
      },
    ];
  }

  async updateAssistedPatientStatus(patientId: string, status: string, escortName?: string): Promise<any> {
    return { success: true, patientId, assistanceStatus: status, assignedEscortName: escortName || 'Staff Volunteer' };
  }

  // Doctor Roster & Workstation
  async getDoctorRoster(): Promise<any[]> {
    return [
      {
        id: 'DOC-001',
        name: 'Dr. Ramesh Mehta',
        departmentId: 'DEP-GM',
        departmentName: 'General Medicine',
        departmentCode: 'GM',
        floor: 'Ground Floor',
        roomNumber: 'Room 101',
        specialization: 'General Medicine',
        isAvailable: true,
        dutyStatus: 'AVAILABLE',
        shiftName: 'Morning Shift',
        shiftStart: '08:00',
        shiftEnd: '14:00',
        maxDailyPatients: 40,
        qualificationsSummary: 'MBBS, MD (Internal Medicine) - 14 yrs exp',
        activeConsultationsCount: 1,
        waitingPatientsCount: 2,
        currentServingToken: 'GM-024',
        schedules: [
          { id: 'SCH-1', dayOfWeek: 'Monday', shiftName: 'Morning Shift', shiftStart: '08:00', shiftEnd: '14:00', roomNumber: 'Room 101', isActive: true },
          { id: 'SCH-2', dayOfWeek: 'Tuesday', shiftName: 'Morning Shift', shiftStart: '08:00', shiftEnd: '14:00', roomNumber: 'Room 101', isActive: true },
        ],
      },
      {
        id: 'DOC-002',
        name: 'Dr. Anjali Sen',
        departmentId: 'DEP-GM',
        departmentName: 'General Medicine',
        departmentCode: 'GM',
        floor: 'Ground Floor',
        roomNumber: 'Room 102',
        specialization: 'General Medicine',
        isAvailable: true,
        dutyStatus: 'AVAILABLE',
        shiftName: 'Morning Shift',
        shiftStart: '08:00',
        shiftEnd: '14:00',
        maxDailyPatients: 35,
        qualificationsSummary: 'MBBS, DNB (Family Medicine) - 9 yrs exp',
        activeConsultationsCount: 0,
        waitingPatientsCount: 1,
        currentServingToken: null,
        schedules: [],
      },
      {
        id: 'DOC-004',
        name: 'Dr. Priya Swaminathan',
        departmentId: 'DEP-CARD',
        departmentName: 'Cardiology OPD',
        departmentCode: 'CARD',
        floor: '1st Floor',
        roomNumber: 'Room 201',
        specialization: 'Cardiology',
        isAvailable: true,
        dutyStatus: 'AVAILABLE',
        shiftName: 'Morning Shift',
        shiftStart: '08:00',
        shiftEnd: '14:00',
        maxDailyPatients: 25,
        qualificationsSummary: 'MBBS, MD, DM (Cardiology), FACC - 12 yrs exp',
        activeConsultationsCount: 0,
        waitingPatientsCount: 1,
        currentServingToken: null,
        schedules: [],
      },
      {
        id: 'DOC-006',
        name: 'Dr. Harpreet Kaur',
        departmentId: 'DEP-ORTHO',
        departmentName: 'Orthopedics OPD',
        departmentCode: 'ORTHO',
        floor: 'Ground Floor',
        roomNumber: 'Room 108',
        specialization: 'Orthopedics',
        isAvailable: true,
        dutyStatus: 'AVAILABLE',
        shiftName: 'Morning Shift',
        shiftStart: '08:00',
        shiftEnd: '14:00',
        maxDailyPatients: 30,
        qualificationsSummary: 'MBBS, MS (Orthopedics) - 15 yrs exp',
        activeConsultationsCount: 0,
        waitingPatientsCount: 2,
        currentServingToken: null,
        schedules: [],
      },
      {
        id: 'DOC-008',
        name: 'Dr. Neha Deshmukh',
        departmentId: 'DEP-PED',
        departmentName: 'Pediatrics OPD',
        departmentCode: 'PED',
        floor: 'Ground Floor',
        roomNumber: 'Room 112',
        specialization: 'Pediatrics',
        isAvailable: true,
        dutyStatus: 'AVAILABLE',
        shiftName: 'Morning Shift',
        shiftStart: '08:00',
        shiftEnd: '14:00',
        maxDailyPatients: 35,
        qualificationsSummary: 'MBBS, MD (Pediatrics) - 11 yrs exp',
        activeConsultationsCount: 0,
        waitingPatientsCount: 1,
        currentServingToken: null,
        schedules: [],
      },
    ];
  }

  async updateDoctorStatus(doctorId: string, dutyStatus: string): Promise<any> {
    return { success: true, doctorId, dutyStatus, isAvailable: dutyStatus === 'AVAILABLE' };
  }

  async getDoctorQueue(doctorId: string): Promise<any> {
    return {
      doctorId,
      doctorName: 'Dr. Ramesh Mehta',
      specialization: 'General Medicine',
      roomNumber: 'Room 101',
      dutyStatus: 'AVAILABLE',
      currentPatient: {
        id: 'Q-01',
        token: 'GM-024',
        patientName: 'Rahul Sharma',
        patientAge: 34,
        priority: 'NORMAL',
        status: 'IN_SERVICE',
        assignedRoomOrCounter: 'Room 101',
        estimatedWaitMinutes: 0,
      },
      calledPatients: [],
      waitingPatients: [
        {
          id: 'Q-02',
          token: 'GM-025',
          patientName: 'Sunita Devi',
          patientAge: 58,
          priority: 'URGENT',
          status: 'WAITING',
          assignedRoomOrCounter: 'Room 101',
          estimatedWaitMinutes: 10,
        },
        {
          id: 'Q-03',
          token: 'GM-026',
          patientName: 'Amit Patel',
          patientAge: 42,
          priority: 'NORMAL',
          status: 'WAITING',
          assignedRoomOrCounter: 'Room 101',
          estimatedWaitMinutes: 20,
        },
      ],
      totalWaiting: 2,
      completedCount: 14,
    };
  }

  async referSpecialist(payload: { visitId: string; targetDoctorId: string; referralNotes: string; priority?: string }): Promise<any> {
    return {
      success: true,
      visitId: payload.visitId,
      specialistName: 'Dr. Priya Swaminathan',
      specialization: 'Cardiology',
      roomNumber: 'Room 201',
      token: 'CARD-014',
      stageId: 'STG-CARD-01',
    };
  }

  async noShowPatient(queueId: string, _userName?: string): Promise<any> {
    return { success: true, queueId, status: 'NO_SHOW' };
  }

  async deferPatient(queueId: string, positions?: number, _userName?: string): Promise<any> {
    return { success: true, queueId, newPosition: 5, deferredCount: 1 };
  }

  async searchPatients(query?: string): Promise<any[]> {
    const all = [
      { id: 'PT-1001', fullName: 'Rahul Sharma', age: 34, gender: 'MALE', contactPhone: '+91 98765 43210', preferredLanguage: 'hi', registeredAt: '2026-11-20', totalVisits: 3, lastVisitDate: '28 Nov 2026', lastVisitReason: 'Hypertension & Chest pain', lastDoctor: 'Dr. Ramesh Mehta' },
      { id: 'PT-1002', fullName: 'Sunita Devi', age: 58, gender: 'FEMALE', contactPhone: '+91 98111 22334', preferredLanguage: 'pa', registeredAt: '2026-11-15', totalVisits: 2, lastVisitDate: '25 Nov 2026', lastVisitReason: 'Joint Pain (Knee osteoarthritis)', lastDoctor: 'Dr. Harpreet Kaur' },
      { id: 'PT-1003', fullName: 'Manoj Kumar Roy', age: 47, gender: 'MALE', contactPhone: '+91 94333 55667', preferredLanguage: 'bn', registeredAt: '2026-11-10', totalVisits: 1, lastVisitDate: '10 Nov 2026', lastVisitReason: 'Type 2 Diabetes Routine Checkup', lastDoctor: 'Dr. Anjali Sen' },
    ];
    if (!query) return all;
    return all.filter(p => p.fullName.toLowerCase().includes(query.toLowerCase()) || p.contactPhone.includes(query) || p.id.toLowerCase().includes(query.toLowerCase()));
  }

  async getPatientHistory(patientId: string): Promise<any> {
    return {
      patient: { id: patientId, fullName: 'Rahul Sharma', age: 34, gender: 'MALE', phone: '+91 98765 43210', language: 'hi' },
      history: [
        {
          visitId: 'VIS-2026-0001',
          date: '28 Nov 2026, 09:30 AM',
          reason: 'Acute Chest Discomfort',
          type: 'OPD',
          status: 'ACTIVE',
          doctorName: 'Dr. Ramesh Mehta',
          specialization: 'General Medicine',
          stages: [
            { id: 's1', stageName: 'Reception & Triage', departmentName: 'Reception Desk', status: 'COMPLETED', roomOrCounter: 'Desk 1', completedAt: '09:35 AM' },
            { id: 's2', stageName: 'Doctor Consultation', departmentName: 'General Medicine', status: 'COMPLETED', roomOrCounter: 'Room 101', completedAt: '10:00 AM' },
            { id: 's3', stageName: 'Diagnostic Laboratory', departmentName: 'Laboratory', status: 'IN_PROGRESS', roomOrCounter: 'Counter 1', completedAt: null },
          ],
        },
        {
          visitId: 'VIS-2026-0000',
          date: '14 Oct 2026, 11:15 AM',
          reason: 'Seasonal Viral Fever & Cough',
          type: 'OPD',
          status: 'COMPLETED',
          doctorName: 'Dr. Anjali Sen',
          specialization: 'General Medicine',
          stages: [],
        },
      ],
    };
  }

  async getCongestionForecast(): Promise<any> {
    return {
      generatedAt: new Date().toISOString(),
      overallCongestionIndex: 42,
      peakWindow: '11:00 AM - 01:30 PM',
      projections: [
        { departmentId: 'DEP-LAB', departmentName: 'Diagnostic Laboratory', departmentCode: 'LAB', floor: '1st Floor', minutesAhead: 15, currentWaiting: 30, activeCounters: 1, predictedQueueLength: 32, predictedWaitMinutes: 155, riskLevel: 'CRITICAL', recommendedAction: 'Immediately activate +2 backup counters in Phlebotomy.' },
        { departmentId: 'DEP-LAB', departmentName: 'Diagnostic Laboratory', departmentCode: 'LAB', floor: '1st Floor', minutesAhead: 30, currentWaiting: 30, activeCounters: 1, predictedQueueLength: 35, predictedWaitMinutes: 175, riskLevel: 'CRITICAL', recommendedAction: 'Activate phlebotomy reserve counters immediately.' },
        { departmentId: 'DEP-LAB', departmentName: 'Diagnostic Laboratory', departmentCode: 'LAB', floor: '1st Floor', minutesAhead: 60, currentWaiting: 30, activeCounters: 1, predictedQueueLength: 40, predictedWaitMinutes: 200, riskLevel: 'CRITICAL', recommendedAction: 'Severe bottlenecks projected. Deploy backup phlebotomist.' },
        { departmentId: 'DEP-LAB', departmentName: 'Diagnostic Laboratory', departmentCode: 'LAB', floor: '1st Floor', minutesAhead: 120, currentWaiting: 30, activeCounters: 1, predictedQueueLength: 48, predictedWaitMinutes: 240, riskLevel: 'CRITICAL', recommendedAction: 'Shift changeover reinforcement required.' },
        { departmentId: 'DEP-GM', departmentName: 'General Medicine', departmentCode: 'GM', floor: 'Ground Floor', minutesAhead: 15, currentWaiting: 4, activeCounters: 3, predictedQueueLength: 5, predictedWaitMinutes: 22, riskLevel: 'NORMAL', recommendedAction: 'Queue moving smoothly. Clinician capacity sufficient.' },
        { departmentId: 'DEP-GM', departmentName: 'General Medicine', departmentCode: 'GM', floor: 'Ground Floor', minutesAhead: 30, currentWaiting: 4, activeCounters: 3, predictedQueueLength: 6, predictedWaitMinutes: 25, riskLevel: 'NORMAL', recommendedAction: 'Optimal counter operation.' },
        { departmentId: 'DEP-GM', departmentName: 'General Medicine', departmentCode: 'GM', floor: 'Ground Floor', minutesAhead: 60, currentWaiting: 4, activeCounters: 3, predictedQueueLength: 8, predictedWaitMinutes: 32, riskLevel: 'MODERATE', recommendedAction: 'Prepare OPD Room 104 if arrivals surge past 12:00 PM.' },
        { departmentId: 'DEP-GM', departmentName: 'General Medicine', departmentCode: 'GM', floor: 'Ground Floor', minutesAhead: 120, currentWaiting: 4, activeCounters: 3, predictedQueueLength: 6, predictedWaitMinutes: 24, riskLevel: 'LOW', recommendedAction: 'Capacity balanced.' },
      ],
    };
  }

  async getAvailableAppointmentSlots(_doctorId?: string, date?: string): Promise<any> {
    return {
      date: date || '2026-11-29',
      slots: [
        { slot: '09:00 AM', isAvailable: true },
        { slot: '09:30 AM', isAvailable: false },
        { slot: '10:00 AM', isAvailable: true },
        { slot: '10:30 AM', isAvailable: true },
        { slot: '11:00 AM', isAvailable: true },
        { slot: '11:30 AM', isAvailable: false },
        { slot: '02:00 PM', isAvailable: true },
        { slot: '02:30 PM', isAvailable: true },
        { slot: '03:00 PM', isAvailable: true },
        { slot: '03:30 PM', isAvailable: true },
        { slot: '04:00 PM', isAvailable: true },
      ],
    };
  }

  async bookAppointment(payload: any): Promise<any> {
    const bookingReference = `APT-${Math.floor(10000 + Math.random() * 90000)}`;
    return {
      success: true,
      bookingReference,
      patientName: payload.patientName,
      departmentName: 'General Medicine',
      doctorName: 'Dr. Ramesh Mehta',
      appointmentDate: payload.appointmentDate,
      timeSlot: payload.timeSlot,
      status: 'BOOKED',
      instructions: 'Please arrive 15 minutes before your time slot. Scan your barcode at the reception desk.',
    };
  }

  async checkInAppointment(bookingRef: string): Promise<any> {
    return {
      success: true,
      bookingReference: bookingRef,
      patientId: 'PT-2099',
      visitId: 'VIS-2026-0988',
      accessToken: 'acc-998811',
      token: 'GM-033',
      doctorName: 'Dr. Ramesh Mehta',
      roomNumber: 'Room 101',
      portalUrl: '/patient/visit/acc-998811',
    };
  }

  async getAppointments(): Promise<any[]> {
    return [
      { id: 'apt-1', bookingReference: 'APT-48291', patientName: 'Pooja Hegde', patientPhone: '+91 99887 76655', departmentName: 'Cardiology OPD', doctorName: 'Dr. Priya Swaminathan', appointmentDate: '2026-11-29', timeSlot: '10:00 AM', symptoms: 'Follow-up ECG Review', priority: 'ROUTINE', status: 'BOOKED', createdAt: '2026-11-28 14:00' },
      { id: 'apt-2', bookingReference: 'APT-48292', patientName: 'Mohan Lal', patientPhone: '+91 91234 56789', departmentName: 'Orthopedics OPD', doctorName: 'Dr. Harpreet Kaur', appointmentDate: '2026-11-29', timeSlot: '11:00 AM', symptoms: 'Post-op knee assessment', priority: 'ROUTINE', status: 'BOOKED', createdAt: '2026-11-28 15:30' },
    ];
  }

  async getAuditLogs(_eventType?: string): Promise<any[]> {
    return [
      { id: 'log-1', eventType: 'EMERGENCY_OVERRIDE', userName: 'Reception Desk (Priya Verma)', userRole: 'RECEPTIONIST', departmentCode: 'GM', patientId: 'PT-1002', token: 'EM-029', details: 'Severe acute asthma attack - priority bumped to Position 1', timestamp: '28 Nov 2026 10:15:22' },
      { id: 'log-2', eventType: 'SPECIALIST_REFERRAL', userName: 'Dr. Ramesh Mehta', userRole: 'DOCTOR', departmentCode: 'CARD', patientId: 'PT-1001', token: 'CARD-014', details: 'Patient referred to Dr. Priya Swaminathan (Cardiology). Suspected angina.', timestamp: '28 Nov 2026 09:45:00' },
      { id: 'log-3', eventType: 'DUTY_STATUS_CHANGE', userName: 'Dr. Rajesh Kothari', userRole: 'DOCTOR', departmentCode: 'GM', details: 'Doctor status changed to ON_BREAK', timestamp: '28 Nov 2026 09:30:10' },
      { id: 'log-4', eventType: 'PATIENT_REGISTRATION', userName: 'Reception Desk', userRole: 'RECEPTIONIST', departmentCode: 'GM', patientId: 'PT-1001', token: 'GM-024', details: 'New patient registered: Rahul Sharma', timestamp: '28 Nov 2026 09:15:00' },
    ];
  }

  async submitPatientFeedback(payload: any): Promise<any> {
    return { success: true, feedbackId: `FB-${Date.now()}`, ...payload };
  }

  async getFeedbackAnalytics(): Promise<any> {
    return {
      totalResponses: 148,
      averageOverallRating: 4.8,
      averageWaitTimeRating: 4.3,
      averageStaffCourtesyRating: 4.9,
      averageCleanlinessRating: 4.9,
      averageAudioNavRating: 4.7,
      satisfactionRate: 95.8,
      ratingDistribution: { '5': 118, '4': 24, '3': 4, '2': 2, '1': 0 },
      recentReviews: [
        { id: 'rev-1', overallRating: 5, waitTimeRating: 5, staffCourtesyRating: 5, audioNavRating: 5, comments: 'The Punjabi audio instructions guided my father right to Room 108. Remarkable accessibility!', language: 'pa', date: '28 Nov 2026' },
        { id: 'rev-2', overallRating: 5, waitTimeRating: 4, staffCourtesyRating: 5, audioNavRating: 5, comments: 'Paperless QR scan and live wait estimate kept us calm and informed throughout.', language: 'en', date: '28 Nov 2026' },
        { id: 'rev-3', overallRating: 4, waitTimeRating: 4, staffCourtesyRating: 5, audioNavRating: 4, comments: 'Good experience, fast doctor consultation.', language: 'hi', date: '27 Nov 2026' },
      ],
    };
  }

  async addCaregiver(_visitId: string, payload: any): Promise<any> {
    const accessToken = `care-${Math.random().toString(36).substring(2, 10)}`;
    return {
      success: true,
      caregiverId: `CG-${Date.now()}`,
      accessToken,
      portalUrl: `/caregiver/portal/${accessToken}`,
      patientName: 'Rahul Sharma',
      relationship: payload.relationship || 'FAMILY',
    };
  }

  async getCaregiverPortalData(_accessToken: string): Promise<any> {
    return {
      caregiverName: 'Ananya Sharma',
      relationship: 'SPOUSE',
      patientName: 'Rahul Sharma',
      age: 34,
      gender: 'MALE',
      token: 'GM-024',
      currentDepartment: 'Diagnostic Laboratory',
      currentFloor: '1st Floor',
      currentRoom: 'Counter LAB-C01',
      queuePosition: 2,
      estimatedWaitMinutes: 14,
      visitStatus: 'ACTIVE',
      assignedDoctor: 'Dr. Ramesh Mehta',
      doctorSpecialization: 'General Medicine',
      startedAt: '09:15 AM',
      serverTime: '10:14:32',
    };
  }
}

export const mockApi = new MockFlowCareApi();
