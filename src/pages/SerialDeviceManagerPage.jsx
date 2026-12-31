import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Cable,
  CheckCircle2,
  Cpu,
  Download,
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
    checkBridgeQuietlyForComPorts,
    detectedComPorts,
    comScanStatus,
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
  const [isScanning, setIsScanning] = useState(false);
  const [scanFeedback, setScanFeedback] = useState(null);

  useEffect(() => {
    setLocalConfig(serialConfig);
  }, [serialConfig]);

  useEffect(() => {
    if (transportMode === 'PYTHON_BRIDGE') {
      scanComPorts();
    } else {
      refreshAuthorizedWebPorts();
      checkBridgeQuietlyForComPorts();
    }
  }, [transportMode, scanComPorts, refreshAuthorizedWebPorts, checkBridgeQuietlyForComPorts]);

  const handleSaveSerialSettings = (e) => {
    e.preventDefault();
    saveSerialConfig({
      ...localConfig,
      baudRate: Number(localConfig.baudRate),
      dataBits: Number(localConfig.dataBits),
      stopBits: Number(localConfig.stopBits),
    });
    setConfigSavedNotice('Saved.');
    setTimeout(() => setConfigSavedNotice(''), 3000);
  };

  const handleScanPorts = async () => {
    setErrorState(null);
    setScanFeedback(null);
    setIsScanning(true);
    try {
      if (transportMode === 'PYTHON_BRIDGE') {
        const ports = await scanComPorts();
        if (ports.length > 0) {
          setScanFeedback({
            type: 'success',
            text: `Detected ${ports.length} Windows COM port(s): ${ports.map((p) => `${p.port} (${p.description})`).join(', ')}.`,
          });
        }
      } else {
        const [webPorts, bridgePorts] = await Promise.all([
          refreshAuthorizedWebPorts({ logScan: true }),
          checkBridgeQuietlyForComPorts(),
        ]);

        const webMsg =
          webPorts.length > 0
            ? `${webPorts.length} browser-authorized Web Serial port(s) ready.`
            : '0 browser-authorized Web Serial ports yet — click "Authorize / Select Port" (or "CONNECT WEIGHBRIDGE") to pick your device in Chrome/Edge.';

        const bridgeMsg =
          bridgePorts.length > 0
            ? ` Local Windows Bridge also detected: ${bridgePorts.map((p) => p.port).join(', ')} (switch to Python Local Bridge tab to connect by COM name).`
            : '';

        setScanFeedback({
          type: webPorts.length > 0 || bridgePorts.length > 0 ? 'success' : 'info',
          text: `${webMsg}${bridgeMsg}`,
        });
      }
    } finally {
      setIsScanning(false);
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
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Compact Header & Primary Action Controls */}
      <div className="wg-card p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-bold text-[#0F3D2E]">SERIAL DEVICE MANAGER</h1>
            <p className="mt-0.5 text-xs text-[#4B5563]">
              Scan ports, authorize serial device, and connect to the weighbridge indicator.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {!activeConnection ? (
              <button
                type="button"
                onClick={handleConnect}
                disabled={isConnecting}
                className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#0F3D2E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#14532D] disabled:opacity-50"
              >
                <PlugZap className="h-4 w-4" aria-hidden="true" />
                {isConnecting ? 'CONNECTING...' : 'CONNECT WEIGHBRIDGE'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => disconnectDevice()}
                className="inline-flex min-h-10 items-center gap-2 rounded-md bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800"
              >
                <Unplug className="h-4 w-4" aria-hidden="true" />
                DISCONNECT DEVICE
              </button>
            )}

            <button
              type="button"
              onClick={handleScanPorts}
              disabled={isScanning}
              className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[#0F3D2E] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F3D2E] hover:bg-[#F2F8F5] disabled:opacity-50"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              {isScanning ? 'SCANNING...' : 'SCAN AVAILABLE PORTS'}
            </button>

            <button
              type="button"
              onClick={handleScanPorts}
              disabled={isScanning}
              className="inline-flex min-h-10 items-center gap-2 rounded-md border border-[#D7DEDA] bg-[#F3F5F4] px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-[#E5E7EB] disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isScanning ? 'animate-spin' : ''}`} aria-hidden="true" />
              REFRESH PORT LIST
            </button>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-3.5">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Serial Communication Mode">
            <button
              type="button"
              onClick={() => setTransportMode('WEB_SERIAL')}
              aria-pressed={transportMode === 'WEB_SERIAL'}
              className={`inline-flex min-h-9 items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold ${
                transportMode === 'WEB_SERIAL'
                  ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white'
                  : 'border-[#D7DEDA] bg-white text-[#374151] hover:bg-[#F3F5F4]'
              }`}
            >
              <Usb className="h-3.5 w-3.5" aria-hidden="true" />
              Web Serial API
            </button>
            <button
              type="button"
              onClick={() => setTransportMode('PYTHON_BRIDGE')}
              aria-pressed={transportMode === 'PYTHON_BRIDGE'}
              className={`inline-flex min-h-9 items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold ${
                transportMode === 'PYTHON_BRIDGE'
                  ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white'
                  : 'border-[#D7DEDA] bg-white text-[#374151] hover:bg-[#F3F5F4]'
              }`}
            >
              <Server className="h-3.5 w-3.5" aria-hidden="true" />
              Python Local Bridge (COM Ports)
            </button>
          </div>

          <div className="flex items-center gap-3">
            {isSimulationMode && (
              <button
                type="button"
                onClick={() => toggleSimulationMode(false)}
                className="text-xs font-semibold text-amber-800 underline"
              >
                Exit Simulation Mode
              </button>
            )}
            <Link
              to="/hardware-guide"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F3D2E] hover:underline"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Hardware &amp; Cable Guide
            </Link>
          </div>
        </div>
      </div>

      <ErrorBanner
        error={errorState}
        onRetry={errorState?.code === 'PORT_BUSY' ? handleRetryConnect : null}
        onDismiss={() => setErrorState(null)}
      />

      {scanFeedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-xs font-semibold ${
            scanFeedback.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : 'border-[#D7DEDA] bg-white text-[#111827]'
          }`}
        >
          {scanFeedback.text}
        </div>
      )}

      {/* 3 Clean Separate Port State Cards */}
      <section aria-label="Serial Port States" className="grid gap-4 md:grid-cols-3">
        <div className="wg-card p-4">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#4B5563]">
            <span>1. Windows COM Ports</span>
            <Server className="h-4 w-4 text-[#0F3D2E]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-[#111827]">
            {detectedComPorts.length > 0
              ? `${detectedComPorts.length} Detected`
              : bridgeHealth.reachable
              ? '0 Ports Found'
              : 'Requires Python Bridge'}
          </div>
          <div className="mt-0.5 text-xs text-[#4B5563]">
            {detectedComPorts.length > 0
              ? detectedComPorts.map((p) => p.port).join(', ')
              : 'PySerial COM enumeration'}
          </div>
        </div>

        <div className="wg-card p-4">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#4B5563]">
            <span>2. Browser Authorized</span>
            <Usb className="h-4 w-4 text-[#0F3D2E]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-[#111827]">
            {webSerialSupported ? `${authorizedWebPorts.length} Permitted` : 'Unsupported'}
          </div>
          <div className="mt-0.5 text-xs text-[#4B5563]">
            Web Serial user-authorized ports
          </div>
        </div>

        <div className={`wg-card p-4 ${activeConnection ? 'border-emerald-700 bg-[#F2F8F5]' : ''}`}>
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#4B5563]">
            <span>3. Active Connection</span>
            <Cable className="h-4 w-4 text-[#0F3D2E]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-lg font-bold text-[#0F3D2E]">
            {activeConnection ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                <span>{activeConnection.portName}</span>
              </>
            ) : (
              <span className="text-[#4B5563]">Disconnected</span>
            )}
          </div>
          <div className="mt-0.5 text-xs text-[#4B5563]">
            {activeConnection
              ? `${activeConnection.transport} • ${bytesReceived} B`
              : 'No open serial stream'}
          </div>
        </div>
      </section>

      {/* Main 2-Column Clean Cards */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Port Selection + Serial Parameters */}
        <div className="space-y-5 lg:col-span-7">
          {transportMode === 'WEB_SERIAL' ? (
            <section className="wg-card p-5" aria-labelledby="webserial-panel-heading">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="webserial-panel-heading" className="text-base font-bold text-[#111827]">
                  Web Serial Port Selection
                </h2>
                <button
                  type="button"
                  onClick={requestWebSerialPort}
                  disabled={!webSerialSupported || !isSecureContextReady}
                  className="inline-flex min-h-9 items-center gap-2 rounded-md bg-[#0F3D2E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#14532D] disabled:opacity-50"
                >
                  <Usb className="h-4 w-4" aria-hidden="true" />
                  Authorize / Select Port
                </button>
              </div>

              {!webSerialSupported || !isSecureContextReady ? (
                <div className="mt-3 rounded border border-red-300 bg-red-50 p-3 text-xs text-red-900">
                  {!isSecureContextReady
                    ? 'Web Serial requires HTTPS or localhost.'
                    : 'Use Chrome or Edge for Web Serial, or switch to Python Local Bridge.'}
                </div>
              ) : authorizedWebPorts.length === 0 ? (
                <div className="mt-3 rounded border border-dashed border-[#D7DEDA] p-4 text-center text-xs text-[#4B5563]">
                  No browser-authorized ports yet. Click <strong>Authorize / Select Port</strong> or <strong>CONNECT WEIGHBRIDGE</strong>.
                </div>
              ) : (
                <div className="mt-3 space-y-2">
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
                              VID: {item.vendorIdHex || 'N/A'} • PID: {item.productIdHex || 'N/A'}
                            </div>
                          </div>
                        </label>
                        <button
                          type="button"
                          onClick={() => connectWebSerial(item.index)}
                          disabled={isConnecting}
                          className="rounded border border-[#0F3D2E] bg-white px-3 py-1 text-xs font-semibold text-[#0F3D2E] hover:bg-[#0F3D2E] hover:text-white"
                        >
                          Connect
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
                    Windows COM Ports
                  </h2>
                  <p className="text-xs text-[#4B5563]">
                    {bridgeHttpUrl} •{' '}
                    <span className={bridgeHealth.reachable ? 'font-semibold text-emerald-800' : 'font-semibold text-red-700'}>
                      {bridgeHealth.checking ? 'Checking...' : bridgeHealth.reachable ? 'Bridge Online' : 'Bridge Offline'}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={scanComPorts}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded border border-[#0F3D2E] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F3D2E] hover:bg-[#F2F8F5]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Refresh COM
                </button>
              </div>

              {comScanStatus === 'EMPTY' ? (
                <div className="mt-3 rounded border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-900">
                  No serial communication ports detected. Check the cable, USB adapter and Windows Device Manager.
                </div>
              ) : detectedComPorts.length > 0 ? (
                <div className="wg-table-wrapper mt-3" tabIndex={0} role="region" aria-label="Detected Windows COM Ports">
                  <table className="wg-table wg-responsive">
                    <thead>
                      <tr>
                        <th scope="col">Select</th>
                        <th scope="col">Port</th>
                        <th scope="col">Device</th>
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
                            <td data-label="Device" className="text-xs">{p.description}</td>
                            <td data-label="Status">
                              <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900">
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
                <div className="mt-3 rounded border border-dashed border-[#D7DEDA] p-4 text-center text-xs text-[#4B5563]">
                  Start the local Windows bridge on the weighbridge PC, then click <strong>SCAN AVAILABLE PORTS</strong>.
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#D7DEDA] bg-[#F9FAFB] p-3 text-xs">
                <div>
                  <div className="font-semibold text-[#111827]">Download Windows Local Bridge</div>
                  <div className="text-[#4B5563]">Run locally on the college Windows PC to enumerate COM ports &amp; MAC.</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="https://github.com/hyprpranav/weighgo/releases/latest/download/WEIGHGO-Bridge-win64-exe.zip"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded bg-[#0F3D2E] px-3 py-1.5 font-semibold text-white hover:bg-[#14532D]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Standalone .exe (.zip)
                  </a>
                  <a
                    href="/downloads/weighgo-bridge-win64.zip"
                    download="weighgo-bridge-win64.zip"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded border border-[#0F3D2E] bg-white px-3 py-1.5 font-semibold text-[#0F3D2E] hover:bg-[#F2F8F5]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Python Runner (.zip)
                  </a>
                </div>
              </div>
            </section>
          )}

          {/* Compact Serial Settings Card */}
          <section className="wg-card p-5" aria-labelledby="serial-params-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="serial-params-heading" className="text-base font-bold text-[#111827]">
                Serial Configuration
              </h2>
              <span className="rounded bg-[#F3F5F4] px-2 py-0.5 text-xs font-semibold text-[#4B5563]">
                9600 / 8N1 (Test Default)
              </span>
            </div>

            <form onSubmit={handleSaveSerialSettings} className="mt-3 grid gap-3 sm:grid-cols-3">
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
                    placeholder="COM3"
                    className="mt-1 block w-full min-h-9 rounded-md border border-[#D7DEDA] bg-white px-2.5 py-1.5 font-mono text-sm"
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
                  className="mt-1 block w-full min-h-9 rounded-md border border-[#D7DEDA] bg-white px-2.5 py-1.5 text-sm"
                >
                  {BAUD_RATES.map((b) => (
                    <option key={b} value={b}>
                      {b}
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
                  className="mt-1 block w-full min-h-9 rounded-md border border-[#D7DEDA] bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value={8}>8</option>
                  <option value={7}>7</option>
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
                  className="mt-1 block w-full min-h-9 rounded-md border border-[#D7DEDA] bg-white px-2.5 py-1.5 text-sm"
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
                  className="mt-1 block w-full min-h-9 rounded-md border border-[#D7DEDA] bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value={1}>1</option>
                  <option value={2}>2</option>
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
                  className="mt-1 block w-full min-h-9 rounded-md border border-[#D7DEDA] bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="none">None</option>
                  <option value="hardware">Hardware</option>
                </select>
              </div>

              <div className="flex items-center gap-3 sm:col-span-3">
                <button
                  type="submit"
                  className="min-h-9 rounded-md border border-[#0F3D2E] bg-[#F2F8F5] px-4 py-1.5 text-xs font-semibold text-[#0F3D2E] hover:bg-[#E6F2EC]"
                >
                  Save Settings
                </button>
                {configSavedNotice && (
                  <span role="status" className="text-xs font-semibold text-emerald-800">
                    {configSavedNotice}
                  </span>
                )}
              </div>
            </form>
          </section>
        </div>

        {/* Right: Connection Status & Device Info */}
        <div className="space-y-5 lg:col-span-5">
          <section className="wg-card p-5" aria-labelledby="conn-status-heading">
            <h2 id="conn-status-heading" className="text-base font-bold text-[#111827]">
              CONNECTION STATUS
            </h2>
            <dl className="mt-3 divide-y divide-[#E5E7EB] text-sm">
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#4B5563]">Link State</dt>
                <dd className="font-semibold text-[#111827]">
                  {activeConnection
                    ? activeConnection.status === 'RECEIVING_DATA'
                      ? 'Receiving Data'
                      : 'Port Open'
                    : 'Disconnected'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#4B5563]">Transport</dt>
                <dd className="font-mono text-xs font-semibold">
                  {activeConnection ? activeConnection.transport : transportMode}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#4B5563]">Bytes / Packets</dt>
                <dd className="font-mono text-xs font-semibold">
                  {bytesReceived.toLocaleString()} B / {packetsReceived.toLocaleString()}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#4B5563]">Last Packet</dt>
                <dd className="font-mono text-xs">{formatTimestamp(lastPacketAt)}</dd>
              </div>
            </dl>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link
                to="/live-monitor"
                className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md bg-[#0F3D2E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#14532D]"
              >
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                Live Monitor
              </Link>
              <Link
                to="/reports"
                className="inline-flex min-h-9 items-center justify-center rounded-md border border-[#D7DEDA] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F3F5F4]"
              >
                Export Logs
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
              <dl className="mt-3 divide-y divide-[#E5E7EB] text-sm">
                <div className="flex justify-between gap-2 py-2">
                  <dt className="text-[#4B5563]">Port</dt>
                  <dd className="font-mono font-semibold text-[#111827]">{activeConnection.portName}</dd>
                </div>
                <div className="flex justify-between gap-2 py-2">
                  <dt className="text-[#4B5563]">Device</dt>
                  <dd className="text-right font-medium text-[#111827]">{activeConnection.deviceLabel}</dd>
                </div>
                <div className="flex justify-between gap-2 py-2">
                  <dt className="text-[#4B5563]">VID / PID</dt>
                  <dd className="font-mono text-xs text-[#111827]">
                    {activeConnection.vendorIdHex
                      ? `${activeConnection.vendorIdHex} / ${activeConnection.productIdHex || 'N/A'}`
                      : 'N/A'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 py-2">
                  <dt className="text-[#4B5563]">Framing</dt>
                  <dd className="font-mono text-xs text-[#111827]">
                    {activeConnection.config.baudRate} {activeConnection.config.dataBits}
                    {activeConnection.config.parity[0].toUpperCase()}
                    {activeConnection.config.stopBits}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 py-2">
                  <dt className="text-[#4B5563]">Connected At</dt>
                  <dd className="font-mono text-xs text-[#111827]">{formatTimestamp(activeConnection.connectedAt)}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-3 text-xs text-[#4B5563]">
                Connect a port to view active hardware descriptors and framing parameters.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
