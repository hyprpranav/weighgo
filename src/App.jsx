import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SerialProvider } from './context/SerialContext';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import SerialDeviceManagerPage from './pages/SerialDeviceManagerPage';
import LiveWeightMonitorPage from './pages/LiveWeightMonitorPage';
import TicketManagementPage from './pages/TicketManagementPage';
import WeightHistoryPage from './pages/WeightHistoryPage';
import ReportsPage from './pages/ReportsPage';
import DeviceDiagnosticsPage from './pages/DeviceDiagnosticsPage';
import HardwareGuidePage from './pages/HardwareGuidePage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SerialProvider>
          <Layout>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/serial-manager" element={<SerialDeviceManagerPage />} />
              <Route path="/live-monitor" element={<LiveWeightMonitorPage />} />
              <Route path="/tickets" element={<TicketManagementPage />} />
              <Route path="/history" element={<WeightHistoryPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/diagnostics" element={<DeviceDiagnosticsPage />} />
              <Route path="/hardware-guide" element={<HardwareGuidePage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </SerialProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
