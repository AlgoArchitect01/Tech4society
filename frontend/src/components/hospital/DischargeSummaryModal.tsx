import React from 'react';
import { FlowCareLogo } from '../common/FlowCareLogo';
import { Printer, X, CheckCircle2, ShieldCheck } from 'lucide-react';

interface DischargeSummaryProps {
  isOpen: boolean;
  onClose: () => void;
  patientName?: string;
  patientId?: string;
  visitId?: string;
  doctorName?: string;
}

export const DischargeSummaryModal: React.FC<DischargeSummaryProps> = ({
  isOpen,
  onClose,
  patientName = 'Rahul Sharma',
  patientId = 'PT-1001',
  visitId = 'VIS-2026-0001',
  doctorName = 'Dr. Ramesh Mehta',
}) => {
  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-clinical-navy/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-clinical-white w-full max-w-2xl rounded-2xl shadow-modal border border-clinical-border overflow-hidden my-8">
        {/* Modal Controls (Hidden in Print) */}
        <div className="bg-slate-50 border-b border-clinical-border px-6 py-3 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-clinical-blue" />
            <span className="text-xs font-bold text-clinical-navy uppercase tracking-wider">
              Clinical Visit & Discharge Summary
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
                National Healthcare Campus, Wing A • Emergency: 108 • OPD: Ext 100
              </p>
            </div>

            <div className="text-right">
              <span className="text-xs font-mono font-bold px-2.5 py-1 bg-clinical-ice border border-slate-200 rounded text-clinical-blue inline-block">
                OPD DISCHARGE SHEET
              </span>
              <p className="text-[11px] text-clinical-secondary mt-1.5">
                Date: {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}<br />
                Status: <strong className="text-clinical-normal">Completed & Cleared</strong>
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
              <span className="font-semibold text-clinical-navy">24 Years • Male</span>
            </div>
            <div>
              <span className="text-clinical-secondary block text-[10px] uppercase">Patient ID</span>
              <span className="font-mono font-bold text-clinical-navy">{patientId}</span>
            </div>
            <div>
              <span className="text-clinical-secondary block text-[10px] uppercase">Visit Reference</span>
              <span className="font-mono font-bold text-clinical-blue">{visitId}</span>
            </div>
          </div>

          {/* Clinical Consultation Notes */}
          <div className="space-y-2 text-xs">
            <h4 className="font-bold uppercase tracking-wider text-clinical-secondary text-[11px] border-b border-slate-200 pb-1">
              1. Primary Consultation & Diagnosis
            </h4>
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 space-y-1">
              <div className="flex justify-between">
                <span className="font-semibold text-clinical-navy">Attending Physician:</span>
                <span>{doctorName} (General Medicine)</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-clinical-navy">Presenting Complaints:</span>
                <span>High-grade fever with chills, fatigue, persistent cephalalgia</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-clinical-navy">Provisional Diagnosis:</span>
                <span className="font-bold text-clinical-blue">Acute Febrile Illness / Viral Pyrexia (Dengue Excluded)</span>
              </div>
            </div>
          </div>

          {/* Diagnostic Lab Tests */}
          <div className="space-y-2 text-xs">
            <h4 className="font-bold uppercase tracking-wider text-clinical-secondary text-[11px] border-b border-slate-200 pb-1">
              2. Diagnostic Laboratory Clearance
            </h4>
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/40 text-emerald-950 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Complete Blood Count (CBC) & Hematology:</span>
                <span className="font-bold flex items-center gap-1 text-clinical-normal">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Normal Platelet Count (240,000 / μL)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold">Dengue NS1 Antigen & Rapid Serology:</span>
                <span className="font-bold text-clinical-normal">Non-Reactive (Negative)</span>
              </div>
            </div>
          </div>

          {/* Prescribed Medications */}
          <div className="space-y-2 text-xs">
            <h4 className="font-bold uppercase tracking-wider text-clinical-secondary text-[11px] border-b border-slate-200 pb-1">
              3. Pharmacy Dispensed Medications
            </h4>
            <table className="w-full text-left border border-slate-200 rounded-lg overflow-hidden">
              <thead className="bg-slate-100 text-[10px] text-clinical-secondary uppercase">
                <tr>
                  <th className="p-2">Medication</th>
                  <th className="p-2">Dosage</th>
                  <th className="p-2">Instructions</th>
                  <th className="p-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[11px]">
                <tr>
                  <td className="p-2 font-bold text-clinical-navy">Tab. Paracetamol 650mg</td>
                  <td className="p-2">1 Tablet TID</td>
                  <td className="p-2">Take after meals for 3 days as needed</td>
                  <td className="p-2 text-right text-clinical-normal font-semibold">Dispensed</td>
                </tr>
                <tr>
                  <td className="p-2 font-bold text-clinical-navy">Cap. Vitamin C + Zinc</td>
                  <td className="p-2">1 Capsule OD</td>
                  <td className="p-2">Take once daily in the morning for 7 days</td>
                  <td className="p-2 text-right text-clinical-normal font-semibold">Dispensed</td>
                </tr>
                <tr>
                  <td className="p-2 font-bold text-clinical-navy">ORS Electrolyte Powder</td>
                  <td className="p-2">2 Sachets</td>
                  <td className="p-2">Dissolve 1 sachet in 1 liter clean drinking water</td>
                  <td className="p-2 text-right text-clinical-normal font-semibold">Dispensed</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Discharge Instructions & Signature */}
          <div className="pt-4 border-t border-slate-200 grid grid-cols-2 gap-6 text-xs">
            <div className="space-y-1">
              <span className="font-bold text-clinical-navy block">Patient Advice:</span>
              <ul className="list-disc list-inside text-clinical-secondary space-y-0.5 text-[11px]">
                <li>Maintain adequate oral hydration (minimum 2.5L fluids daily).</li>
                <li>Rest for 48 hours; avoid strenuous exertion.</li>
                <li>Report immediately to Emergency if fever exceeds 103°F or abdominal pain develops.</li>
              </ul>
            </div>

            <div className="text-right flex flex-col justify-end">
              <div className="border-b border-slate-400 w-48 ml-auto mb-1" />
              <span className="font-bold text-clinical-navy block">{doctorName}</span>
              <span className="text-[10px] text-clinical-secondary">Reg. No: MED-IN-49210 • FlowCare OPD</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
