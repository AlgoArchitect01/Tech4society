import React from 'react';
import { FlowCareLogo } from '../common/FlowCareLogo';
import { DepartmentSymbol } from '../common/DepartmentSymbol';
import { Printer, X, ShieldCheck, Clock, MapPin, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

interface PhysicalQueueTicketProps {
  isOpen: boolean;
  onClose: () => void;
  tokenData: {
    hospitalName?: string;
    token: string;
    patientName?: string;
    departmentName: string;
    departmentCode?: string;
    floor: string;
    roomOrCounter: string;
    doctorName?: string;
    registeredAt?: string;
    estimatedWaitMinutes?: number;
    preferredLanguage?: string;
    portalUrl?: string;
  } | null;
}

export const PhysicalQueueTicketModal: React.FC<PhysicalQueueTicketProps> = ({
  isOpen,
  onClose,
  tokenData,
}) => {
  if (!isOpen || !tokenData) return null;

  const handlePrint = () => {
    window.print();
  };

  const getInstructions = (lang?: string) => {
    switch (lang) {
      case 'hi':
        return 'कृपया प्रतीक्षालय में बैठें। आपका टोकन स्क्रीन पर दिखेगा और आवाज में बुलाया जाएगा।';
      case 'pa':
        return 'ਕਿਰਪਾ ਕਰਕੇ ਉਡੀਕ ਕਮਰੇ ਵਿੱਚ ਬੈਠੋ। ਤੁਹਾਡਾ ਟੋਕਨ ਸਕ੍ਰੀਨ ਤੇ ਆਵੇਗਾ ਅਤੇ ਆਵਾਜ਼ ਵਿੱਚ ਬੋਲਿਆ ਜਾਵੇਗਾ।';
      case 'mr':
        return 'कृपया प्रतीक्षा कक्षात बसा. आपला टोकन स्क्रीनवर दिसेल आणि ध्वनिक्षेपकावर पुकारला जाईल.';
      case 'or':
        return 'ଦୟାକରି ପ୍ରତୀକ୍ଷାଳୟରେ ବସନ୍ତୁ। ଆପଣଙ୍କ ଟୋକନ୍ ସ୍କ୍ରିନରେ ଦେଖାଯିବ ଏବଂ ଡାକବାଜି ଯନ୍ତ୍ରରେ ଡକାଯିବ।';
      case 'te':
        return 'దయచేసి వేచి ఉండే గదిలో కూర్చోండి. మీ టోకెన్ స్క్రీన్‌పై కనిపిస్తుంది మరియు స్పీకర్‌లో పిలవబడుతుంది.';
      case 'bn':
        return 'অনুগ্রহ করে প্রতীক্ষালয়ে বসুন। আপনার টোকেন পর্দায় প্রদর্শিত হবে এবং স্পিকারে ঘোষণা করা হবে।';
      case 'en':
      default:
        return 'Please wait in the designated lobby. Your token will be displayed on the screen and announced over the public speaker.';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-clinical-navy/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-clinical-white w-full max-w-sm rounded-2xl shadow-modal border border-clinical-border overflow-hidden my-8">
        {/* Header Controls (Hidden on Print) */}
        <div className="bg-slate-50 border-b border-clinical-border px-4 py-3 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-1.5 text-xs font-bold text-clinical-navy uppercase">
            <ShieldCheck className="w-4 h-4 text-clinical-blue" />
            <span>Physical Queue Ticket</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 bg-clinical-blue text-clinical-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1 shadow-subtle"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Slip</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-clinical-secondary hover:text-clinical-navy hover:bg-slate-200 rounded-md transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Thermal Paper Slip Layout */}
        <div className="p-6 font-mono text-center text-clinical-navy space-y-4 print:p-2 print:border-none">
          {/* Hospital Header */}
          <div className="border-b-2 border-dashed border-slate-300 pb-3">
            <FlowCareLogo size="md" className="justify-center" />
            <h2 className="text-xs font-extrabold uppercase mt-1">
              {tokenData.hospitalName || 'FlowCare Central Hospital'}
            </h2>
            <p className="text-[10px] text-slate-500 font-sans">
              Outpatient & Diagnostic Service Queue Slip
            </p>
            <p className="text-[10px] text-slate-500 font-mono mt-0.5">
              {tokenData.registeredAt || new Date().toLocaleString()}
            </p>
          </div>

          {/* Large Queue Token */}
          <div className="py-2">
            <span className="text-[11px] uppercase tracking-wider font-sans font-bold text-slate-500 block">
              YOUR QUEUE TOKEN / टोकन क्रमांक
            </span>
            <span className="text-5xl font-black font-mono tracking-tight text-clinical-navy block my-1">
              {tokenData.token}
            </span>
            <span className="text-xs font-bold text-clinical-teal font-sans">
              Est. Wait: ~{tokenData.estimatedWaitMinutes || 15} mins*
            </span>
          </div>

          {/* Destination & Department Symbol */}
          <div className="border-y-2 border-dashed border-slate-300 py-3 space-y-2 text-left font-sans text-xs">
            <div className="flex items-center gap-3">
              <DepartmentSymbol code={tokenData.departmentCode || 'GM'} size="lg" />
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  Department / विभाग:
                </span>
                <span className="font-extrabold text-clinical-navy text-sm block">
                  {tokenData.departmentName}
                </span>
                <span className="font-bold text-clinical-blue block">
                  {tokenData.roomOrCounter} • {tokenData.floor}
                </span>
              </div>
            </div>

            {tokenData.doctorName && (
              <div className="text-[11px] text-slate-600 pt-1 border-t border-slate-100">
                Doctor: <strong>{tokenData.doctorName}</strong>
              </div>
            )}
          </div>

          {/* Multi-language Patient Instructions */}
          <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-left font-sans text-[11px] space-y-1">
            <p className="font-semibold text-slate-800">
              {getInstructions(tokenData.preferredLanguage)}
            </p>
            <p className="text-[10px] text-slate-500">
              *Estimated waiting times are dynamic based on patient triage urgency.
            </p>
          </div>

          {/* Optional Patient Companion QR */}
          {tokenData.portalUrl && (
            <div className="pt-2 flex flex-col items-center justify-center border-t border-slate-100">
              <div className="p-1.5 bg-white border border-slate-200 rounded-md shadow-sm">
                <QRCodeSVG value={`${window.location.origin}${tokenData.portalUrl}`} size={72} level="M" />
              </div>
              <span className="text-[9px] text-slate-400 font-sans mt-1">
                Optional: Scan for live smartphone updates
              </span>
            </div>
          )}

          <div className="text-[9px] text-slate-400 border-t border-slate-200 pt-2 font-sans">
            FlowCare Inclusive Accessibility System • No Smartphone Needed
          </div>
        </div>
      </div>
    </div>
  );
};
