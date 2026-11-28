import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { FlowCareLogo } from '../components/common/FlowCareLogo';
import { 
  Users, 
  Clock, 
  MapPin, 
  Activity, 
  ShieldCheck, 
  PhoneCall, 
  Sparkles, 
  CheckCircle2, 
  Heart,
  Share2,
  RefreshCw
} from 'lucide-react';

export const CaregiverPortalPage: React.FC = () => {
  const { token = 'demo-care-token' } = useParams<{ token: string }>();

  const { data: caregiverData, isLoading, refetch } = useQuery({
    queryKey: ['caregiverPortal', token],
    queryFn: () => api.getCaregiverPortalData(token),
    refetchInterval: 4000,
  });

  if (isLoading || !caregiverData) {
    return (
      <div className="min-h-screen bg-clinical-ice flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-subtle text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-clinical-teal animate-spin mx-auto" />
          <p className="text-xs text-slate-600 font-semibold">Connecting to live patient journey...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-clinical-ice flex flex-col font-sans">
      <header className="bg-clinical-white border-b border-clinical-border px-6 py-4 shadow-subtle">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <FlowCareLogo size="sm" showTagline />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-purple-50 text-purple-800 border border-purple-200 text-xs font-bold rounded-full">
            <Heart className="w-3.5 h-3.5 text-purple-600" />
            <span>Family & Caregiver View</span>
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-8 space-y-6">
        {/* Caregiver Welcome Banner */}
        <div className="bg-gradient-to-r from-purple-800 to-indigo-900 text-white p-6 rounded-3xl shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-200">
              <Users className="w-4 h-4" />
              <span>Caregiver Portal • {caregiverData.relationship} View</span>
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold mt-1">
              Tracking: {caregiverData.patientName}
            </h1>
            <p className="text-xs text-purple-200 mt-0.5">
              {caregiverData.patientName} ({caregiverData.age}y, {caregiverData.gender}) • Started at {caregiverData.startedAt}
            </p>
          </div>

          <div className="text-center sm:text-right bg-white/10 backdrop-blur-xs p-3 rounded-2xl border border-white/20">
            <span className="text-[10px] text-purple-200 uppercase tracking-wider font-semibold block">Queue Token</span>
            <span className="text-3xl font-mono font-black text-white">{caregiverData.token}</span>
          </div>
        </div>

        {/* Current Real-Time Status Card */}
        <div className="bg-clinical-white border border-clinical-border rounded-2xl p-6 shadow-subtle space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-clinical-navy flex items-center gap-2">
              <Activity className="w-4 h-4 text-clinical-teal" />
              <span>Live Hospital Location & Progress</span>
            </h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 animate-pulse">
              ● Live Synchronized
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-teal-50/60 border border-teal-200">
              <span className="text-xs font-semibold text-teal-800 block">Current Location</span>
              <span className="text-base font-bold text-clinical-navy mt-1 block">
                {caregiverData.currentDepartment}
              </span>
              <span className="text-xs text-slate-600">{caregiverData.currentFloor} • {caregiverData.currentRoom}</span>
            </div>

            <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200">
              <span className="text-xs font-semibold text-blue-800 block">Assigned Doctor</span>
              <span className="text-base font-bold text-clinical-navy mt-1 block">
                {caregiverData.assignedDoctor}
              </span>
              <span className="text-xs text-slate-600">{caregiverData.doctorSpecialization}</span>
            </div>

            <div className="p-4 rounded-xl bg-purple-50/60 border border-purple-200">
              <span className="text-xs font-semibold text-purple-800 block">Estimated Wait Time</span>
              <span className="text-base font-bold text-purple-900 mt-1 block">
                ~{caregiverData.estimatedWaitMinutes} minutes
              </span>
              <span className="text-xs text-slate-600">Position in queue: #{caregiverData.queuePosition}</span>
            </div>
          </div>

          {/* Privacy Note */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-clinical-blue shrink-0" />
            <span>
              This caregiver portal shows queue timing, current room location, and live token status. Confidential medical records and diagnoses remain private between the patient and physician.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
};
