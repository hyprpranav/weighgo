import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SerialProvider } from './context/SerialContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import SerialDeviceManagerPage from './pages/SerialDeviceManagerPage';
import LiveWeightMonitorPage from './pages/LiveWeightMonitorPage';
import TicketManagementPage from './pages/TicketManagementPage';
import WeightHistoryPage from './pages/WeightHistoryPage';
import ReportsPage from './pages/ReportsPage';
import DeviceDiagnosticsPage from './pages/DeviceDiagnosticsPage';
import SettingsPage from './pages/SettingsPage';

function ProtectedShell({ children }) {
  const { authLoading, isAuthenticatedOrLocal } = useAuth();

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3F5F4] text-sm font-semibold text-[#0F3D2E]">
        Initializing WEIGHGO Smart Weighbridge System...
      </div>
    );
  }

  if (!isAuthenticatedOrLocal) {
    return <Navigate to="/login" replace />;
  }

  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SerialProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedShell>
                  <DashboardPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/serial-manager"
              element={
                <ProtectedShell>
                  <SerialDeviceManagerPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/live-monitor"
              element={
                <ProtectedShell>
                  <LiveWeightMonitorPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/tickets"
              element={
                <ProtectedShell>
                  <TicketManagementPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/history"
              element={
                <ProtectedShell>
                  <WeightHistoryPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedShell>
                  <ReportsPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/diagnostics"
              element={
                <ProtectedShell>
                  <DeviceDiagnosticsPage />
                </ProtectedShell>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedShell>
                  <SettingsPage />
                </ProtectedShell>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </SerialProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
