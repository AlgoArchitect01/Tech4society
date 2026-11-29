import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/common/StatusBadge';
import { MetricCard } from '../components/common/MetricCard';
import {
  Pill,
  Clock,
  CheckCircle2,
  UserCheck,
  Activity,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  Stethoscope,
  ClipboardCheck
} from 'lucide-react';

export const PharmacyPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [notice, setNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [selectedRxId, setSelectedRxId] = useState<string | null>(null);
  const [partialQtyByItem, setPartialQtyByItem] = useState<Record<string, number>>({});
  const [notesByItem, setNotesByItem] = useState<Record<string, string>>({});
  const [reassignedDoctorId, setReassignedDoctorId] = useState<string>('');

  const { data: pharmacyData } = useQuery({
    queryKey: ['pharmacyWorkstation'],
    queryFn: () => api.getPharmacyWorkstation(),
    refetchInterval: 3000,
  });

  const { data: doctorRoster = [] } = useQuery({
    queryKey: ['doctorRoster'],
    queryFn: () => api.getDoctorRoster(),
  });

  const prescriptions: any[] = pharmacyData?.prescriptions || [];
  const metrics = pharmacyData?.metrics || {};
  const myEmployee = pharmacyData?.myEmployee;

  const focusedRx =
    prescriptions.find((rx) => rx.id === selectedRxId) ||
    prescriptions.find((rx) => !['DISPENSED', 'CANCELLED'].includes(rx.status) || (rx.requiresFinalReview && !rx.finalReviewRequested)) ||
    prescriptions[0] ||
    null;

  const refreshPharmacy = () => {
    setErrorNotice(null);
    queryClient.invalidateQueries({ queryKey: ['pharmacyWorkstation'] });
    queryClient.invalidateQueries({ queryKey: ['queue'] });
    queryClient.invalidateQueries({ queryKey: ['doctorQueue'] });
    queryClient.invalidateQueries({ queryKey: ['patientPortal'] });
    queryClient.invalidateQueries({ queryKey: ['hospitalKPIs'] });
  };

  const acknowledgeMutation = useMutation({
    mutationFn: (rxId: string) => api.acknowledgePrescription(rxId),
    onSuccess: () => {
      setNotice('Prescription acknowledged.');
      refreshPharmacy();
    },
    onError: (err: any) => setErrorNotice(err?.message || 'Unable to acknowledge prescription.'),
  });

  const callMutation = useMutation({
    mutationFn: (entryId: string) => api.callPatient(entryId),
    onSuccess: () => {
      setNotice('Patient token called to Pharmacy Dispensing Counter.');
      refreshPharmacy();
    },
    onError: (err: any) => setErrorNotice(err?.message || 'Unable to call pharmacy patient.'),
  });

  const startVerifMutation = useMutation({
    mutationFn: (rxId: string) => api.startPrescriptionVerification(rxId),
    onSuccess: () => {
      setNotice('Prescription verification & preparation started.');
      refreshPharmacy();
    },
    onError: (err: any) => setErrorNotice(err?.message || 'Unable to start verification.'),
  });

  const itemDispenseMutation = useMutation({
    mutationFn: (p: { rxId: string; itemId: string; action: 'DISPENSE' | 'PARTIAL' | 'UNAVAILABLE'; dispensedQuantity?: number; notes?: string }) =>
      api.dispensePrescriptionItem(p.rxId, p.itemId, {
        action: p.action,
        dispensedQuantity: p.dispensedQuantity,
        notes: p.notes,
      }),
    onSuccess: (_res, vars) => {
      setNotice(`Recorded ${vars.action} status cleanly.`);
      refreshPharmacy();
    },
    onError: (err: any) => setErrorNotice(err?.message || 'Unable to update dispensing item.'),
  });

  const completeRxMutation = useMutation({
    mutationFn: (rxId: string) => api.completePrescription(rxId),
    onSuccess: () => {
      setNotice('Pharmacy processing marked complete. Patient will NOT be auto-discharged when final doctor review is authorized.');
      refreshPharmacy();
    },
    onError: (err: any) => setErrorNotice(err?.message || 'Verify or resolve all prescription items first.'),
  });

  const sendFinalReviewMutation = useMutation({
    mutationFn: (p: { rxId: string; docId?: string }) => api.sendPrescriptionForFinalReview(p.rxId, p.docId || undefined),
    onSuccess: (res: any) => {
      setNotice(`Patient queued with ${res.doctorName} (${res.roomNumber}) for Final Doctor Review. Token: ${res.finalReviewToken}.`);
      refreshPharmacy();
    },
    onError: (err: any) => setErrorNotice(err?.message || 'Unable to queue final doctor review.'),
  });

  const pharmacistName = myEmployee?.name || user?.name || 'Hospital Pharmacist';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-clinical-navy">
              Central Pharmacy Dispensing Workstation
            </h1>
            <span className="px-2 py-0.5 bg-teal-50 text-clinical-teal border border-teal-200 text-[10px] font-bold rounded">
              {pharmacistName} • {myEmployee?.dutyStatus || 'AVAILABLE'}
            </span>
          </div>
          <p className="text-xs md:text-sm text-clinical-secondary mt-1">
            Structured Prescription Verification, Item-Level Dispensing & Final Doctor Review Handover
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-clinical-normal border border-emerald-200 text-xs font-semibold rounded-full w-fit">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{prescriptions.length} Prescriptions Tracked</span>
        </span>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <MetricCard title="New Rx" value={String(metrics.newPrescriptionsCount ?? 0)} subtext="Issued by doctor" icon={Pill} />
        <MetricCard title="Waiting / Called" value={String((metrics.waitingCount ?? 0) + (metrics.calledCount ?? 0))} subtext="Queue desk" icon={Clock} />
        <MetricCard title="Verifying" value={String(metrics.inVerificationCount ?? 0)} subtext="Active fill" icon={ClipboardCheck} />
        <MetricCard title="Partial / Unavail" value={String((metrics.partialCount ?? 0) + (metrics.unavailableCount ?? 0))} subtext="Doctor alert if unavail" icon={AlertTriangle} />
        <MetricCard title="Awaiting Final Review" value={String(metrics.awaitingFinalReviewCount ?? 0)} subtext="Sent to doctor" icon={Stethoscope} />
        <MetricCard title="Completed" value={String(metrics.completedCount ?? 0)} subtext="Rx resolved" icon={CheckCircle2} />
      </div>

      {errorNotice && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900 flex items-center justify-between">
          <span>{errorNotice}</span>
          <button onClick={() => setErrorNotice(null)} className="font-bold underline">Dismiss</button>
        </div>
      )}

      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-clinical-normal shrink-0" />
            <span>{notice}</span>
          </div>
          <button onClick={() => setNotice(null)} className="font-bold underline">Dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Focused Prescription Verification & Item Dispensing */}
        <div className="lg:col-span-7 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle flex flex-col justify-between space-y-4">
          {focusedRx ? (
            <>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-clinical-border">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-clinical-secondary">
                      Prescription {focusedRx.token || focusedRx.id} • Visit {focusedRx.visitId}
                    </span>
                    <h2 className="text-base font-bold text-clinical-navy">
                      {focusedRx.patientName} ({focusedRx.patientAge}y, {focusedRx.patientGender})
                    </h2>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={focusedRx.status} size="sm" />
                    {focusedRx.queueStatus && <StatusBadge status={focusedRx.queueStatus} size="sm" />}
                  </div>
                </div>

                <div className="bg-clinical-ice rounded-lg p-3.5 border border-slate-200 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-clinical-secondary">Prescribing Doctor:</span>
                    <span className="font-bold text-clinical-navy">{focusedRx.prescribingDoctorName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-clinical-secondary">Allergy Info:</span>
                    <span className="font-semibold text-amber-800">{focusedRx.allergyNotes || 'None documented'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-clinical-secondary">Final Doctor Review Plan:</span>
                    <span className="font-bold text-purple-800">
                      {focusedRx.requiresFinalReview ? `Required (${focusedRx.followUpDoctorName})` : 'Not Required'}
                    </span>
                  </div>
                  {focusedRx.clinicalInstructions && (
                    <div className="pt-1 border-t border-slate-200 text-slate-700">
                      <strong>Instructions:</strong> {focusedRx.clinicalInstructions}
                    </div>
                  )}
                </div>

                {/* Action Bar */}
                <div className="flex flex-wrap gap-2">
                  {focusedRx.status === 'ISSUED' && (
                    <button
                      onClick={() => acknowledgeMutation.mutate(focusedRx.id)}
                      disabled={acknowledgeMutation.isPending}
                      className="px-3 py-1.5 bg-clinical-blue text-white rounded-lg text-xs font-bold hover:bg-blue-700"
                    >
                      Acknowledge Prescription
                    </button>
                  )}
                  {focusedRx.queueEntryId && focusedRx.queueStatus === 'WAITING' && (
                    <button
                      onClick={() => callMutation.mutate(focusedRx.queueEntryId)}
                      disabled={callMutation.isPending}
                      className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 flex items-center gap-1"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Call Patient ({focusedRx.token})</span>
                    </button>
                  )}
                  {!['IN_VERIFICATION', 'DISPENSED', 'PARTIALLY_DISPENSED'].includes(focusedRx.status) && (
                    <button
                      onClick={() => startVerifMutation.mutate(focusedRx.id)}
                      disabled={startVerifMutation.isPending}
                      className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-bold hover:bg-amber-700 flex items-center gap-1"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>Start Verification</span>
                    </button>
                  )}
                </div>

                {/* Individual Medication Items (Strict Read-Only Dosage, Pharmacist Controls Quantity/Status Only) */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-clinical-navy">
                    Prescribed Medications ({(focusedRx.items || []).length} Item(s))
                  </h3>
                  {(focusedRx.items || []).map((item: any) => (
                    <div key={item.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-clinical-navy">{item.medicationName}</span>
                          <span className="text-slate-600 block text-[11px]">
                            Dosage: <strong>{item.dosage}</strong> • {item.frequency} • {item.duration} • Prescribed Qty: <strong>{item.prescribedQuantity}</strong>
                          </span>
                          {item.instructions && (
                            <span className="text-[11px] text-slate-500 block">{item.instructions}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-clinical-teal">
                            Dispensed: {item.dispensedQuantity}/{item.prescribedQuantity}
                          </span>
                          <StatusBadge status={item.status} size="sm" />
                        </div>
                      </div>

                      {item.status !== 'DISPENSED' && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                          <input
                            type="number"
                            min={1}
                            max={item.prescribedQuantity}
                            value={partialQtyByItem[item.id] ?? item.prescribedQuantity}
                            onChange={(e) => setPartialQtyByItem({ ...partialQtyByItem, [item.id]: Number(e.target.value) })}
                            className="w-16 p-1 border rounded text-[11px] bg-white"
                            title="Dispense quantity"
                          />
                          <input
                            type="text"
                            value={notesByItem[item.id] || ''}
                            onChange={(e) => setNotesByItem({ ...notesByItem, [item.id]: e.target.value })}
                            placeholder="Optional dispensing/stock note..."
                            className="flex-1 min-w-[140px] p-1 border rounded text-[11px] bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => itemDispenseMutation.mutate({
                              rxId: focusedRx.id,
                              itemId: item.id,
                              action: 'DISPENSE',
                              dispensedQuantity: item.prescribedQuantity,
                              notes: notesByItem[item.id],
                            })}
                            className="px-2.5 py-1 bg-emerald-600 text-white rounded text-[11px] font-bold hover:bg-emerald-700"
                          >
                            Dispense Full
                          </button>
                          <button
                            type="button"
                            onClick={() => itemDispenseMutation.mutate({
                              rxId: focusedRx.id,
                              itemId: item.id,
                              action: 'PARTIAL',
                              dispensedQuantity: partialQtyByItem[item.id] || Math.max(1, Math.floor(item.prescribedQuantity / 2)),
                              notes: notesByItem[item.id],
                            })}
                            className="px-2.5 py-1 bg-amber-500 text-white rounded text-[11px] font-bold hover:bg-amber-600"
                          >
                            Partial Fill
                          </button>
                          <button
                            type="button"
                            onClick={() => itemDispenseMutation.mutate({
                              rxId: focusedRx.id,
                              itemId: item.id,
                              action: 'UNAVAILABLE',
                              notes: notesByItem[item.id] || 'Out of stock in dispensary',
                            })}
                            className="px-2.5 py-1 bg-red-600 text-white rounded text-[11px] font-bold hover:bg-red-700"
                          >
                            Mark Unavailable
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Completion & Final Doctor Review Handover Footer */}
              <div className="pt-4 border-t border-clinical-border space-y-2">
                {focusedRx.requiresFinalReview && !focusedRx.finalReviewRequested && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-clinical-secondary">If designated physician is off-duty, authorized reassignment:</span>
                    <select
                      value={reassignedDoctorId}
                      onChange={(e) => setReassignedDoctorId(e.target.value)}
                      className="p-1.5 border rounded bg-white text-xs"
                    >
                      <option value="">Use Care Plan Doctor ({focusedRx.followUpDoctorName})</option>
                      {doctorRoster.map((d: any) => (
                        <option key={d.id} value={d.id}>{d.name} ({d.dutyStatus})</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  {!focusedRx.completedAt && (
                    <button
                      onClick={() => completeRxMutation.mutate(focusedRx.id)}
                      disabled={completeRxMutation.isPending}
                      className="flex-1 py-2.5 bg-clinical-teal text-white text-xs font-bold rounded-lg hover:bg-teal-700 flex items-center justify-center gap-1.5"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Complete Pharmacy Processing</span>
                    </button>
                  )}

                  {focusedRx.requiresFinalReview && !focusedRx.finalReviewRequested && (
                    <button
                      onClick={() => sendFinalReviewMutation.mutate({ rxId: focusedRx.id, docId: reassignedDoctorId })}
                      disabled={sendFinalReviewMutation.isPending}
                      className="flex-1 py-2.5 bg-purple-600 text-white text-xs font-bold rounded-lg hover:bg-purple-700 flex items-center justify-center gap-1.5"
                    >
                      <Stethoscope className="w-4 h-4" />
                      <span>Send Patient for Final Doctor Review</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {focusedRx.finalReviewRequested && (
                    <div className="flex-1 py-2 px-3 bg-purple-50 border border-purple-200 text-purple-900 rounded-lg text-xs font-bold text-center">
                      Forwarded to {focusedRx.followUpDoctorName} for Final Consultation & Discharge
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="py-16 text-center space-y-2">
              <Pill className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-clinical-navy">No prescriptions currently assigned to Pharmacy</p>
            </div>
          )}
        </div>

        {/* Prescriptions Queue Directory */}
        <div className="lg:col-span-5 bg-clinical-white border border-clinical-border rounded-xl p-6 shadow-subtle flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-clinical-border mb-4">
            <div>
              <h3 className="text-sm font-bold text-clinical-navy">Authorized Prescriptions Queue</h3>
              <span className="text-xs text-clinical-secondary">Select a prescription to verify & dispense</span>
            </div>
            <span className="text-xs font-bold text-clinical-teal">{prescriptions.length} Total</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 max-h-[460px]">
            {prescriptions.map((rx) => {
              const isSelected = focusedRx?.id === rx.id;
              return (
                <button
                  type="button"
                  key={rx.id}
                  onClick={() => setSelectedRxId(rx.id)}
                  className={`w-full text-left p-3 rounded-lg border text-xs flex items-center justify-between transition-colors ${
                    isSelected ? 'bg-blue-50/70 border-clinical-blue' : 'bg-clinical-ice border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-clinical-navy">{rx.token || 'RX'}</span>
                      <span className="font-semibold text-clinical-navy">{rx.patientName}</span>
                    </div>
                    <span className="text-[11px] text-clinical-secondary mt-0.5 block">
                      {rx.visitId} • {rx.prescribingDoctorName} • {(rx.items || []).length} item(s)
                    </span>
                  </div>
                  <StatusBadge status={rx.status} size="sm" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
