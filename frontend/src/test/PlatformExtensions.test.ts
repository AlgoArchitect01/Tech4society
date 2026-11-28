import { describe, it, expect } from 'vitest';
import { calculateDijkstraRoute, HOSPITAL_NODES } from '../components/hospital/IndoorNavigationModal';
import { mockApi } from '../api/adapters/mockAdapter';

describe('Platform Extensions & Accessibility Engine', () => {
  describe('Feature 2: Dijkstra Shortest Path 2D Indoor Navigation', () => {
    it('should find optimal route from Main Reception (REC) to Consultation Room 101', () => {
      const route = calculateDijkstraRoute('REC', 'ROOM_101');
      expect(route.path.length).toBeGreaterThanOrEqual(3);
      expect(route.path[0]).toBe('REC');
      expect(route.path[route.path.length - 1]).toBe('ROOM_101');
      expect(route.totalDistanceMeters).toBe(43); // 18m + 15m + 10m
      expect(route.steps.length).toBe(3);
    });

    it('should find optimal route from Main Reception to 1st Floor Diagnostic Laboratory', () => {
      const route = calculateDijkstraRoute('REC', 'LAB_1ST_FLOOR');
      expect(route.path[0]).toBe('REC');
      expect(route.path[route.path.length - 1]).toBe('LAB_1ST_FLOOR');
      expect(route.totalDistanceMeters).toBe(50); // 18m + 12m + 20m
      expect(route.steps.some(s => s.instructions.en.includes('Elevator'))).toBe(true);
      expect(route.steps.some(s => s.instructions.hi.includes('लिफ्ट'))).toBe(true);
    });

    it('should provide multilingual turn-by-turn guidance in all 7 scripts', () => {
      const route = calculateDijkstraRoute('REC', 'PHARMACY');
      const step1 = route.steps[0];
      expect(step1.instructions.en).toBeDefined();
      expect(step1.instructions.hi).toBeDefined();
      expect(step1.instructions.pa).toBeDefined();
      expect(step1.instructions.mr).toBeDefined();
      expect(step1.instructions.or).toBeDefined();
      expect(step1.instructions.te).toBeDefined();
      expect(step1.instructions.bn).toBeDefined();
    });
  });

  describe('Part D & E: Multi-Doctor Roster & Workstation', () => {
    it('should return doctor roster with duty status and queue statistics', async () => {
      const roster = await mockApi.getDoctorRoster();
      expect(roster.length).toBeGreaterThanOrEqual(5);
      const drMehta = roster.find(d => d.id === 'DOC-001');
      expect(drMehta).toBeDefined();
      expect(drMehta?.dutyStatus).toBe('AVAILABLE');
      expect(drMehta?.specialization).toBe('General Medicine');
      expect(drMehta?.roomNumber).toBe('Room 101');
    });

    it('should update doctor duty status', async () => {
      const res = await mockApi.updateDoctorStatus('DOC-001', 'ON_BREAK');
      expect(res.success).toBe(true);
      expect(res.dutyStatus).toBe('ON_BREAK');
      expect(res.isAvailable).toBe(false);
    });

    it('should fetch doctor specific queue', async () => {
      const queue = await mockApi.getDoctorQueue('DOC-001');
      expect(queue.doctorId).toBe('DOC-001');
      expect(queue.waitingPatients).toBeDefined();
      expect(queue.totalWaiting).toBeGreaterThanOrEqual(1);
    });

    it('should issue specialist referral to target doctor', async () => {
      const ref = await mockApi.referSpecialist({
        visitId: 'VIS-2026-0001',
        targetDoctorId: 'DOC-004',
        referralNotes: 'Severe chest angina',
        priority: 'URGENT',
      });
      expect(ref.success).toBe(true);
      expect(ref.specialization).toBe('Cardiology');
      expect(ref.token).toContain('CARD');
    });
  });

  describe('Feature 1: Proactive Congestion Forecasting', () => {
    it('should return projections across 15, 30, 60, and 120 minutes', async () => {
      const forecast = await mockApi.getCongestionForecast();
      expect(forecast.projections).toBeDefined();
      const timeframes = forecast.projections.map((p: any) => p.minutesAhead);
      expect(timeframes).toContain(15);
      expect(timeframes).toContain(30);
      expect(timeframes).toContain(60);
      expect(timeframes).toContain(120);
      
      const labCritical = forecast.projections.find((p: any) => p.departmentCode === 'LAB' && p.riskLevel === 'CRITICAL');
      expect(labCritical).toBeDefined();
      expect(labCritical.recommendedAction).toBeDefined();
    });
  });

  describe('Feature 5: Online Appointment Booking & Check-In', () => {
    it('should return available 30-minute consultation slots', async () => {
      const data = await mockApi.getAvailableAppointmentSlots('DOC-001', '2026-11-29');
      expect(data.slots.length).toBeGreaterThanOrEqual(8);
      expect(data.slots[0].slot).toBe('09:00 AM');
    });

    it('should book an appointment with unique reference', async () => {
      const apt = await mockApi.bookAppointment({
        patientName: 'Sunita Devi',
        patientPhone: '+91 98111 22334',
        appointmentDate: '2026-11-29',
        timeSlot: '10:00 AM',
      });
      expect(apt.success).toBe(true);
      expect(apt.bookingReference).toContain('APT-');
      expect(apt.status).toBe('BOOKED');
    });

    it('should check in appointment and issue queue token', async () => {
      const checkIn = await mockApi.checkInAppointment('APT-12345');
      expect(checkIn.success).toBe(true);
      expect(checkIn.token).toBeDefined();
      expect(checkIn.portalUrl).toContain('/patient/visit/');
    });
  });

  describe('Feature 6: Returning Patient Identification', () => {
    it('should find returning patient by query', async () => {
      const results = await mockApi.searchPatients('Rahul');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results[0].fullName).toBe('Rahul Sharma');
      expect(results[0].totalVisits).toBeGreaterThanOrEqual(1);
    });

    it('should retrieve full past visit history for a patient', async () => {
      const history = await mockApi.getPatientHistory('PT-1001');
      expect(history.patient.id).toBe('PT-1001');
      expect(history.history.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Feature 8 & 10: Caregiver Portal & Feedback Quality Analytics', () => {
    it('should create caregiver link and return sanitized portal view', async () => {
      const caregiver = await mockApi.addCaregiver('VIS-2026-0001', {
        caregiverName: 'Ananya Sharma',
        caregiverPhone: '+91 98765 11223',
        relationship: 'SPOUSE',
      });
      expect(caregiver.success).toBe(true);
      expect(caregiver.portalUrl).toContain('/caregiver/portal/');

      const portalData = await mockApi.getCaregiverPortalData(caregiver.accessToken);
      expect(portalData.patientName).toBe('Rahul Sharma');
      expect(portalData.currentDepartment).toBeDefined();
      expect(portalData.estimatedWaitMinutes).toBeDefined();
    });

    it('should record feedback and compute analytics', async () => {
      const submitRes = await mockApi.submitPatientFeedback({
        token: 'GM-024',
        overallRating: 5,
        waitTimeRating: 4,
        staffCourtesyRating: 5,
        cleanlinessRating: 5,
        audioNavRating: 5,
        comments: 'Great service',
        language: 'hi',
      });
      expect(submitRes.success).toBe(true);

      const analytics = await mockApi.getFeedbackAnalytics();
      expect(analytics.averageOverallRating).toBeGreaterThanOrEqual(4.0);
      expect(analytics.satisfactionRate).toBeGreaterThanOrEqual(90);
      expect(analytics.ratingDistribution['5']).toBeDefined();
    });
  });
});
