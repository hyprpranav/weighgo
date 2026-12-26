import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SerialProvider } from './context/SerialContext';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import SerialWorkspacePage from './pages/SerialWorkspacePage';
import SerialDeviceManagerPage from './pages/SerialDeviceManagerPage';
import LiveWeightMonitorPage from './pages/LiveWeightMonitorPage';
import DeviceDiagnosticsPage from './pages/DeviceDiagnosticsPage';
import TicketManagementPage from './pages/TicketManagementPage';
import HistoryWorkspacePage from './pages/HistoryWorkspacePage';
import WeightHistoryPage from './pages/WeightHistoryPage';
import ReportsPage from './pages/ReportsPage';
import SettingsWorkspacePage from './pages/SettingsWorkspacePage';
import SettingsPage from './pages/SettingsPage';
import HardwareGuidePage from './pages/HardwareGuidePage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SerialProvider>
          <Layout>
            <Routes>
              <Route path="/" element={<DashboardPage />} />

              <Route element={<SerialWorkspacePage />}>
                <Route path="/serial-manager" element={<SerialDeviceManagerPage />} />
                <Route path="/live-monitor" element={<LiveWeightMonitorPage />} />
                <Route path="/diagnostics" element={<DeviceDiagnosticsPage />} />
              </Route>

              <Route path="/tickets" element={<TicketManagementPage />} />

              <Route element={<HistoryWorkspacePage />}>
                <Route path="/history" element={<WeightHistoryPage />} />
                <Route path="/reports" element={<ReportsPage />} />
              </Route>

              <Route element={<SettingsWorkspacePage />}>
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/hardware-guide" element={<HardwareGuidePage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </SerialProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
