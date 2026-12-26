import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Cable,
  CheckCircle2,
  Cpu,
  Info,
  PlugZap,
  RefreshCw,
  Search,
  Server,
  Unplug,
  Usb,
} from 'lucide-react';
import { useSerial } from '../context/SerialContext';
import ErrorBanner from '../components/ErrorBanner';
import { formatTimestamp } from '../utils/weightUtils';

const BAUD_RATES = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200];

export default function SerialDeviceManagerPage() {
  const {
    transportMode,
    setTransportMode,
    webSerialSupported,
    isSecureContextReady,
    serialConfig,
    saveSerialConfig,
    bridgeHttpUrl,
    bridgeHealth,
    checkBridge,
    detectedComPorts,
    comScanStatus,
    lastComScanAt,
    scanComPorts,
    authorizedWebPorts,
    selectedWebPortIndex,
    setSelectedWebPortIndex,
    refreshAuthorizedWebPorts,
    requestWebSerialPort,
    activeConnection,
    isConnecting,
    connectWebSerial,
    connectPythonBridge,
    disconnectDevice,
    bytesReceived,
    packetsReceived,
    lastPacketAt,
    errorState,
    setErrorState,
    isSimulationMode,
    toggleSimulationMode,
  } = useSerial();

  const [localConfig, setLocalConfig] = useState(serialConfig);
  const [configSavedNotice, setConfigSavedNotice] = useState('');

  useEffect(() => {
    setLocalConfig(serialConfig);
  }, [serialConfig]);

  useEffect(() => {
    if (transportMode === 'PYTHON_BRIDGE') {
      checkBridge();
    } else {
      refreshAuthorizedWebPorts();
    }
  }, [transportMode, checkBridge, refreshAuthorizedWebPorts]);

  const handleSaveSerialSettings = (e) => {
    e.preventDefault();
    saveSerialConfig({
      ...localConfig,
      baudRate: Number(localConfig.baudRate),
      dataBits: Number(localConfig.dataBits),
      stopBits: Number(localConfig.stopBits),
    });
    setConfigSavedNotice('Serial settings saved. Reconnect if already connected for changes to take effect.');
    setTimeout(() => setConfigSavedNotice(''), 4000);
  };

  const handleScanPorts = async () => {
    setErrorState(null);
    if (transportMode === 'PYTHON_BRIDGE') {
      await scanComPorts();
    } else {
      await refreshAuthorizedWebPorts();
    }
  };

  const handleRefreshPorts = async () => {
    setErrorState(null);
    if (transportMode === 'PYTHON_BRIDGE') {
      await scanComPorts();
    } else {
      await refreshAuthorizedWebPorts();
    }
  };

  const handleConnect = async () => {
    saveSerialConfig({
      ...localConfig,
      baudRate: Number(localConfig.baudRate),
      dataBits: Number(localConfig.dataBits),
      stopBits: Number(localConfig.stopBits),
    });
    if (transportMode === 'PYTHON_BRIDGE') {
      await connectPythonBridge(localConfig.portName);
    } else {
      const idx = authorizedWebPorts.length > 0 ? selectedWebPortIndex : null;
      await connectWebSerial(idx);
    }
  };

  const handleRetryConnect = async () => {
    if (transportMode === 'PYTHON_BRIDGE') {
      await connectPythonBridge(localConfig.portName);
    } else {
      const idx = authorizedWebPorts.length > 0 ? selectedWebPortIndex : null;
      await connectWebSerial(idx);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Page Title & Primary Action Bar */}
      <div className="wg-card p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-xl font-bold text-[#0F3D2E]">SERIAL DEVICE MANAGER</h1>
            <p className="mt-1 text-sm text-[#4B5563]">
              Primary hardware interface for detecting Windows COM ports, authorizing serial devices, and connecting to the existing weighbridge indicator.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {!activeConnection ? (
              <button
                type="button"
                onClick={handleConnect}
                disabled={isConnecting}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#0F3D2E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14532D] disabled:opacity-50"
              >
                <PlugZap className="h-4 w-4" aria-hidden="true" />
                {isConnecting ? 'CONNECTING...' : 'CONNECT WEIGHBRIDGE'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => disconnectDevice()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-red-700 bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
              >
                <Unplug className="h-4 w-4" aria-hidden="true" />
                DISCONNECT DEVICE
              </button>
            )}

            <button
              type="button"
              onClick={handleScanPorts}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#0F3D2E] bg-white px-4 py-2 text-sm font-semibold text-[#0F3D2E] hover:bg-[#F2F8F5]"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              SCAN AVAILABLE PORTS
            </button>

            <button
              type="button"
              onClick={handleRefreshPorts}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#D7DEDA] bg-[#F3F5F4] px-4 py-2 text-sm font-semibold text-[#111827] hover:bg-[#E5E7EB]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              REFRESH PORT LIST
            </button>
          </div>
        </div>

        {/* Transport Selector */}
        <div className="mt-5 border-t border-[#E5E7EB] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Serial Communication Mode">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
                Communication Mode:
              </span>
              <button
                type="button"
                onClick={() => setTransportMode('WEB_SERIAL')}
                aria-pressed={transportMode === 'WEB_SERIAL'}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-md border px-3.5 py-1.5 text-sm font-semibold ${
                  transportMode === 'WEB_SERIAL'
                    ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white'
                    : 'border-[#D7DEDA] bg-white text-[#374151] hover:bg-[#F3F5F4]'
                }`}
              >
                <Usb className="h-4 w-4" aria-hidden="true" />
                Web Serial API (Direct Browser)
              </button>
              <button
                type="button"
                onClick={() => setTransportMode('PYTHON_BRIDGE')}
                aria-pressed={transportMode === 'PYTHON_BRIDGE'}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-md border px-3.5 py-1.5 text-sm font-semibold ${
                  transportMode === 'PYTHON_BRIDGE'
                    ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white'
                    : 'border-[#D7DEDA] bg-white text-[#374151] hover:bg-[#F3F5F4]'
                }`}
              >
                <Server className="h-4 w-4" aria-hidden="true" />
                Python Local Bridge (Windows COM Enumeration)
              </button>
            </div>

            {isSimulationMode && (
              <button
                type="button"
                onClick={() => toggleSimulationMode(false)}
                className="text-xs font-semibold text-amber-800 underline"
              >
                Disable Simulation Mode before Hardware Connection
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Diagnostic Error Banner */}
      <ErrorBanner
        error={errorState}
        onRetry={errorState?.code === 'PORT_BUSY' ? handleRetryConnect : null}
        onDismiss={() => setErrorState(null)}
      />

      {/* STRICT 3-STATE DISTINCTION PANEL (Section 3 Requirement) */}
      <section aria-labelledby="three-states-heading" className="grid gap-4 md:grid-cols-3">
        <h2 id="three-states-heading" className="visually-hidden">
          Three Separate Serial Port States
        </h2>

        {/* State 1: Detected Windows COM Port */}
        <div className="wg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#4B5563]">
              1. Detected Windows COM Port
            </span>
            <Server className="h-4 w-4 text-[#0F3D2E]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-lg font-bold text-[#111827]">
            {detectedComPorts.length > 0
              ? `${detectedComPorts.length} Port(s) Enumerated`
              : bridgeHealth.reachable
              ? '0 Ports Found'
              : 'Requires Python Bridge'}
          </div>
          <p className="mt-1 text-xs text-[#4B5563]">
            {bridgeHealth.reachable
              ? `Enumerated via PySerial serial.tools.list_ports (${lastComScanAt ? formatTimestamp(lastComScanAt) : 'ready'}).`
              : 'Browsers cannot enumerate Windows COM numbers directly. Run Python Local Bridge to list COM3, COM5, etc.'}
          </p>
        </div>

        {/* State 2: Browser-Authorized Serial Port */}
        <div className="wg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#4B5563]">
              2. Browser-Authorized Port
            </span>
            <Usb className="h-4 w-4 text-[#0F3D2E]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-lg font-bold text-[#111827]">
            {webSerialSupported
              ? `${authorizedWebPorts.length} Port(s) Permitted`
              : 'Web Serial Unsupported'}
          </div>
          <p className="mt-1 text-xs text-[#4B5563]">
            Returned by <code>navigator.serial.getPorts()</code> after explicit user picker authorization. Does not expose Windows COM port names.
          </p>
        </div>

        {/* State 3: Actively Connected Serial Port */}
        <div className={`wg-card p-4 ${activeConnection ? 'border-emerald-700 bg-[#F2F8F5]' : ''}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#4B5563]">
              3. Actively Connected Port
            </span>
            <Cable className="h-4 w-4 text-[#0F3D2E]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-center gap-2 text-lg font-bold text-[#0F3D2E]">
            {activeConnection ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                <span>{activeConnection.portName}</span>
              </>
            ) : (
              <span className="text-[#4B5563]">No Active Open Stream</span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#4B5563]">
            {activeConnection
              ? `Open via ${activeConnection.transport === 'WEB_SERIAL' ? 'Web Serial API' : 'Python Bridge'} • ${bytesReceived} bytes received`
              : 'Authorized or detected ports are NOT connected until opened with baud/framing settings.'}
          </p>
        </div>
      </section>

      {/* Main Split: Transport Port Picker + Connection Status & Device Information */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 7 cols: Port Discovery & Selection */}
        <div className="space-y-6 lg:col-span-7">
          {transportMode === 'WEB_SERIAL' ? (
            <section className="wg-card p-5" aria-labelledby="webserial-panel-heading">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 id="webserial-panel-heading" className="text-base font-bold text-[#111827]">
                    Web Serial API Device Selection
                  </h2>
                  <p className="mt-0.5 text-xs text-[#4B5563]">
                    Uses <code>navigator.serial.getPorts()</code> and explicit <code>navigator.serial.requestPort()</code> permission prompts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={requestWebSerialPort}
                  disabled={!webSerialSupported || !isSecureContextReady}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#0F3D2E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#14532D] disabled:opacity-50"
                >
                  <Usb className="h-4 w-4" aria-hidden="true" />
                  Authorize / Select Serial Device
                </button>
              </div>

              {/* Important Browser Picker Explanation */}
              <div className="mt-4 flex items-start gap-2.5 rounded-md border border-[#D7DEDA] bg-[#F3F5F4] p-3 text-xs text-[#374151]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F3D2E]" aria-hidden="true" />
                <div>
                  <strong>Important Browser Behavior:</strong> The Chrome/Edge Web Serial picker lists connected serial adapters by USB product name or VID/PID and may NOT display Windows COM port names (such as COM3 or COM7). WEIGHGO never attempts silent or unauthorized port access. To view exact Windows COM port numbers, use <strong>Python Local Bridge Mode</strong> or check <strong>Windows Device Manager</strong>.
                </div>
              </div>

              {!webSerialSupported || !isSecureContextReady ? (
                <div className="mt-4 rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-900">
                  {!isSecureContextReady
                    ? 'Web Serial API requires HTTPS (e.g. https://weighgo.vercel.app) or localhost.'
                    : 'Your current browser does not support Web Serial API. Please open WEIGHGO in Google Chrome or Microsoft Edge, or switch to Python Local Bridge Mode.'}
                </div>
              ) : authorizedWebPorts.length === 0 ? (
                <div className="mt-4 rounded-md border border-dashed border-[#D7DEDA] p-5 text-center text-sm text-[#4B5563]">
                  No previously browser-authorized serial ports found via <code>navigator.serial.getPorts()</code>.
                  <br />
                  Click <strong>Authorize / Select Serial Device</strong> or <strong>CONNECT WEIGHBRIDGE</strong> to grant browser permission.
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
                    Previously Authorized Web Serial Ports
                  </div>
                  {authorizedWebPorts.map((item) => {
                    const isSelected = selectedWebPortIndex === item.index;
                    return (
                      <div
                        key={item.id}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 ${
                          isSelected ? 'border-[#0F3D2E] bg-[#F2F8F5]' : 'border-[#D7DEDA] bg-white'
                        }`}
                      >
                        <label className="flex cursor-pointer items-center gap-3 text-sm">
                          <input
                            type="radio"
                            name="webSerialPort"
                            checked={isSelected}
                            onChange={() => setSelectedWebPortIndex(item.index)}
                            className="h-4 w-4 accent-[#0F3D2E]"
                          />
                          <div>
                            <div className="font-semibold text-[#111827]">{item.label}</div>
                            <div className="font-mono text-xs text-[#4B5563]">
                              VID: {item.vendorIdHex || 'N/A (Native COM/OS Port)'} • PID:{' '}
                              {item.productIdHex || 'N/A'}
                            </div>
                          </div>
                        </label>
                        <button
                          type="button"
                          onClick={() => connectWebSerial(item.index)}
                          disabled={isConnecting}
                          className="rounded border border-[#0F3D2E] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F3D2E] hover:bg-[#0F3D2E] hover:text-white"
                        >
                          Connect This Port
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : (
            <section className="wg-card p-5" aria-labelledby="bridge-panel-heading">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 id="bridge-panel-heading" className="text-base font-bold text-[#111827]">
                    Windows COM Port Enumeration (Python PySerial Bridge)
                  </h2>
                  <p className="mt-0.5 text-xs text-[#4B5563]">
                    Bridge Endpoint: <code>{bridgeHttpUrl}</code> —{' '}
                    <span className={bridgeHealth.reachable ? 'font-semibold text-emerald-800' : 'font-semibold text-red-700'}>
                      {bridgeHealth.checking
                        ? 'Checking bridge...'
                        : bridgeHealth.reachable
                        ? `Bridge Online (PySerial ${bridgeHealth.info?.pyserialVersion || ''})`
                        : 'Bridge Offline'}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={scanComPorts}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded border border-[#0F3D2E] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F3D2E] hover:bg-[#F2F8F5]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Refresh COM Ports
                </button>
              </div>

              {!bridgeHealth.reachable && !bridgeHealth.checking && (
                <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                  <strong>Python Bridge Not Detected at {bridgeHttpUrl}:</strong> Run <code>python bridge.py</code> (or <code>start-bridge.bat</code>) from the <code>python-bridge</code> folder on the Windows PC connected to the weighbridge indicator.
                </div>
              )}

              {comScanStatus === 'EMPTY' ? (
                <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-900">
                  No serial communication ports detected. Check the cable, USB adapter and Windows Device Manager.
                </div>
              ) : detectedComPorts.length > 0 ? (
                <div className="wg-table-wrapper mt-4" tabIndex={0} role="region" aria-label="Detected Windows COM Ports">
                  <table className="wg-table wg-responsive">
                    <thead>
                      <tr>
                        <th scope="col">Select</th>
                        <th scope="col">Port</th>
                        <th scope="col">Device Description</th>
                        <th scope="col">VID / PID</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detectedComPorts.map((p) => {
                        const selected = localConfig.portName === p.port;
                        return (
                          <tr key={p.port} className={selected ? 'bg-[#F2F8F5]' : ''}>
                            <td data-label="Select">
                              <input
                                type="radio"
                                name="windowsComPort"
                                aria-label={`Select ${p.port}`}
                                checked={selected}
                                onChange={() => {
                                  setLocalConfig((prev) => ({ ...prev, portName: p.port }));
                                  saveSerialConfig({ portName: p.port });
                                }}
                                className="h-4 w-4 accent-[#0F3D2E]"
                              />
                            </td>
                            <th scope="row" className="font-mono text-[#0F3D2E]">
                              {p.port}
                            </th>
                            <td data-label="Device Description">
                              <div className="font-medium text-[#111827]">{p.description}</div>
                              {p.manufacturer ? (
                                <div className="text-xs text-[#4B5563]">Mfr: {p.manufacturer}</div>
                              ) : null}
                            </td>
                            <td data-label="VID / PID" className="font-mono text-xs text-[#374151]">
                              {p.vid ? `${p.vid} / ${p.pid || '----'}` : 'Built-in / N/A'}
                            </td>
                            <td data-label="Status">
                              <span className="inline-flex rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900">
                                {p.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="mt-4 rounded-md border border-dashed border-[#D7DEDA] p-5 text-center text-sm text-[#4B5563]">
                  Click <strong>SCAN AVAILABLE PORTS</strong> to enumerate Windows COM ports via PySerial.
                </div>
              )}
            </section>
          )}

          {/* Serial Port Communication Settings */}
          <section className="wg-card p-5" aria-labelledby="serial-params-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="serial-params-heading" className="text-base font-bold text-[#111827]">
                Serial Communication Parameters
              </h2>
              <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
                9600 / 8N1 are Test Defaults Only — confirm with indicator
              </span>
            </div>

            <form onSubmit={handleSaveSerialSettings} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {transportMode === 'PYTHON_BRIDGE' && (
                <div>
                  <label htmlFor="cfg-com-port" className="block text-xs font-semibold text-[#374151]">
                    COM Port
                  </label>
                  <input
                    id="cfg-com-port"
                    type="text"
                    value={localConfig.portName}
                    onChange={(e) => setLocalConfig({ ...localConfig, portName: e.target.value.toUpperCase() })}
                    placeholder="e.g. COM3"
                    className="mt-1 block w-full min-h-[42px] rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
                  />
                </div>
              )}

              <div>
                <label htmlFor="cfg-baud" className="block text-xs font-semibold text-[#374151]">
                  Baud Rate
                </label>
                <select
                  id="cfg-baud"
                  value={localConfig.baudRate}
                  onChange={(e) => setLocalConfig({ ...localConfig, baudRate: Number(e.target.value) })}
                  className="mt-1 block w-full min-h-[42px] rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
                >
                  {BAUD_RATES.map((b) => (
                    <option key={b} value={b}>
                      {b} bps {b === 9600 ? '(Test Default)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cfg-databits" className="block text-xs font-semibold text-[#374151]">
                  Data Bits
                </label>
                <select
                  id="cfg-databits"
                  value={localConfig.dataBits}
                  onChange={(e) => setLocalConfig({ ...localConfig, dataBits: Number(e.target.value) })}
                  className="mt-1 block w-full min-h-[42px] rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
                >
                  <option value={8}>8 Bits</option>
                  <option value={7}>7 Bits</option>
                </select>
              </div>

              <div>
                <label htmlFor="cfg-parity" className="block text-xs font-semibold text-[#374151]">
                  Parity
                </label>
                <select
                  id="cfg-parity"
                  value={localConfig.parity}
                  onChange={(e) => setLocalConfig({ ...localConfig, parity: e.target.value })}
                  className="mt-1 block w-full min-h-[42px] rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
                >
                  <option value="none">None</option>
                  <option value="even">Even</option>
                  <option value="odd">Odd</option>
                </select>
              </div>

              <div>
                <label htmlFor="cfg-stopbits" className="block text-xs font-semibold text-[#374151]">
                  Stop Bits
                </label>
                <select
                  id="cfg-stopbits"
                  value={localConfig.stopBits}
                  onChange={(e) => setLocalConfig({ ...localConfig, stopBits: Number(e.target.value) })}
                  className="mt-1 block w-full min-h-[42px] rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
                >
                  <option value={1}>1 Stop Bit</option>
                  <option value={2}>2 Stop Bits</option>
                </select>
              </div>

              <div>
                <label htmlFor="cfg-flow" className="block text-xs font-semibold text-[#374151]">
                  Flow Control
                </label>
                <select
                  id="cfg-flow"
                  value={localConfig.flowControl}
                  onChange={(e) => setLocalConfig({ ...localConfig, flowControl: e.target.value })}
                  className="mt-1 block w-full min-h-[42px] rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
                >
                  <option value="none">None</option>
                  <option value="hardware">Hardware (RTS/CTS)</option>
                </select>
              </div>

              <div className="flex items-end sm:col-span-2 lg:col-span-3">
                <button
                  type="submit"
                  className="min-h-[42px] rounded-md border border-[#0F3D2E] bg-[#F2F8F5] px-4 py-2 text-sm font-semibold text-[#0F3D2E] hover:bg-[#E6F2EC]"
                >
                  Save Serial Configuration
                </button>
                {configSavedNotice && (
                  <span role="status" className="ml-3 text-xs font-medium text-emerald-800">
                    {configSavedNotice}
                  </span>
                )}
              </div>
            </form>
          </section>
        </div>

        {/* Right 5 cols: CONNECTION STATUS & DEVICE INFORMATION */}
        <div className="space-y-6 lg:col-span-5">
          <section className="wg-card p-5" aria-labelledby="conn-status-heading">
            <h2 id="conn-status-heading" className="text-base font-bold text-[#111827]">
              CONNECTION STATUS
            </h2>
            <dl className="mt-4 divide-y divide-[#E5E7EB] text-sm">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#4B5563]">Link State</dt>
                <dd className="font-semibold">
                  {activeConnection ? (
                    <span className="inline-flex items-center gap-1.5 text-[#0F3D2E]">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" aria-hidden="true" />
                      {activeConnection.status === 'RECEIVING_DATA'
                        ? 'Connected & Receiving Bytes'
                        : 'Port Open (Waiting for Frames)'}
                    </span>
                  ) : (
                    <span className="text-[#4B5563]">Disconnected</span>
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#4B5563]">Active Transport</dt>
                <dd className="font-mono text-xs font-semibold text-[#111827]">
                  {activeConnection
                    ? activeConnection.transport
                    : transportMode}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#4B5563]">Bytes Received</dt>
                <dd className="font-mono font-semibold text-[#111827]">{bytesReceived.toLocaleString()}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#4B5563]">Packets Framed</dt>
                <dd className="font-mono font-semibold text-[#111827]">{packetsReceived.toLocaleString()}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#4B5563]">Last Packet Time</dt>
                <dd className="font-mono text-xs text-[#111827]">{formatTimestamp(lastPacketAt)}</dd>
              </div>
            </dl>

            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                to="/live-monitor"
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-md bg-[#0F3D2E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#14532D]"
              >
                <Activity className="h-4 w-4" aria-hidden="true" />
                Open Raw ASCII / HEX Monitor
              </Link>
              <Link
                to="/diagnostics"
                className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F3F5F4]"
              >
                Hardware Diagnostics
              </Link>
            </div>
          </section>

          <section className="wg-card p-5" aria-labelledby="device-info-heading">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#0F3D2E]" aria-hidden="true" />
              <h2 id="device-info-heading" className="text-base font-bold text-[#111827]">
                DEVICE INFORMATION
              </h2>
            </div>

            {activeConnection ? (
              <dl className="mt-4 divide-y divide-[#E5E7EB] text-sm">
                <div className="flex justify-between gap-2 py-2.5">
                  <dt className="text-[#4B5563]">Port / Endpoint</dt>
                  <dd className="font-mono font-semibold text-[#111827]">{activeConnection.portName}</dd>
                </div>
                <div className="flex justify-between gap-2 py-2.5">
                  <dt className="text-[#4B5563]">Device Label</dt>
                  <dd className="text-right font-medium text-[#111827]">{activeConnection.deviceLabel}</dd>
                </div>
                <div className="flex justify-between gap-2 py-2.5">
                  <dt className="text-[#4B5563]">USB VID / PID</dt>
                  <dd className="font-mono text-xs text-[#111827]">
                    {activeConnection.vendorIdHex
                      ? `${activeConnection.vendorIdHex} / ${activeConnection.productIdHex || 'N/A'}`
                      : 'Not Exposed / Native Serial'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 py-2.5">
                  <dt className="text-[#4B5563]">Active Framing</dt>
                  <dd className="font-mono text-xs text-[#111827]">
                    {activeConnection.config.baudRate} bps, {activeConnection.config.dataBits}
                    {activeConnection.config.parity[0].toUpperCase()}
                    {activeConnection.config.stopBits} ({activeConnection.config.flowControl})
                  </dd>
                </div>
                <div className="flex justify-between gap-2 py-2.5">
                  <dt className="text-[#4B5563]">Connected Since</dt>
                  <dd className="font-mono text-xs text-[#111827]">{formatTimestamp(activeConnection.connectedAt)}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-3 text-xs text-[#4B5563]">
                No device is currently connected. Device hardware descriptors (VID, PID, port name, and open framing settings) will appear here once connected.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
