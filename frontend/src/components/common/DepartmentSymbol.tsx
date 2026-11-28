import React from 'react';
import { 
  ClipboardList, 
  Stethoscope, 
  FlaskConical, 
  Pill, 
  CheckCircle2, 
  HandHelping,
  Building2,
  Clock,
  Bell
} from 'lucide-react';

export type DepartmentCode = 'REG' | 'GM' | 'LAB' | 'PHARM' | 'COMPLETED' | 'ASSISTANCE' | 'WAITING' | 'CALLED';

interface DepartmentSymbolProps {
  code?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  showLabel?: boolean;
  customLabel?: string;
  className?: string;
}

export const DepartmentSymbol: React.FC<DepartmentSymbolProps> = ({
  code = 'GM',
  size = 'md',
  showLabel = false,
  customLabel,
  className = '',
}) => {
  const normalized = (code || '').toUpperCase();

  let Icon = Building2;
  let bgClass = 'bg-blue-50 text-clinical-blue border-blue-200';
  let defaultLabel = 'Department';

  if (normalized.includes('REG') || normalized.includes('RECEPTION') || normalized.includes('TRIAGE')) {
    Icon = ClipboardList;
    bgClass = 'bg-slate-100 text-slate-700 border-slate-300';
    defaultLabel = 'Reception';
  } else if (normalized.includes('GM') || normalized.includes('MEDICINE') || normalized.includes('DOCTOR') || normalized.includes('CONSULTATION')) {
    Icon = Stethoscope;
    bgClass = 'bg-blue-50 text-clinical-blue border-blue-200';
    defaultLabel = 'Doctor Consultation';
  } else if (normalized.includes('LAB') || normalized.includes('BLOOD') || normalized.includes('SAMPLE') || normalized.includes('DIAGNOSTIC')) {
    Icon = FlaskConical;
    bgClass = 'bg-amber-50 text-amber-700 border-amber-200';
    defaultLabel = 'Diagnostic Lab';
  } else if (normalized.includes('PHARM') || normalized.includes('MEDICINE') || normalized.includes('DISPENSE')) {
    Icon = Pill;
    bgClass = 'bg-teal-50 text-teal-700 border-teal-200';
    defaultLabel = 'Pharmacy';
  } else if (normalized.includes('COMPLETE') || normalized.includes('DISCHARGE')) {
    Icon = CheckCircle2;
    bgClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    defaultLabel = 'Completed';
  } else if (normalized.includes('ASSIST') || normalized.includes('HELP')) {
    Icon = HandHelping;
    bgClass = 'bg-purple-50 text-purple-700 border-purple-200';
    defaultLabel = 'Navigation Guide';
  } else if (normalized.includes('CALL')) {
    Icon = Bell;
    bgClass = 'bg-amber-100 text-amber-800 border-amber-300 animate-pulse';
    defaultLabel = 'Turn Called';
  } else if (normalized.includes('WAIT')) {
    Icon = Clock;
    bgClass = 'bg-amber-50 text-amber-600 border-amber-200';
    defaultLabel = 'Waiting';
  }

  const sizeMap = {
    sm: { box: 'w-7 h-7 rounded-md border', icon: 'w-3.5 h-3.5', text: 'text-[11px]' },
    md: { box: 'w-10 h-10 rounded-lg border', icon: 'w-5 h-5', text: 'text-xs' },
    lg: { box: 'w-14 h-14 rounded-xl border-2', icon: 'w-7 h-7', text: 'text-sm font-semibold' },
    xl: { box: 'w-20 h-20 rounded-2xl border-2 shadow-sm', icon: 'w-10 h-10', text: 'text-base font-bold' },
    '2xl': { box: 'w-24 h-24 rounded-3xl border-2 shadow-md', icon: 'w-12 h-12', text: 'text-lg font-bold' },
  };

  const { box, icon, text } = sizeMap[size] || sizeMap.md;

  return (
    <div className={`inline-flex flex-col items-center justify-center gap-1 ${className}`}>
      <div className={`flex items-center justify-center shrink-0 ${box} ${bgClass}`} aria-hidden="true">
        <Icon className={icon} />
      </div>
      {showLabel && (
        <span className={`text-clinical-navy font-medium text-center ${text}`}>
          {customLabel || defaultLabel}
        </span>
      )}
    </div>
  );
};
