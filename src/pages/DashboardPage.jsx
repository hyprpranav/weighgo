import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Cable,
  CheckCircle2,
  ClipboardPlus,
  HelpCircle,
  Waves,
} from 'lucide-react';
import { useSerial } from '../context/SerialContext';
import { calculateNetWeight, formatTimestamp, formatWeight } from '../utils/weightUtils';

function StabilityBadge({ stability }) {
  if (stability === 'STABLE') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-700 bg-emerald-50 px-3 py-1 text-xs font-bold tracking-wide text-[#0F3D2E]">
        <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
        STABLE
      </span>
    );
  }
  if (stability === 'UNSTABLE') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500 bg-amber-50 px-3 py-1 text-xs font-bold tracking-wide text-amber-900">
        <Waves className="h-4 w-4 text-amber-700" aria-hidden="true" />
        UNSTABLE
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#D7DEDA] bg-[#F3F5F4] px-3 py-1 text-xs font-bold tracking-wide text-[#4B5563]">
      <HelpCircle className="h-4 w-4 text-[#4B5563]" aria-hidden="true" />
      UNKNOWN
    </span>
  );
}

export default function DashboardPage() {
  const {
    activeConnection,
    disconnectDevice,
    bytesReceived,
    lastPacketAt,
    latestParsedReading,
    displayUnit,
    changeDisplayUnit,
    isSimulationMode,
    simulationReading,
    sessionGrossKg,
    sessionTareKg,
    captureLiveAsGross,
    captureLiveAsTare,
    clearSessionWeights,
  } = useSerial();

  const isHardwareParsed =
    !isSimulationMode &&
    Boolean(activeConnection) &&
    latestParsedReading?.status === 'PARSED' &&
    latestParsedReading.weightKg !== null;

  const isRawUnconfigured =
    !isSimulationMode &&
    Boolean(activeConnection) &&
    bytesReceived > 0 &&
    latestParsedReading?.status !== 'PARSED';

  const activeWeightKg = isSimulationMode
    ? simulationReading.weightKg
    : isHardwareParsed
    ? latestParsedReading.weightKg
    : null;

  const activeStability = isSimulationMode
    ? simulationReading.stability
    : isHardwareParsed
    ? latestParsedReading.stability
    : 'UNKNOWN';

  const displayGrossKg = isSimulationMode
    ? simulationReading.weightKg
    : sessionGrossKg ?? (isHardwareParsed ? latestParsedReading.weightKg : null);

  const displayTareKg = isSimulationMode ? 0 : sessionTareKg;
  const netResult =
    displayGrossKg !== null && displayTareKg !== null
      ? calculateNetWeight(displayGrossKg, displayTareKg)
      : { netKg: null };

  const communicationStatus = isSimulationMode
    ? 'Simulation Mode (Sample Data)'
    : !activeConnection
    ? 'Disconnected'
    : bytesReceived > 0
    ? isHardwareParsed
      ? 'Receiving & Decoding Live Frames'
      : 'Receiving Raw Bytes (Protocol Unconfigured)'
    : 'Port Open — Waiting for Data';

  return (
    <div className="mx-auto max-w-4xl space-y-6 py-2">
      {/* Minimal Status & Primary Action Strip */}
      <div className="wg-card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div>
          <h1 className="text-lg font-bold text-[#0F3D2E]">WEIGHGO Live Weighbridge</h1>
          <p className="text-xs text-[#4B5563]">
            {communicationStatus}
            {activeConnection ? ` • ${activeConnection.portName}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/serial-manager"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-[#0F3D2E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#14532D]"
          >
            <Cable className="h-4 w-4" aria-hidden="true" />
            {activeConnection ? 'Manage Connection' : 'Connect Weighbridge'}
          </Link>
          {activeConnection && (
            <button
              type="button"
              onClick={() => disconnectDevice()}
              className="inline-flex min-h-[40px] items-center rounded-md border border-[#D7DEDA] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F3F5F4]"
            >
              Disconnect
            </button>
          )}
        </div>
      </div>

      {/* Center Prominent Live Weight Display */}
      <section
        aria-label="Live Weight Display"
        className={`wg-card px-6 py-10 text-center sm:px-10 ${
          isSimulationMode ? 'border-amber-400 bg-amber-50/40' : 'bg-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-6 border-b border-[#E5E7EB]">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#4B5563]">
              {isSimulationMode ? 'Sample Weight (Simulation)' : 'Live Scale Reading'}
            </span>
            {isSimulationMode && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                SIMULATION
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <StabilityBadge stability={activeStability} />
            <div
              role="group"
              aria-label="Toggle KG or TON"
              className="inline-flex rounded border border-[#D7DEDA] bg-[#F3F5F4] p-0.5 text-xs font-bold"
            >
              {['KG', 'TON'].map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => changeDisplayUnit(u)}
                  aria-pressed={displayUnit === u}
                  className={`rounded px-2.5 py-1 ${
                    displayUnit === u
                      ? 'bg-[#0F3D2E] text-white'
                      : 'text-[#374151] hover:bg-white'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Main Numeric Weight */}
        <div className="my-8">
          <div className="font-mono text-6xl font-bold tracking-tight text-[#0F3D2E] sm:text-7xl">
            {activeWeightKg !== null ? formatWeight(activeWeightKg, displayUnit) : '---'}
            <span className="ml-3 text-2xl font-semibold text-[#4B5563] sm:text-3xl">
              {displayUnit}
            </span>
          </div>

          {!isSimulationMode && !activeConnection && (
            <p className="mt-4 text-sm text-[#4B5563]">
              Hardware disconnected. Open{' '}
              <Link to="/serial-manager" className="font-semibold text-[#0F3D2E] underline">
                Serial Device Manager
              </Link>{' '}
              to connect the existing weighbridge indicator.
            </p>
          )}

          {isRawUnconfigured && (
            <div className="mx-auto mt-5 max-w-lg rounded-md border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-950">
              RAW DATA RECEIVED – PROTOCOL NOT CONFIGURED
              <div className="mt-1 text-xs font-normal">
                {bytesReceived} bytes received. Open{' '}
                <Link to="/live-monitor" className="font-semibold underline">
                  Live Weight Monitor
                </Link>{' '}
                to inspect raw ASCII/HEX frames and configure the parser.
              </div>
            </div>
          )}
        </div>

        {/* Gross / Tare / Net Summary Strip */}
        <div className="grid gap-4 border-t border-[#E5E7EB] pt-6 text-left sm:grid-cols-3">
          <div className="rounded-md border border-[#E5E7EB] bg-[#F9FAFB] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-[#4B5563]">Gross Weight</span>
              {!isSimulationMode && (
                <button
                  type="button"
                  onClick={captureLiveAsGross}
                  disabled={!isHardwareParsed}
                  className="text-xs font-semibold text-[#0F3D2E] hover:underline disabled:opacity-40"
                >
                  Capture
                </button>
              )}
            </div>
            <div className="mt-1.5 font-mono text-xl font-bold text-[#111827]">
              {displayGrossKg !== null ? `${formatWeight(displayGrossKg, displayUnit)} ${displayUnit}` : '--'}
            </div>
          </div>

          <div className="rounded-md border border-[#E5E7EB] bg-[#F9FAFB] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-[#4B5563]">Tare Weight</span>
              {!isSimulationMode && (
                <button
                  type="button"
                  onClick={captureLiveAsTare}
                  disabled={!isHardwareParsed}
                  className="text-xs font-semibold text-[#0F3D2E] hover:underline disabled:opacity-40"
                >
                  Capture
                </button>
              )}
            </div>
            <div className="mt-1.5 font-mono text-xl font-bold text-[#111827]">
              {displayTareKg !== null ? `${formatWeight(displayTareKg, displayUnit)} ${displayUnit}` : '--'}
            </div>
          </div>

          <div className="rounded-md border border-[#E5E7EB] bg-[#F2F8F5] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-[#0F3D2E]">Net Weight</span>
              {(sessionGrossKg !== null || sessionTareKg !== null) && (
                <button
                  type="button"
                  onClick={clearSessionWeights}
                  className="text-xs font-semibold text-[#4B5563] hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="mt-1.5 font-mono text-xl font-bold text-[#0F3D2E]">
              {netResult.netKg !== null ? `${formatWeight(netResult.netKg, displayUnit)} ${displayUnit}` : '--'}
            </div>
          </div>
        </div>

        {/* Minimal Footer Line */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-4 text-xs text-[#4B5563]">
          <span>
            Last Received:{' '}
            <strong className="font-mono text-[#111827]">
              {isSimulationMode
                ? formatTimestamp(simulationReading.timestampIso)
                : formatTimestamp(lastPacketAt)}
            </strong>
          </span>

          <Link
            to="/tickets"
            className="inline-flex items-center gap-1.5 font-semibold text-[#0F3D2E] hover:underline"
          >
            <ClipboardPlus className="h-4 w-4" aria-hidden="true" />
            Proceed to Ticket Management
          </Link>
        </div>
      </section>
    </div>
  );
}
