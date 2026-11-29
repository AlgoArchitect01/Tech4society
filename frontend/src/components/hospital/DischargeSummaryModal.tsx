import React from 'react';
import { FlowCareLogo } from '../common/FlowCareLogo';
import { Printer, X, CheckCircle2, ShieldCheck } from 'lucide-react';

interface DischargeSummaryProps {
  isOpen: boolean;
  onClose: () => void;
  patientName?: string;
  patientAge?: number;
  patientGender?: string;
  patientId?: string;
  visitId?: string;
  doctorName?: string;
  dischargeSummary?: {
    visitId?: string;
    visitStatus?: string;
    dischargeStatus?: string;
    dischargedBy?: string;
    registrationDateTime?: string;
    completedAt?: string;
    visitReason?: string;
    clinicalNotes?: string;
    consultedDoctors?: string[];
    diagnosticServices?: any[];
    medications?: any[];
    pharmacyStatus?: string;
    finalInstructions?: string;
    followUpDate?: string;
  };
}

export const DischargeSummaryModal: React.FC<DischargeSummaryProps> = ({
  isOpen,
  onClose,
  patientName = 'Patient',
  patientAge,
  patientGender,
  patientId = '',
  visitId = '',
  doctorName = 'Attending Physician',
  dischargeSummary,
}) => {
  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const isAuthorizedDischarge = dischargeSummary?.dischargeStatus === 'AUTHORIZED' || dischargeSummary?.visitStatus === 'COMPLETED';
  const doctorsList = dischargeSummary?.consultedDoctors?.length ? dischargeSummary.consultedDoctors : [doctorName];
  const diagList = dischargeSummary?.diagnosticServices || [];
  const medList = dischargeSummary?.medications || [];

  return (
    <div className="fixed inset-0 z-50 bg-clinical-navy/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-clinical-white w-full max-w-2xl rounded-2xl shadow-modal border border-clinical-border overflow-hidden my-8">
        {/* Modal Controls (Hidden in Print) */}
        <div className="bg-slate-50 border-b border-clinical-border px-6 py-3 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-clinical-blue" />
            <span className="text-xs font-bold text-clinical-navy uppercase tracking-wider">
              Authorized Hospital Visit & Discharge Summary
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 bg-clinical-blue text-clinical-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1.5 shadow-subtle"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Summary</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-clinical-secondary hover:text-clinical-navy hover:bg-slate-200 rounded-md transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Sheet */}
        <div className="p-8 font-sans text-clinical-navy space-y-6 print:p-0">
          {/* Hospital Header */}
          <div className="flex items-start justify-between border-b-2 border-clinical-blue pb-4">
            <div>
              <FlowCareLogo size="lg" showTagline />
              <p className="text-[11px] text-clinical-secondary mt-1">
                FlowCare Central Hospital • Multi-Specialty Operations<br />
                Authenticated Visit Record • Authorized Digital Summary
              </p>
            </div>

            <div className="text-right">
              <span className="text-xs font-mono font-bold px-2.5 py-1 bg-clinical-ice border border-slate-200 rounded text-clinical-blue inline-block">
                {isAuthorizedDischarge ? 'OPD DISCHARGE SUMMARY' : 'ACTIVE VISIT RECORD'}
              </span>
              <p className="text-[11px] text-clinical-secondary mt-1.5">
                Registered: {dischargeSummary?.registrationDateTime || new Date().toLocaleDateString('en-GB')}<br />
                Status: <strong className={isAuthorizedDischarge ? 'text-clinical-normal' : 'text-clinical-blue'}>
                  {isAuthorizedDischarge ? 'Completed & Authorized' : (dischargeSummary?.visitStatus || 'IN_PROGRESS')}
                </strong>
                {dischargeSummary?.completedAt && (
                  <>
                    <br />Completed: <strong>{dischargeSummary.completedAt}</strong>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Patient Demographic Card */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-clinical-ice p-4 rounded-xl border border-slate-200 text-xs">
            <div>
              <span className="text-clinical-secondary block text-[10px] uppercase">Patient Name</span>
              <span className="font-bold text-clinical-navy">{patientName}</span>
            </div>
            <div>
              <span className="text-clinical-secondary block text-[10px] uppercase">Age / Gender</span>
              <span className="font-semibold text-clinical-navy">
                {patientAge ? `${patientAge} Years` : 'Adult'} • {patientGender || 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-clinical-secondary block text-[10px] uppercase">Patient ID</span>
              <span className="font-mono font-bold text-clinical-navy">{patientId || '—'}</span>
            </div>
            <div>
              <span className="text-clinical-secondary block text-[10px] uppercase">Visit Reference</span>
              <span className="font-mono font-bold text-clinical-blue">{visitId || '—'}</span>
            </div>
          </div>

          {/* Clinical Consultation Notes */}
          <div className="space-y-2 text-xs">
            <h4 className="font-bold uppercase tracking-wider text-clinical-secondary text-[11px] border-b border-slate-200 pb-1">
              1. Attending Clinical Team & Consultation Summary
            </h4>
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 space-y-1.5">
              <div>
                <span className="font-semibold text-clinical-navy">Consulted Doctor(s): </span>
                <span>{doctorsList.join(', ')}</span>
              </div>
              <div>
                <span className="font-semibold text-clinical-navy">Reason for Visit: </span>
                <span>{dischargeSummary?.visitReason || 'Outpatient clinical consultation'}</span>
              </div>
              {dischargeSummary?.clinicalNotes && (
                <div>
                  <span className="font-semibold text-clinical-navy">Recorded Clinical Notes: </span>
                  <span className="text-slate-700">{dischargeSummary.clinicalNotes}</span>
                </div>
              )}
            </div>
          </div>

          {/* Diagnostic Lab Tests */}
          <div className="space-y-2 text-xs">
            <h4 className="font-bold uppercase tracking-wider text-clinical-secondary text-[11px] border-b border-slate-200 pb-1">
              2. Diagnostic Services & Report Availability
            </h4>
            {diagList.length === 0 ? (
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-clinical-secondary">
                No diagnostic laboratory services ordered for this visit.
              </div>
            ) : (
              <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/40 text-emerald-950 space-y-1.5">
                {diagList.map((d: any) => (
                  <div key={d.id} className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{d.testName}</span>
                    <span className="font-bold flex items-center gap-1 text-clinical-normal">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {d.status} {d.resultValue ? `(${d.resultValue} ${d.unit || ''})` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Prescribed Medications */}
          <div className="space-y-2 text-xs">
            <h4 className="font-bold uppercase tracking-wider text-clinical-secondary text-[11px] border-b border-slate-200 pb-1">
              3. Pharmacy & Medication Dispensing ({dischargeSummary?.pharmacyStatus || 'NOT_REQUIRED'})
            </h4>
            {medList.length === 0 ? (
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-clinical-secondary">
                No pharmacy prescription required during this visit.
              </div>
            ) : (
              <table className="w-full text-left border border-slate-200 rounded-lg overflow-hidden">
                <thead className="bg-slate-100 text-[10px] text-clinical-secondary uppercase">
                  <tr>
                    <th className="p-2">Medication</th>
                    <th className="p-2">Dosage / Freq</th>
                    <th className="p-2">Instructions</th>
                    <th className="p-2 text-right">Dispensed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11px]">
                  {medList.map((m: any) => (
                    <tr key={m.id}>
                      <td className="p-2 font-bold text-clinical-navy">{m.medicationName}</td>
                      <td className="p-2">{m.dosage} • {m.frequency} ({m.duration})</td>
                      <td className="p-2">{m.instructions || 'Take as advised'}</td>
                      <td className="p-2 text-right font-semibold text-clinical-normal">
                        {m.dispensedQuantity}/{m.prescribedQuantity} ({m.status})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Discharge Instructions & Signature */}
          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div className="space-y-1">
              <span className="font-bold text-clinical-navy block">Doctor-Approved Final Instructions:</span>
              <p className="text-clinical-secondary text-[11px] leading-relaxed">
                {dischargeSummary?.finalInstructions || 'Follow the clinical directions provided by your attending physician.'}
              </p>
              {dischargeSummary?.followUpDate && (
                <p className="text-[11px] font-semibold text-clinical-blue mt-1">
                  Recommended Follow-Up: {dischargeSummary.followUpDate}
                </p>
              )}
            </div>

            <div className="text-right flex flex-col justify-end">
              <div className="border-b border-slate-400 w-48 ml-auto mb-1" />
              <span className="font-bold text-clinical-navy block">{dischargeSummary?.dischargedBy || doctorName}</span>
              <span className="text-[10px] text-clinical-secondary">Authorized Discharge Signatory • FlowCare OPD</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
