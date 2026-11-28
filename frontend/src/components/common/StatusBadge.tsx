import React from 'react';
import { 
  CheckCircle2, 
  AlertTriangle, 
  AlertCircle, 
  Clock, 
  UserCheck, 
  ArrowRightCircle, 
  HelpCircle,
  Activity
} from 'lucide-react';

export type BadgeVariant = 
  | 'NORMAL' 
  | 'BUSY' 
  | 'CRITICAL' 
  | 'WAITING' 
  | 'IN_SERVICE' 
  | 'COMPLETED' 
  | 'REFERRED' 
  | 'CANCELLED' 
  | 'APPROVED' 
  | 'REJECTED' 
  | 'PENDING'
  | 'UNAVAILABLE';

interface StatusBadgeProps {
  status: BadgeVariant | string;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ 
  status, 
  label, 
  size = 'md',
  className = '' 
}) => {
  const normStatus = status.toUpperCase();

  const getStyle = () => {
    switch (normStatus) {
      case 'NORMAL':
      case 'COMPLETED':
      case 'APPROVED':
        return {
          bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          icon: <CheckCircle2 className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />,
          defaultLabel: normStatus === 'NORMAL' ? 'Normal' : normStatus === 'COMPLETED' ? 'Completed' : 'Approved',
        };
      case 'BUSY':
      case 'WAITING':
      case 'PENDING':
        return {
          bg: 'bg-amber-50 text-amber-800 border-amber-200',
          icon: <Clock className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />,
          defaultLabel: normStatus === 'BUSY' ? 'Busy' : normStatus === 'WAITING' ? 'Waiting' : 'Pending',
        };
      case 'CRITICAL':
      case 'CANCELLED':
      case 'REJECTED':
        return {
          bg: 'bg-red-50 text-red-800 border-red-200',
          icon: <AlertCircle className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />,
          defaultLabel: normStatus === 'CRITICAL' ? 'Critical' : normStatus === 'CANCELLED' ? 'Cancelled' : 'Rejected',
        };
      case 'IN_SERVICE':
        return {
          bg: 'bg-blue-50 text-blue-800 border-blue-200',
          icon: <Activity className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />,
          defaultLabel: 'In Service',
        };
      case 'REFERRED':
        return {
          bg: 'bg-teal-50 text-teal-800 border-teal-200',
          icon: <ArrowRightCircle className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />,
          defaultLabel: 'Referred',
        };
      case 'CALLED':
        return {
          bg: 'bg-indigo-50 text-indigo-800 border-indigo-200',
          icon: <UserCheck className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />,
          defaultLabel: 'Called',
        };
      default:
        return {
          bg: 'bg-slate-50 text-slate-700 border-slate-200',
          icon: <HelpCircle className={size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />,
          defaultLabel: status,
        };
    }
  };

  const style = getStyle();
  const padding = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs';

  return (
    <span 
      className={`inline-flex items-center gap-1.5 font-medium rounded-full border ${style.bg} ${padding} ${className}`}
    >
      {style.icon}
      <span>{label || style.defaultLabel}</span>
    </span>
  );
};
