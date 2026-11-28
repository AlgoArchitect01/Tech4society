import React from 'react';
import { isMockMode } from '../../api';
import { Database, Wifi, ShieldAlert } from 'lucide-react';

export const ConnectionBanner: React.FC = () => {
  return (
    <div className="bg-clinical-white border-b border-clinical-border px-4 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2 shadow-subtle">
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
          <Wifi className="w-3 h-3" />
          <span>System Connected</span>
        </span>

        {isMockMode ? (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
            <Database className="w-3 h-3 text-amber-600" />
            <span>Development Mock Mode (VITE_USE_MOCK_API=true)</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
            <Database className="w-3 h-3 text-blue-600" />
            <span>Live Django REST Backend (VITE_API_BASE_URL)</span>
          </span>
        )}
      </div>

      <div className="text-clinical-secondary text-[11px] hidden sm:flex items-center gap-3">
        <span>FlowCare Hospital Operations Platform</span>
        <span>•</span>
        <span>Problem Statement HD-04</span>
      </div>
    </div>
  );
};
