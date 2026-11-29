// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SmartDoctorSelector } from '../components/hospital/SmartDoctorSelector';
import { api } from '../api';

vi.mock('../api', () => ({
  api: {
    getDoctorRoster: vi.fn(),
  },
}));

const MOCK_ROSTER = [
  {
    id: 'DOC-GM-2',
    name: 'Dr. Aarav Kulkarni',
    departmentId: 'DEP-GM',
    departmentName: 'General Medicine',
    departmentCode: 'GM',
    roomNumber: 'Room 104',
    specialization: 'Internal Medicine',
    isAvailable: true,
    isEligible: true,
    dutyStatus: 'AVAILABLE',
    activeConsultationsCount: 0,
    waitingPatientsCount: 2,
    calledPatientsCount: 0,
    estimatedWaitMinutes: 10,
    waitEstimateLabel: '~10 min est.',
    avgConsultationMinutes: 5,
    isDurationFallback: false,
    nextAvailableAppointment: '10:30 AM',
    isRecommended: true,
    recommendationRank: 1,
    recommendationReason: 'Recommended: Estimated waiting time of 10 minutes and 2 patients ahead.',
  },
  {
    id: 'DOC-GM-OFF',
    name: 'Dr. Zoya Khan',
    departmentId: 'DEP-GM',
    departmentName: 'General Medicine',
    departmentCode: 'GM',
    roomNumber: 'Room 105',
    specialization: 'Internal Medicine',
    isAvailable: false,
    isEligible: false,
    ineligibilityReason: 'Doctor is currently Off Duty.',
    dutyStatus: 'OFF_DUTY',
    activeConsultationsCount: 0,
    waitingPatientsCount: 0,
    calledPatientsCount: 0,
    estimatedWaitMinutes: null,
    waitEstimateLabel: 'Estimate unavailable',
    avgConsultationMinutes: 12,
    isDurationFallback: true,
    nextAvailableAppointment: null,
    isRecommended: false,
    recommendationRank: null,
    recommendationReason: 'Ineligible: Doctor is currently Off Duty.',
  },
];

describe('SmartDoctorSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (api.getDoctorRoster as any).mockResolvedValue(MOCK_ROSTER);
  });

  it('renders recommended doctor, workload metrics, unavailable estimate label, and 9 sort options', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onSelect = vi.fn();
    render(
      <QueryClientProvider client={qc}>
        <SmartDoctorSelector
          mode="selection"
          departmentId="DEP-GM"
          selectedDoctorId="DOC-GM-2"
          onSelectDoctor={onSelect}
        />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Dr. Aarav Kulkarni')).toBeTruthy();
    });

    expect(screen.getByText('~10 min est.')).toBeTruthy();
    expect(screen.getByText('Estimate unavailable')).toBeTruthy();
    expect(screen.getByText(/Recommended: Estimated waiting time of 10 minutes/i)).toBeTruthy();

    const sortSelect = screen.getByLabelText('Sort doctors') as HTMLSelectElement;
    expect(sortSelect.options.length).toBe(9);

    // Clicking ineligible off-duty doctor must NOT fire onSelect
    fireEvent.click(screen.getByText('Dr. Zoya Khan'));
    expect(onSelect).not.toHaveBeenCalled();

    // Clear Filters resets search and sort
    const searchInput = screen.getByLabelText('Search doctor name or ID') as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: 'Aarav' } });
    fireEvent.click(screen.getByText('Clear Filters'));
    expect(searchInput.value).toBe('');
  });
});
