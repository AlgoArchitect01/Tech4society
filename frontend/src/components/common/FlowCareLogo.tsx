import React from 'react';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export const FlowCareLogo: React.FC<LogoProps> = ({ className = '', size = 'md', showTagline = false }) => {
  const iconSizes = {
    sm: 'w-6 h-6',
    md: 'w-8 h-8',
    lg: 'w-10 h-10',
  };

  const textSizes = {
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-2xl',
  };

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      {/* Medical Cross + Flow Nodes Icon */}
      <div className={`relative ${iconSizes[size]} bg-clinical-blue text-clinical-white rounded-md flex items-center justify-center shadow-subtle shrink-0`}>
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          {/* Medical Cross Stem */}
          <path d="M12 5v14" />
          <path d="M5 12h14" />
          {/* Subtle connected patient flow dots */}
          <circle cx="12" cy="5" r="1.5" fill="#0D9488" stroke="#FFFFFF" strokeWidth="1" />
          <circle cx="19" cy="12" r="1.5" fill="#0D9488" stroke="#FFFFFF" strokeWidth="1" />
          <circle cx="12" cy="19" r="1.5" fill="#0D9488" stroke="#FFFFFF" strokeWidth="1" />
        </svg>
      </div>

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5 leading-none">
          <span className={`font-bold tracking-tight text-clinical-navy ${textSizes[size]}`}>
            Flow<span className="text-clinical-teal">Care</span>
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 bg-clinical-highlight text-clinical-blue rounded">
            OPS
          </span>
        </div>
        {showTagline && (
          <span className="text-xs text-clinical-secondary mt-0.5">
            Hospital Operations Platform
          </span>
        )}
      </div>
    </div>
  );
};
