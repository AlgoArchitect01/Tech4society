import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/common/ProtectedRoute';

import { StaffLayout } from './layouts/StaffLayout';
import { PatientLayout } from './layouts/PatientLayout';

import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ReceptionPage } from './pages/ReceptionPage';
import { PatientPortalPage } from './pages/PatientPortalPage';
import { DoctorPage } from './pages/DoctorPage';
import { LaboratoryPage } from './pages/LaboratoryPage';
import { PharmacyPage } from './pages/PharmacyPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { DigitalTwinPage } from './pages/DigitalTwinPage';
import { SimulationPage } from './pages/SimulationPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { RecommendationsPage } from './pages/RecommendationsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { PublicQueueDisplayPage } from './pages/PublicQueueDisplayPage';
import { AppointmentBookingPage } from './pages/AppointmentBookingPage';
import { CaregiverPortalPage } from './pages/CaregiverPortalPage';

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
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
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
      </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
