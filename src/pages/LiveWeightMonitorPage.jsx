import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  Download,
  Pause,
  Play,
  Sliders,
  Trash2,
} from 'lucide-react';
import { useSerial } from '../context/SerialContext';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_PROTOCOL_CONFIG,
  DELIMITER_MODES,
  PROTOCOL_TEMPLATES,
  parseWeightPacket,
} from '../utils/serialParser';
import { formatTimestamp, formatWeight } from '../utils/weightUtils';

export default function LiveWeightMonitorPage() {
  const { user } = useAuth();
  const {
    activeConnection,
    protocolConfig,
    updateProtocolConfig,
    rawPackets,
    bytesReceived,
    packetsReceived,
    pendingBufferBytes,
    latestParsedReading,
    baudMismatchWarning,
    clearRawLogs,
    displayUnit,
    isSimulationMode,
    recordHardwareReading,
  } = useSerial();

  const [displayMode, setDisplayMode] = useState('SPLIT'); // 'ASCII' | 'HEX' | 'SPLIT'
  const [showControlMarkers, setShowControlMarkers] = useState(true);
  const [frozenSnapshot, setFrozenSnapshot] = useState(null);
  const [selectedPacketId, setSelectedPacketId] = useState(null);
  const [draftProto, setDraftProto] = useState(protocolConfig);
  const [saveStatus, setSaveStatus] = useState('');
  const [savingReading, setSavingReading] = useState(false);

  useEffect(() => {
    setDraftProto(protocolConfig);
  }, [protocolConfig]);

  const pausedView = frozenSnapshot !== null;
  const visiblePackets = useMemo(() => {
    return pausedView ? frozenSnapshot : rawPackets.slice(0, 120);
  }, [rawPackets, pausedView, frozenSnapshot]);

  const toggleFreezeInspection = () => {
    if (pausedView) {
      setFrozenSnapshot(null);
    } else {
      setFrozenSnapshot(rawPackets.slice(0, 120));
    }
  };

  const inspectedPacket = useMemo(() => {
    if (selectedPacketId) {
      return rawPackets.find((p) => p.id === selectedPacketId) || rawPackets[0] || null;
    }
    return rawPackets[0] || null;
  }, [rawPackets, selectedPacketId]);

  const previewParse = useMemo(() => {
    if (!inspectedPacket) return null;
    return parseWeightPacket(inspectedPacket, draftProto);
  }, [inspectedPacket, draftProto]);

  const handleApplyProtocol = (e) => {
    e.preventDefault();
    updateProtocolConfig(draftProto);
    setSaveStatus('Protocol configuration applied and saved.');
    setTimeout(() => setSaveStatus(''), 3500);
  };

  const handleSelectTemplate = (tpl) => {
    setDraftProto((prev) => ({
      ...prev,
      mode: tpl.mode,
      name: tpl.name,
      templateId: tpl.id,
      delimiterMode: tpl.delimiterMode,
      delimiterChar: tpl.delimiterChar ?? prev.delimiterChar,
      weightTokenIndex: tpl.weightTokenIndex ?? prev.weightTokenIndex,
      stabilityTokenIndex: tpl.stabilityTokenIndex ?? prev.stabilityTokenIndex,
      unitTokenIndex: tpl.unitTokenIndex ?? prev.unitTokenIndex,
      regexPattern: tpl.regexPattern ?? prev.regexPattern,
      defaultUnit: tpl.defaultUnit ?? prev.defaultUnit,
      decimalDivisor: tpl.decimalDivisor ?? 1,
    }));
  };

  const handleSaveSnapshot = async () => {
    if (!user || isSimulationMode || !activeConnection || latestParsedReading?.status !== 'PARSED') {
      return;
    }
    setSavingReading(true);
    setSaveStatus('');
    try {
      const saved = await recordHardwareReading({
        weightKg: latestParsedReading.weightKg,
        rawValue: latestParsedReading.rawNumericValue,
        unit: latestParsedReading.unit,
        stability: latestParsedReading.stability,
        weightType: latestParsedReading.weightType,
        deviceId: `${activeConnection.portName} (${activeConnection.deviceLabel || 'Serial Port'})`.slice(0, 120),
        transport: activeConnection.transport,
        protocolName: latestParsedReading.protocolName,
        rawAscii: latestParsedReading.rawAscii,
        rawHex: latestParsedReading.rawHex,
        isSimulation: false,
      });
      setSaveStatus(
        saved
          ? 'Stabilized hardware weight saved to Firestore weight_readings.'
          : 'Reading queued — verify Firebase connection in Settings.'
      );
    } catch (err) {
      setSaveStatus(`Failed to save reading: ${err.message}`);
    } finally {
      setSavingReading(false);
    }
  };

  const handleDownloadCapture = () => {
    if (rawPackets.length === 0) return;
    const lines = rawPackets
      .slice()
      .reverse()
      .map(
        (p) =>
          `${p.timestampIso} | ${p.byteLength}B | ASCII: ${p.asciiAnnotated} | HEX: ${p.hex}`
      )
      .join('\n');
    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weighgo-serial-capture-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Live Decoded Weight & Stream Telemetry Header */}
      <div className="wg-card p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-bold text-[#0F3D2E]">
              LIVE WEIGHT MONITOR &amp; RAW SERIAL READER
            </h1>
            <p className="mt-1 text-sm text-[#4B5563]">
              Inspect continuous hardware frames in ASCII and HEX modes before configuring the indicator parser.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveSnapshot}
              disabled={
                savingReading ||
                !user ||
                isSimulationMode ||
                !activeConnection ||
                latestParsedReading?.status !== 'PARSED'
              }
              title={
                !user
                  ? 'Sign in with Firebase Auth to save readings to Firestore'
                  : isSimulationMode
                  ? 'Simulated readings cannot be saved to Firestore'
                  : 'Save discrete decoded hardware reading to Firestore'
              }
              className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#0F3D2E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#14532D] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
              {savingReading ? 'Saving...' : 'Save Confirmed Reading'}
            </button>

            <button
              type="button"
              onClick={handleDownloadCapture}
              disabled={rawPackets.length === 0}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F3F5F4] disabled:opacity-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export Capture
            </button>

            <button
              type="button"
              onClick={toggleFreezeInspection}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F3F5F4]"
            >
              {pausedView ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
              {pausedView ? 'Resume Stream' : 'Freeze Inspection'}
            </button>

            <button
              type="button"
              onClick={clearRawLogs}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F3F5F4]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Clear Buffer
            </button>
          </div>
        </div>

        {/* Live Readout Strip */}
        <div className="mt-4 grid gap-4 border-t border-[#E5E7EB] pt-4 md:grid-cols-4">
          <div className="rounded-md border border-[#D7DEDA] bg-[#F2F8F5] p-3.5 md:col-span-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
              Decoded Hardware Weight
            </div>
            {!activeConnection ? (
              <div className="mt-1 text-sm font-semibold text-[#4B5563]">
                No serial port open.{' '}
                <Link to="/serial-manager" className="text-[#0F3D2E] underline">
                  Connect Weighbridge
                </Link>
              </div>
            ) : latestParsedReading?.status === 'PARSED' ? (
              <div className="mt-1 flex flex-wrap items-baseline gap-3">
                <span className="font-mono text-3xl font-bold text-[#0F3D2E]">
                  {formatWeight(latestParsedReading.weightKg, displayUnit)} {displayUnit}
                </span>
                <span className="rounded bg-white px-2 py-0.5 text-xs font-semibold text-[#111827] border border-[#D7DEDA]">
                  {latestParsedReading.stability}
                </span>
              </div>
            ) : bytesReceived > 0 ? (
              <div className="mt-1 text-sm font-bold text-amber-900">
                RAW DATA RECEIVED – PROTOCOL NOT CONFIGURED
              </div>
            ) : (
              <div className="mt-1 text-sm font-medium text-[#4B5563]">
                Port open — waiting for incoming serial bytes from indicator...
              </div>
            )}
          </div>

          <div className="rounded-md border border-[#D7DEDA] bg-white p-3.5">
            <div className="text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
              Bytes / Packets
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-[#111827]">
              {bytesReceived.toLocaleString()} B / {packetsReceived.toLocaleString()}
            </div>
            <div className="mt-0.5 text-xs text-[#4B5563]">
              Pending buffer: {pendingBufferBytes} B
            </div>
          </div>

          <div className="rounded-md border border-[#D7DEDA] bg-white p-3.5">
            <div className="text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
              Active Framing
            </div>
            <div className="mt-1 font-mono text-sm font-bold text-[#111827]">
              {protocolConfig.delimiterMode}
            </div>
            <div className="mt-0.5 text-xs text-[#4B5563]">
              {activeConnection ? activeConnection.portName : 'Disconnected'}
            </div>
          </div>
        </div>

        {baudMismatchWarning && (
          <div role="alert" className="mt-4 flex items-start gap-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <strong>Possible Baud Rate or Parity Mismatch:</strong> Repeated non-ASCII / garbled bytes detected. Verify Baud Rate, Data Bits (7 vs 8), and Parity in Serial Device Manager.
            </div>
          </div>
        )}

        {saveStatus && (
          <div role="status" className="mt-3 rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-950">
            {saveStatus}
          </div>
        )}
      </div>

      {/* Mode Switcher: ASCII MODE vs HEX MODE vs SPLIT */}
      <div className="wg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Serial Display Mode">
            {[
              { id: 'SPLIT', label: 'Split View (ASCII + HEX)' },
              { id: 'ASCII', label: 'A. ASCII MODE' },
              { id: 'HEX', label: 'B. HEX MODE' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setDisplayMode(m.id)}
                aria-pressed={displayMode === m.id}
                className={`min-h-9 rounded-md border px-3.5 py-1.5 text-xs font-semibold ${
                  displayMode === m.id
                    ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white'
                    : 'border-[#D7DEDA] bg-white text-[#374151] hover:bg-[#F3F5F4]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#374151]">
            <input
              type="checkbox"
              checked={showControlMarkers}
              onChange={(e) => setShowControlMarkers(e.target.checked)}
              className="h-4 w-4 accent-[#0F3D2E]"
            />
            Show control byte markers (&lt;STX&gt;, &lt;CR&gt;, &lt;LF&gt;, &lt;ETX&gt;)
          </label>
        </div>

        <div className={`mt-4 grid gap-4 ${displayMode === 'SPLIT' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
          {/* A. ASCII MODE */}
          {(displayMode === 'SPLIT' || displayMode === 'ASCII') && (
            <section aria-labelledby="ascii-mode-heading">
              <div className="mb-2 flex items-center justify-between">
                <h2 id="ascii-mode-heading" className="text-sm font-bold text-[#0F3D2E]">
                  A. ASCII MODE
                </h2>
                <span className="text-xs text-[#4B5563]">Click a row to inspect in Parser</span>
              </div>
              <div className="h-72 overflow-auto rounded-md border border-[#D7DEDA] bg-[#0B1612] p-3 font-mono text-xs text-emerald-100">
                {visiblePackets.length === 0 ? (
                  <div className="text-emerald-300/60">
                    No serial packets received yet. Connect to a live COM / Web Serial port.
                  </div>
                ) : (
                  visiblePackets.map((pkt) => (
                    <button
                      key={`ascii-${pkt.id}`}
                      type="button"
                      onClick={() => setSelectedPacketId(pkt.id)}
                      className={`mb-1 flex w-full items-start justify-between gap-2 rounded px-2 py-1 text-left hover:bg-emerald-900/40 ${
                        inspectedPacket?.id === pkt.id ? 'bg-emerald-900/60 ring-1 ring-emerald-500' : ''
                      }`}
                    >
                      <span className="shrink-0 text-emerald-400/80">
                        [{new Date(pkt.timestampMs).toLocaleTimeString('en-IN', { hour12: false })}]
                      </span>
                      <span className="min-w-0 flex-1 break-all text-white">
                        {(showControlMarkers ? pkt.asciiAnnotated : pkt.ascii) || '<non-printable bytes>'}
                      </span>
                      <span className="shrink-0 text-xs text-emerald-300/70">{pkt.byteLength}B</span>
                    </button>
                  ))
                )}
              </div>
            </section>
          )}

          {/* B. HEX MODE */}
          {(displayMode === 'SPLIT' || displayMode === 'HEX') && (
            <section aria-labelledby="hex-mode-heading">
              <div className="mb-2 flex items-center justify-between">
                <h2 id="hex-mode-heading" className="text-sm font-bold text-[#0F3D2E]">
                  B. HEX MODE
                </h2>
                <span className="text-xs text-[#4B5563]">Raw bytes in hexadecimal</span>
              </div>
              <div className="h-72 overflow-auto rounded-md border border-[#D7DEDA] bg-[#111827] p-3 font-mono text-xs text-gray-100">
                {visiblePackets.length === 0 ? (
                  <div className="text-gray-400">
                    No raw hexadecimal bytes received yet.
                  </div>
                ) : (
                  visiblePackets.map((pkt) => (
                    <button
                      key={`hex-${pkt.id}`}
                      type="button"
                      onClick={() => setSelectedPacketId(pkt.id)}
                      className={`mb-1 flex w-full items-start justify-between gap-2 rounded px-2 py-1 text-left hover:bg-gray-800 ${
                        inspectedPacket?.id === pkt.id ? 'bg-gray-800 ring-1 ring-emerald-500' : ''
                      }`}
                    >
                      <span className="shrink-0 text-gray-400">
                        [{new Date(pkt.timestampMs).toLocaleTimeString('en-IN', { hour12: false })}]
                      </span>
                      <span className="min-w-0 flex-1 break-all text-emerald-300">{pkt.hex}</span>
                      <span className="shrink-0 text-xs text-gray-400">{pkt.byteLength}B</span>
                    </button>
                  ))
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Modular Protocol Parser Configurator */}
      <section className="wg-card p-5" aria-labelledby="parser-config-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sliders className="h-5 w-5 text-[#0F3D2E]" aria-hidden="true" />
            <div>
              <h2 id="parser-config-heading" className="text-base font-bold text-[#111827]">
                Modular Indicator Protocol Parser
              </h2>
              <p className="text-xs text-[#4B5563]">
                Configure framing and weight extraction rules ONLY after observing actual raw frames from the weighbridge indicator.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setDraftProto(DEFAULT_PROTOCOL_CONFIG);
              updateProtocolConfig(DEFAULT_PROTOCOL_CONFIG);
              setSaveStatus('Protocol reset to Unconfigured (Raw Inspection).');
              setTimeout(() => setSaveStatus(''), 3000);
            }}
            className="rounded border border-[#D7DEDA] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] hover:bg-[#F3F5F4]"
          >
            Reset to Unconfigured
          </button>
        </div>

        {/* Character Index Ruler for Inspected Frame */}
        {inspectedPacket && (
          <div className="mt-4 rounded-md border border-[#D7DEDA] bg-[#F3F5F4] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#374151]">
              <span>Inspected Frame ({formatTimestamp(inspectedPacket.timestampIso)}, {inspectedPacket.byteLength} bytes)</span>
              <span className="font-mono text-[#0F3D2E]">
                Preview Parse:{' '}
                {previewParse?.status === 'PARSED'
                  ? `${previewParse.weightKg} kg (${previewParse.stability})`
                  : previewParse?.message}
              </span>
            </div>
            <div className="mt-2 overflow-x-auto">
              <div className="inline-flex gap-1 font-mono text-xs">
                {Array.from(inspectedPacket.ascii).map((ch, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col items-center rounded border border-[#D7DEDA] bg-white px-1.5 py-1"
                  >
                    <span className="text-xs text-[#4B5563]">{idx}</span>
                    <span className="font-bold text-[#111827]">{ch === ' ' ? '␣' : ch}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-2 font-mono text-xs text-[#4B5563]">
              HEX: {inspectedPacket.hex}
            </div>
          </div>
        )}

        <form onSubmit={handleApplyProtocol} className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="proto-mode" className="block text-xs font-semibold text-[#374151]">
                Parser Mode
              </label>
              <select
                id="proto-mode"
                value={draftProto.mode}
                onChange={(e) => setDraftProto({ ...draftProto, mode: e.target.value })}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              >
                <option value="UNCONFIGURED">Unconfigured (Raw Only)</option>
                <option value="DELIMITER_TOKEN">Delimiter Tokens (CSV / Space)</option>
                <option value="REGEX">Custom Regex Pattern</option>
                <option value="FIXED_SLICE">Fixed-Width Character Slice</option>
              </select>
            </div>

            <div>
              <label htmlFor="proto-delimiter" className="block text-xs font-semibold text-[#374151]">
                Packet Delimiter
              </label>
              <select
                id="proto-delimiter"
                value={draftProto.delimiterMode}
                onChange={(e) => setDraftProto({ ...draftProto, delimiterMode: e.target.value })}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              >
                <option value={DELIMITER_MODES.CRLF}>CRLF (\r\n • 0D 0A)</option>
                <option value={DELIMITER_MODES.CR}>CR (\r • 0D)</option>
                <option value={DELIMITER_MODES.LF}>LF (\n • 0A)</option>
                <option value={DELIMITER_MODES.STX_ETX}>STX / ETX (02 ... 03)</option>
                <option value={DELIMITER_MODES.RAW_CHUNK}>Raw Chunks (No Delimiter)</option>
                <option value={DELIMITER_MODES.CUSTOM_HEX}>Custom Hex Delimiter</option>
              </select>
            </div>

            {draftProto.delimiterMode === DELIMITER_MODES.CUSTOM_HEX && (
              <div>
                <label htmlFor="proto-custom-hex" className="block text-xs font-semibold text-[#374151]">
                  Custom Delimiter Hex
                </label>
                <input
                  id="proto-custom-hex"
                  type="text"
                  value={draftProto.customDelimiterHex}
                  onChange={(e) => setDraftProto({ ...draftProto, customDelimiterHex: e.target.value })}
                  placeholder="e.g. 0D 0A"
                  className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
                />
              </div>
            )}

            <div>
              <label htmlFor="proto-unit" className="block text-xs font-semibold text-[#374151]">
                Default Unit (if omitted)
              </label>
              <select
                id="proto-unit"
                value={draftProto.defaultUnit}
                onChange={(e) => setDraftProto({ ...draftProto, defaultUnit: e.target.value })}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              >
                <option value="KG">KG</option>
                <option value="TON">TON</option>
                <option value="LB">LB</option>
              </select>
            </div>

            <div>
              <label htmlFor="proto-divisor" className="block text-xs font-semibold text-[#374151]">
                Decimal Divisor
              </label>
              <select
                id="proto-divisor"
                value={draftProto.decimalDivisor}
                onChange={(e) => setDraftProto({ ...draftProto, decimalDivisor: Number(e.target.value) })}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              >
                <option value={1}>1 (Direct Value)</option>
                <option value={10}>10 (1 implied decimal)</option>
                <option value={100}>100 (2 implied decimals)</option>
                <option value={1000}>1000 (3 implied decimals)</option>
              </select>
            </div>
          </div>

          {draftProto.mode === 'DELIMITER_TOKEN' && (
            <div className="grid gap-4 rounded-md border border-[#D7DEDA] bg-[#F9FAFB] p-4 sm:grid-cols-4">
              <div>
                <label htmlFor="tok-sep" className="block text-xs font-semibold text-[#374151]">
                  Field Separator
                </label>
                <input
                  id="tok-sep"
                  type="text"
                  value={draftProto.delimiterChar}
                  onChange={(e) => setDraftProto({ ...draftProto, delimiterChar: e.target.value })}
                  className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="tok-weight-idx" className="block text-xs font-semibold text-[#374151]">
                  Weight Token Index (0-based)
                </label>
                <input
                  id="tok-weight-idx"
                  type="number"
                  value={draftProto.weightTokenIndex}
                  onChange={(e) => setDraftProto({ ...draftProto, weightTokenIndex: Number(e.target.value) })}
                  className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="tok-stab-idx" className="block text-xs font-semibold text-[#374151]">
                  Stability Index (-1 none)
                </label>
                <input
                  id="tok-stab-idx"
                  type="number"
                  value={draftProto.stabilityTokenIndex}
                  onChange={(e) => setDraftProto({ ...draftProto, stabilityTokenIndex: Number(e.target.value) })}
                  className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="tok-unit-idx" className="block text-xs font-semibold text-[#374151]">
                  Unit Index (-1 none)
                </label>
                <input
                  id="tok-unit-idx"
                  type="number"
                  value={draftProto.unitTokenIndex}
                  onChange={(e) => setDraftProto({ ...draftProto, unitTokenIndex: Number(e.target.value) })}
                  className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>
          )}

          {draftProto.mode === 'REGEX' && (
            <div className="rounded-md border border-[#D7DEDA] bg-[#F9FAFB] p-4">
              <label htmlFor="proto-regex" className="block text-xs font-semibold text-[#374151]">
                Regex Pattern (use named groups <code>(?&lt;sign&gt;)</code>, <code>(?&lt;value&gt;)</code>, <code>(?&lt;unit&gt;)</code>, <code>(?&lt;stability&gt;)</code>)
              </label>
              <input
                id="proto-regex"
                type="text"
                value={draftProto.regexPattern}
                onChange={(e) => setDraftProto({ ...draftProto, regexPattern: e.target.value })}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
              />
            </div>
          )}

          {draftProto.mode === 'FIXED_SLICE' && (
            <div className="grid gap-4 rounded-md border border-[#D7DEDA] bg-[#F9FAFB] p-4 sm:grid-cols-5">
              <div>
                <label htmlFor="slice-start" className="block text-xs font-semibold text-[#374151]">
                  Weight Start Index
                </label>
                <input
                  id="slice-start"
                  type="number"
                  value={draftProto.sliceStart}
                  onChange={(e) => setDraftProto({ ...draftProto, sliceStart: Number(e.target.value) })}
                  className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="slice-len" className="block text-xs font-semibold text-[#374151]">
                  Length
                </label>
                <input
                  id="slice-len"
                  type="number"
                  value={draftProto.sliceLength}
                  onChange={(e) => setDraftProto({ ...draftProto, sliceLength: Number(e.target.value) })}
                  className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="slice-sign" className="block text-xs font-semibold text-[#374151]">
                  Sign Index (-1 none)
                </label>
                <input
                  id="slice-sign"
                  type="number"
                  value={draftProto.signIndex}
                  onChange={(e) => setDraftProto({ ...draftProto, signIndex: Number(e.target.value) })}
                  className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="slice-stab-start" className="block text-xs font-semibold text-[#374151]">
                  Stability Index (-1 none)
                </label>
                <input
                  id="slice-stab-start"
                  type="number"
                  value={draftProto.stabilityStart}
                  onChange={(e) => setDraftProto({ ...draftProto, stabilityStart: Number(e.target.value) })}
                  className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="slice-stab-len" className="block text-xs font-semibold text-[#374151]">
                  Stability Length
                </label>
                <input
                  id="slice-stab-len"
                  type="number"
                  value={draftProto.stabilityLength}
                  onChange={(e) => setDraftProto({ ...draftProto, stabilityLength: Number(e.target.value) })}
                  className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>
          )}

          {/* Reference Protocol Templates */}
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
              Reference Indicator Templates (Verify Against Observed Raw Data — Do Not Assume Blindly)
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {PROTOCOL_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl)}
                  className={`rounded-md border p-3 text-left text-xs transition-colors ${
                    draftProto.templateId === tpl.id
                      ? 'border-[#0F3D2E] bg-[#F2F8F5]'
                      : 'border-[#D7DEDA] bg-white hover:bg-[#F3F5F4]'
                  }`}
                >
                  <div className="font-semibold text-[#111827]">{tpl.name}</div>
                  <div className="mt-1 text-[#4B5563]">{tpl.note}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#0F3D2E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14532D]"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Apply &amp; Save Protocol Configuration
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
