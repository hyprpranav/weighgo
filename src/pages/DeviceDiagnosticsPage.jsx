import React, { useState } from 'react';
import {
  AlertTriangle,
  Cable,
  MonitorCog,
  PlugZap,
  RefreshCw,
  Search,
  ShieldAlert,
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
      const rows = await fetchDeviceLogs(user, 100);
      setCloudLogs(rows);
    } catch {
      // Ignore error
    }
  };

  const displayedPorts = probedPorts || detectedComPorts;
  const displayedLogs = cloudLogs || deviceLogs;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Diagnostics Header & Controls */}
      <div className="wg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#0F3D2E]">
              WINDOWS COM PORT DIAGNOSTICS &amp; HARDWARE IDENTIFICATION
            </h1>
            <p className="mt-1 text-sm text-[#4B5563]">
              Inspect Windows COM ports via PySerial, detect occupied-port conflicts with existing weighbridge software, and identify VGA-looking serial cables safely.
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
              {probeBusyState ? 'Probing Busy/Driver...' : 'Refresh & Probe Port Busy'}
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
          </div>
        </div>
      </div>

      <ErrorBanner error={errorState} onDismiss={() => setErrorState(null)} />

      {/* Windows COM Port Diagnostics Table */}
      <section className="wg-card p-5" aria-labelledby="com-diag-table-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="com-diag-table-heading" className="text-base font-bold text-[#111827]">
            Windows COM Port Diagnostics Table (PySerial <code>serial.tools.list_ports</code>)
          </h2>
          <span className="text-xs text-[#4B5563]">
            Bridge Status:{' '}
            <strong className={bridgeHealth.reachable ? 'text-emerald-800' : 'text-red-700'}>
              {bridgeHealth.reachable ? 'Connected to localhost Bridge' : 'Bridge Offline'}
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
                  <th scope="col">VID / PID &amp; HWID</th>
                  <th scope="col">Status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {displayedPorts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[#4B5563]">
                      Click <strong>Scan Ports</strong> with the Python Local Bridge running on the Windows PC to enumerate actual COM ports.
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
                        <div className="text-xs text-[#4B5563]">
                          {p.manufacturer || 'Unknown manufacturer'}
                        </div>
                      </td>
                      <td data-label="VID / PID & HWID" className="font-mono text-xs text-[#374151]">
                        <div>{p.vid ? `VID ${p.vid} / PID ${p.pid || '----'}` : 'Built-in / Native'}</div>
                        <div className="max-w-xs truncate text-[11px] text-[#4B5563]">{p.hwid}</div>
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

      {/* VGA-Looking Connector / RS-232 / RS-485 Hardware Identification Guide (Section 4) */}
      <section className="wg-card p-5" aria-labelledby="connector-guide-heading">
        <div className="flex items-start gap-3">
          <Cable className="mt-0.5 h-5 w-5 shrink-0 text-[#0F3D2E]" aria-hidden="true" />
          <div>
            <h2 id="connector-guide-heading" className="text-base font-bold text-[#111827]">
              Hardware Identification: VGA-Looking Connector, RS-232 &amp; RS-485
            </h2>
            <p className="mt-1 text-xs text-[#4B5563]">
              Industrial weighing indicators frequently use D-subminiature ports (15-pin DE-15 that visually resembles a monitor VGA plug, or 9-pin DB-9) to output serial telemetry. <strong>Never assume a VGA-looking cable is video VGA or standard RS-232 pinout</strong> — verify via Windows Device Manager and hardware documentation.
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-md border border-red-300 bg-red-50 p-3.5 text-xs text-red-950">
          <div className="flex items-center gap-2 font-bold">
            <ShieldAlert className="h-4 w-4 text-red-700" aria-hidden="true" />
            HARDWARE INTEGRITY SAFETY RULE
          </div>
          <p className="mt-1">
            Do NOT replace the weighing indicator, alter load cell or summing PCB wiring, or enter indicator calibration setup menus. WEIGHGO is read-only software receiving existing serial output.
          </p>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-md border border-[#D7DEDA] bg-[#F9FAFB] p-4 text-xs space-y-2">
            <h3 className="text-sm font-bold text-[#0F3D2E]">
              Possible Physical &amp; Electrical Interfaces
            </h3>
            <ul className="list-disc space-y-1.5 pl-4 text-[#374151]">
              <li>
                <strong>RS-232 DB9 Serial Interface:</strong> 9-pin D-sub connected to a motherboard COM header or PCIe serial card (typically ±3V to ±15V TX/RX/GND).
              </li>
              <li>
                <strong>RS-485 via Adapter:</strong> Differential 2-wire (A/B or D+/D−) long-distance industrial bus converted into Windows COM via an RS-485-to-USB or RS-485-to-RS-232 converter.
              </li>
              <li>
                <strong>USB-to-Serial Converter:</strong> External adapter cable using FTDI (FT232), WCH (CH340), Silicon Labs (CP210x), or Prolific (PL2303) chips creating a virtual Windows COM port.
              </li>
              <li>
                <strong>DE-15 (VGA-Style) Indicator Serial Port:</strong> Some indicators reuse a 15-pin D-sub connector solely for mechanical ruggedness to route RS-232/RS-485/score-board lines to the CPU.
              </li>
            </ul>
          </div>

          <div className="rounded-md border border-[#D7DEDA] bg-[#F9FAFB] p-4 text-xs space-y-2">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#0F3D2E]">
              <MonitorCog className="h-4 w-4" aria-hidden="true" />
              Windows Device Manager Inspection Checklist
            </h3>
            <ol className="list-decimal space-y-1.5 pl-4 text-[#374151]">
              <li>Press <code>Win + X</code> and open <strong>Device Manager</strong>.</li>
              <li>Expand <strong>Ports (COM &amp; LPT)</strong>.</li>
              <li>Record the exact <strong>Device Name</strong> and <strong>COM Port Number</strong> (e.g., <code>USB-SERIAL CH340 (COM3)</code> or <code>Communications Port (COM1)</code>).</li>
              <li>Right-click -&gt; <strong>Properties -&gt; Details -&gt; Hardware Ids</strong> to confirm USB adapter <code>VID_xxxx&amp;PID_xxxx</code>.</li>
              <li>Verify <strong>Driver Status</strong> reads <em>"This device is working properly"</em> (no yellow warning icon).</li>
              <li>Close existing college weighbridge software before clicking Connect in WEIGHGO so the COM port is not locked.</li>
            </ol>
          </div>
        </div>
      </section>

      {/* Device Lifecycle & Error Logs */}
      <section className="wg-card p-5" aria-labelledby="device-logs-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="device-logs-heading" className="text-base font-bold text-[#111827]">
            Device Connection &amp; Diagnostic Event Logs
          </h2>
          {user && (
            <button
              type="button"
              onClick={handleLoadCloudLogs}
              className="rounded border border-[#D7DEDA] bg-white px-3 py-1.5 text-xs font-semibold hover:bg-[#F3F5F4]"
            >
              Load Cloud Firestore Logs
            </button>
          )}
        </div>

        <div className="wg-table-wrapper" tabIndex={0} role="region" aria-label="Device Event Logs">
          <table className="wg-table wg-responsive">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Event</th>
                <th scope="col">Transport / Port</th>
                <th scope="col">Message</th>
              </tr>
            </thead>
            <tbody>
              {displayedLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-5 text-center text-[#4B5563]">
                    No device diagnostic events recorded yet.
                  </td>
                </tr>
              ) : (
                displayedLogs.slice(0, 60).map((log) => (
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
                    <td data-label="Transport / Port" className="font-mono text-xs">
                      {log.transport} {log.portName ? `(${log.portName})` : ''}
                    </td>
                    <td data-label="Message" className="text-xs text-[#374151]">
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
