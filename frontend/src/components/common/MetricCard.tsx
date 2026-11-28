import React from 'react';
import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  title: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  badge?: React.ReactNode;
  trend?: {
    value: string;
    isPositive?: boolean;
  };
  onClick?: () => void;
  className?: string;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  subtext,
  icon: Icon,
  badge,
  trend,
  onClick,
  className = '',
}) => {
  return (
    <div 
      onClick={onClick}
      className={`bg-clinical-white border border-clinical-border rounded-lg p-5 shadow-subtle hover:border-slate-300 transition-colors ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-clinical-secondary">
          {title}
        </span>
        <div className="w-8 h-8 rounded-md bg-clinical-ice flex items-center justify-center text-clinical-blue shrink-0">
          <Icon className="w-4 h-4" />
        </div>
      </div>

      <div className="mt-3 flex items-baseline gap-2">
        <span className="text-3xl font-bold tracking-tight text-clinical-navy">
          {value}
        </span>
        {badge}
      </div>

      {(subtext || trend) && (
        <div className="mt-2 flex items-center gap-1.5 text-xs text-clinical-secondary">
          {trend && (
            <span className={`font-semibold ${trend.isPositive ? 'text-clinical-normal' : 'text-clinical-warning'}`}>
              {trend.value}
            </span>
          )}
          {subtext && <span>{subtext}</span>}
        </div>
      )}
    </div>
  );
};
