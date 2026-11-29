import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { ErrorBoundary } from './components/common/ErrorBoundary';

import { StaffLayout } from './layouts/StaffLayout';
import { PatientLayout } from './layouts/PatientLayout';

// Core direct-entry routes loaded eagerly for instant interactive response
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ReceptionPage } from './pages/ReceptionPage';
import { PatientPortalPage } from './pages/PatientPortalPage';
import { DoctorPage } from './pages/DoctorPage';
import { LaboratoryPage } from './pages/LaboratoryPage';
import { PharmacyPage } from './pages/PharmacyPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

// Resilient chunk loader that transparently recovers from stale deployment chunk hashes on refresh
function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      const mod = await factory();
      try { sessionStorage.removeItem('flowcare_chunk_retry_' + window.location.pathname); } catch {}
      return mod;
    } catch (error) {
      console.warn('Chunk dynamic import failed, attempting single asset reload:', error);
      const retryKey = 'flowcare_chunk_retry_' + window.location.pathname;
      const retried = sessionStorage.getItem(retryKey);
      if (!retried) {
        sessionStorage.setItem(retryKey, 'true');
        window.location.reload();
      }
      throw error;
    }
  });
}

// Route-level code splitting: heavy visualization, simulation and auxiliary views loaded on demand
const DigitalTwinPage = lazyWithRetry(() => import('./pages/DigitalTwinPage').then(m => ({ default: m.DigitalTwinPage })));
const SimulationPage = lazyWithRetry(() => import('./pages/SimulationPage').then(m => ({ default: m.SimulationPage })));
const ResourcesPage = lazyWithRetry(() => import('./pages/ResourcesPage').then(m => ({ default: m.ResourcesPage })));
const RecommendationsPage = lazyWithRetry(() => import('./pages/RecommendationsPage').then(m => ({ default: m.RecommendationsPage })));
const AnalyticsPage = lazyWithRetry(() => import('./pages/AnalyticsPage').then(m => ({ default: m.AnalyticsPage })));
const PublicQueueDisplayPage = lazyWithRetry(() => import('./pages/PublicQueueDisplayPage').then(m => ({ default: m.PublicQueueDisplayPage })));
const AppointmentBookingPage = lazyWithRetry(() => import('./pages/AppointmentBookingPage').then(m => ({ default: m.AppointmentBookingPage })));
const CaregiverPortalPage = lazyWithRetry(() => import('./pages/CaregiverPortalPage').then(m => ({ default: m.CaregiverPortalPage })));

const RouteLoadingFallback: React.FC = () => (
  <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
    <div className="w-12 h-12 border-4 border-clinical-teal/20 border-t-clinical-teal rounded-full animate-spin mb-4" />
    <p className="text-sm font-semibold text-slate-700">Loading FlowCare...</p>
    <p className="text-xs text-slate-400 mt-1">Initializing clinical interface</p>
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
              {/* Public & Landing */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/display/queue" element={<PublicQueueDisplayPage />} />
              <Route path="/book-appointment" element={<AppointmentBookingPage />} />
              <Route path="/caregiver/portal/:token" element={<CaregiverPortalPage />} />

              {/* Mobile Patient Portal */}
              <Route path="/patient" element={<PatientLayout />}>
                <Route index element={<Navigate to="/patient/visit/demo-access-token" replace />} />
                <Route path="access" element={<PatientPortalPage />} />
                <Route path="visit/:accessToken" element={<PatientPortalPage />} />
              </Route>

              {/* Clinical Staff Workstations & Executive Control */}
              <Route element={<StaffLayout />}>
                <Route path="/reception" element={
                  <ProtectedRoute allowedRoles={['RECEPTIONIST', 'ADMINISTRATOR']}>
                    <ReceptionPage />
                  </ProtectedRoute>
                } />
                <Route path="/doctor" element={
                  <ProtectedRoute allowedRoles={['DOCTOR', 'ADMINISTRATOR']}>
                    <DoctorPage />
                  </ProtectedRoute>
                } />
                <Route path="/laboratory" element={
                  <ProtectedRoute allowedRoles={['LAB_STAFF', 'ADMINISTRATOR']}>
                    <LaboratoryPage />
                  </ProtectedRoute>
                } />
                <Route path="/pharmacy" element={
                  <ProtectedRoute allowedRoles={['PHARMACY_STAFF', 'ADMINISTRATOR']}>
                    <PharmacyPage />
                  </ProtectedRoute>
                } />
                <Route path="/admin" element={
                  <ProtectedRoute allowedRoles={['ADMINISTRATOR']}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                } />
                <Route path="/admin/digital-twin" element={
                  <ProtectedRoute allowedRoles={['ADMINISTRATOR']}>
                    <DigitalTwinPage />
                  </ProtectedRoute>
                } />
                <Route path="/admin/simulation" element={
                  <ProtectedRoute allowedRoles={['ADMINISTRATOR']}>
                    <SimulationPage />
                  </ProtectedRoute>
                } />
                <Route path="/admin/resources" element={
                  <ProtectedRoute allowedRoles={['ADMINISTRATOR']}>
                    <ResourcesPage />
                  </ProtectedRoute>
                } />
                <Route path="/admin/recommendations" element={
                  <ProtectedRoute allowedRoles={['ADMINISTRATOR']}>
                    <RecommendationsPage />
                  </ProtectedRoute>
                } />
                <Route path="/admin/analytics" element={
                  <ProtectedRoute allowedRoles={['ADMINISTRATOR']}>
                    <AnalyticsPage />
                  </ProtectedRoute>
                } />
              </Route>

              {/* Catch-all redirect */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  </ErrorBoundary>
  );
};

export default App;
