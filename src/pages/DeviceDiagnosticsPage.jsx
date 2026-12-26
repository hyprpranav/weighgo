import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  PlugZap,
  RefreshCw,
  Search,
  Unplug,
} from 'lucide-react';
import { useSerial } from '../context/SerialContext';
import { useAuth } from '../context/AuthContext';
import ErrorBanner from '../components/ErrorBanner';
import { fetchDeviceLogs } from '../services/firestoreService';
import { formatTimestamp } from '../utils/weightUtils';

export default function DeviceDiagnosticsPage() {
  const { user, isFirebaseConfigured } = useAuth();
  const {
    bridgeHttpUrl,
    bridgeHealth,
    detectedComPorts,
    comScanStatus,
    scanComPorts,
    connectPythonBridge,
    disconnectDevice,
    activeConnection,
    errorState,
    setErrorState,
    deviceLogs,
    setTransportMode,
  } = useSerial();

  const [probeBusyState, setProbeBusyState] = useState(false);
  const [probedPorts, setProbedPorts] = useState(null);
  const [cloudLogs, setCloudLogs] = useState(null);

  const handleScan = async () => {
    setTransportMode('PYTHON_BRIDGE');
    setProbedPorts(null);
    await scanComPorts();
  };

  const handleProbeAvailability = async () => {
    setProbeBusyState(true);
    try {
      const res = await fetch(`${bridgeHttpUrl.replace(/\/$/, '')}/api/ports/probe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const data = await res.json();
        setProbedPorts(data.ports || []);
      }
    } catch {
      await scanComPorts();
    } finally {
      setProbeBusyState(false);
    }
  };

  const handleLoadCloudLogs = async () => {
    if (!user || !isFirebaseConfigured) return;
    try {
      const rows = await fetchDeviceLogs(user, 150);
      setCloudLogs(rows);
    } catch {
      // Ignore
    }
  };

  const displayedPorts = probedPorts || detectedComPorts;
  const displayedLogs = cloudLogs || deviceLogs;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="wg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#0F3D2E]">DEVICE DIAGNOSTICS</h1>
            <p className="mt-0.5 text-xs text-[#4B5563]">
              Windows COM port enumeration, port-busy checks, and live connection/activity logs.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleScan}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#0F3D2E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#14532D]"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Scan Ports
            </button>
            <button
              type="button"
              onClick={handleProbeAvailability}
              disabled={!bridgeHealth.reachable || probeBusyState}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#0F3D2E] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F3D2E] hover:bg-[#F2F8F5] disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {probeBusyState ? 'Probing...' : 'Probe Port Busy'}
            </button>
            {activeConnection && (
              <button
                type="button"
                onClick={() => disconnectDevice()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-red-700 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                <Unplug className="h-4 w-4" aria-hidden="true" />
                Disconnect
              </button>
            )}
            <Link
              to="/hardware-guide"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#D7DEDA] bg-[#F3F5F4] px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-[#E5E7EB]"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Hardware Guide
            </Link>
          </div>
        </div>
      </div>

      <ErrorBanner error={errorState} onDismiss={() => setErrorState(null)} />

      {/* Windows COM Port Diagnostics Table */}
      <section className="wg-card p-5" aria-labelledby="com-diag-table-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="com-diag-table-heading" className="text-base font-bold text-[#111827]">
            Windows COM Ports
          </h2>
          <span className="text-xs text-[#4B5563]">
            Bridge:{' '}
            <strong className={bridgeHealth.reachable ? 'text-emerald-800' : 'text-red-700'}>
              {bridgeHealth.reachable ? 'Online' : 'Offline'}
            </strong>
          </span>
        </div>

        {comScanStatus === 'EMPTY' ? (
          <div className="rounded-md border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-950">
            No serial communication ports detected. Check the cable, USB adapter and Windows Device Manager.
          </div>
        ) : (
          <div className="wg-table-wrapper" tabIndex={0} role="region" aria-label="Windows COM Diagnostics Table">
            <table className="wg-table wg-responsive">
              <thead>
                <tr>
                  <th scope="col">Port</th>
                  <th scope="col">Device</th>
                  <th scope="col">VID / PID</th>
                  <th scope="col">Status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {displayedPorts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-5 text-center text-xs text-[#4B5563]">
                      Click <strong>Scan Ports</strong> with the Python Local Bridge running on the Windows PC to enumerate COM ports.
                    </td>
                  </tr>
                ) : (
                  displayedPorts.map((p) => (
                    <tr key={p.port}>
                      <th scope="row" className="font-mono text-[#0F3D2E]">
                        {p.port}
                      </th>
                      <td data-label="Device">
                        <div className="font-medium text-[#111827]">{p.description}</div>
                        {p.manufacturer && <div className="text-xs text-[#4B5563]">{p.manufacturer}</div>}
                      </td>
                      <td data-label="VID / PID" className="font-mono text-xs text-[#374151]">
                        {p.vid ? `${p.vid} / ${p.pid || '----'}` : 'Built-in'}
                      </td>
                      <td data-label="Status">
                        <span
                          className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ${
                            p.status.includes('Busy') || p.status.includes('Error')
                              ? 'bg-red-100 text-red-900'
                              : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td data-label="Action">
                        <button
                          type="button"
                          onClick={() => connectPythonBridge(p.port)}
                          className="inline-flex items-center gap-1 rounded border border-[#0F3D2E] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F3D2E] hover:bg-[#0F3D2E] hover:text-white"
                        >
                          <PlugZap className="h-3.5 w-3.5" aria-hidden="true" />
                          Connect
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Activity & Diagnostic Logs */}
      <section className="wg-card p-5" aria-labelledby="device-logs-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="device-logs-heading" className="text-base font-bold text-[#111827]">
            Recorded Activity &amp; Port Behaviour Logs
          </h2>
          <div className="flex gap-2">
            {user && (
              <button
                type="button"
                onClick={handleLoadCloudLogs}
                className="rounded border border-[#D7DEDA] bg-white px-3 py-1.5 text-xs font-semibold hover:bg-[#F3F5F4]"
              >
                Load Cloud Logs
              </button>
            )}
            <Link
              to="/reports"
              className="rounded border border-[#0F3D2E] bg-[#F2F8F5] px-3 py-1.5 text-xs font-semibold text-[#0F3D2E] hover:bg-[#E6F2EC]"
            >
              Export All Logs
            </Link>
          </div>
        </div>

        <div className="wg-table-wrapper" tabIndex={0} role="region" aria-label="Device Event Logs">
          <table className="wg-table wg-responsive">
            <thead>
              <tr>
                <th scope="col">Date &amp; Time</th>
                <th scope="col">Event</th>
                <th scope="col">Port / Transport</th>
                <th scope="col">Activity Details</th>
              </tr>
            </thead>
            <tbody>
              {displayedLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-5 text-center text-xs text-[#4B5563]">
                    No activity logs yet.
                  </td>
                </tr>
              ) : (
                displayedLogs.slice(0, 80).map((log) => (
                  <tr key={log.id}>
                    <th scope="row" className="font-mono text-xs">
                      {formatTimestamp(log.createdAt)}
                    </th>
                    <td data-label="Event">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold ${
                          log.level === 'ERROR'
                            ? 'bg-red-100 text-red-900'
                            : log.level === 'WARN'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {log.level === 'ERROR' && <AlertTriangle className="h-3 w-3" aria-hidden="true" />}
                        {log.eventType}
                      </span>
                    </td>
                    <td data-label="Port / Transport" className="font-mono text-xs">
                      {log.portName || log.transport}
                    </td>
                    <td data-label="Activity Details" className="text-xs text-[#374151]">
                      {log.message}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
