import { describe, it, expect } from 'vitest';
import { mockApi } from '../api/adapters/mockAdapter';

describe('FlowCare Mock API Adapter Integrity', () => {
  it('registers a patient visit and issues consultation token', async () => {
    const res = await mockApi.registerVisit({
      fullName: 'Vikram Seth',
      age: 35,
      gender: 'MALE',
      visitReason: 'Chest congestion',
      visitType: 'OPD',
      departmentId: 'DEP-GM',
    });

    expect(res.patientId).toBeDefined();
    expect(res.visitId).toBeDefined();
    expect(res.token).toContain('GM-');
    expect(res.estimatedWaitMinutes).toBeGreaterThan(0);
    expect(res.status).toBe('WAITING');
  });

  it('retrieves patient portal data with multi-stage journey', async () => {
    const portal = await mockApi.getPatientPortalData('demo-access-token');

    expect(portal.patientName).toBe('Rahul Sharma');
    expect(portal.token).toBe('GM-024');
    expect(portal.journeyTimeline.length).toBeGreaterThanOrEqual(4);
    expect(portal.journeyTimeline[0].stageName).toContain('Registration');
  });

  it('runs discrete-event capacity simulation for diagnostic lab', async () => {
    const sim = await mockApi.runSimulation({
      departmentId: 'DEP-LAB',
      waitingPatients: 30,
      currentActiveCounters: 1,
      proposedActiveCounters: 3,
      avgServiceDurationMinutes: 10,
      simulationHorizonMinutes: 360,
    });

    expect(sim.baseline.queueClearanceMinutes).toBe(300);
    expect(sim.proposedScenarios.length).toBe(2);
    // Proposed tri-counter should clear queue in 100 minutes (66.7% reduction)
    expect(sim.proposedScenarios[1].queueClearanceMinutes).toBe(100);
    expect(sim.estimatedWaitReductionPercent).toBeCloseTo(66.7, 1);
  });

  it('approves recommendation and immediately updates active counters and wait times', async () => {
    const initialRecs = await mockApi.getRecommendations();
    expect(initialRecs[0].status).toBe('PENDING');

    const approval = await mockApi.approveRecommendation(initialRecs[0].id);
    expect(approval.success).toBe(true);
    expect(approval.updatedWaitMinutes).toBe(45);

    const depts = await mockApi.getDepartments();
    const lab = depts.find((d) => d.id === 'DEP-LAB');
    expect(lab?.activeCounters).toBe(3);
    expect(lab?.estimatedWaitMinutes).toBe(45);
    expect(lab?.congestionLevel).toBe('NORMAL');
  });
});
