import React, { useEffect, useMemo, useState } from 'react';
import { Activity, ClipboardList, Download, FileJson, Printer, RefreshCw, Scale } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSerial } from '../context/SerialContext';
import {
  fetchDeviceLogs,
  fetchWeightReadings,
  fetchWeighbridgeTickets,
} from '../services/firestoreService';
import { formatTimestamp, formatWeight } from '../utils/weightUtils';

function splitDateAndTime(ts) {
  if (!ts) return { date: '', time: '', iso: '' };
  const d = typeof ts?.toDate === 'function' ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return { date: '', time: '', iso: String(ts) };
  return {
    date: d.toLocaleDateString('en-CA'), // YYYY-MM-DD
    time: d.toLocaleTimeString('en-IN', { hour12: false }),
    iso: d.toISOString(),
  };
}

function escapeCsvCell(val) {
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const { user, isFirebaseConfigured } = useAuth();
  const { displayUnit, deviceLogs, recordedReadings } = useSerial();

  const [tickets, setTickets] = useState([]);
  const [cloudLogs, setCloudLogs] = useState([]);
  const [cloudReadings, setCloudReadings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('ACTIVITIES'); // 'ACTIVITIES' | 'READINGS' | 'TICKETS'
  const [searchFilter, setSearchFilter] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadAllExportData = async () => {
    if (!user || !isFirebaseConfigured) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const [tList, lList, rList] = await Promise.all([
        fetchWeighbridgeTickets(user, 200),
        fetchDeviceLogs(user, 250),
        fetchWeightReadings(user, 250),
      ]);
      setTickets(tList);
      setCloudLogs(lList);
      setCloudReadings(rList);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllExportData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const allActivities = useMemo(() => {
    const merged = [...deviceLogs];
    const seen = new Set(
      deviceLogs.map((l) => `${l.eventType}|${l.portName}|${String(l.createdAt).slice(0, 19)}`)
    );
    for (const c of cloudLogs) {
      const { iso } = splitDateAndTime(c.createdAt);
      const key = `${c.eventType}|${c.portName}|${iso.slice(0, 19)}`;
      if (!seen.has(key)) merged.push(c);
    }
    return merged;
  }, [deviceLogs, cloudLogs]);

  const allReadings = useMemo(() => {
    const merged = [...recordedReadings];
    const seen = new Set(
      recordedReadings.map((r) => `${r.deviceId}|${r.weightKg}|${String(r.recordedAt).slice(0, 19)}`)
    );
    for (const c of cloudReadings) {
      const { iso } = splitDateAndTime(c.recordedAt);
      const key = `${c.deviceId}|${c.weightKg}|${iso.slice(0, 19)}`;
      if (!seen.has(key)) merged.push(c);
    }
    return merged;
  }, [recordedReadings, cloudReadings]);

  const confirmedTickets = useMemo(() => {
    return tickets.filter((t) => t.status !== 'VOIDED');
  }, [tickets]);

  const filteredActivities = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return allActivities;
    return allActivities.filter(
      (a) =>
        String(a.eventType || '').toLowerCase().includes(q) ||
        String(a.portName || '').toLowerCase().includes(q) ||
        String(a.message || '').toLowerCase().includes(q)
    );
  }, [allActivities, searchFilter]);

  const filteredReadings = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return allReadings;
    return allReadings.filter(
      (r) =>
        String(r.deviceId || '').toLowerCase().includes(q) ||
        String(r.rawAscii || '').toLowerCase().includes(q) ||
        String(r.stability || '').toLowerCase().includes(q)
    );
  }, [allReadings, searchFilter]);

  const filteredTickets = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return confirmedTickets;
    return confirmedTickets.filter(
      (t) =>
        String(t.materialType || '').toLowerCase().includes(q) ||
        String(t.vehicleNumber || '').toLowerCase().includes(q) ||
        String(t.ticketNumber || '').toLowerCase().includes(q) ||
        String(t.buyer || '').toLowerCase().includes(q)
    );
  }, [confirmedTickets, searchFilter]);

  const exportActivitiesCsv = () => {
    const header = [
      'Date',
      'Time',
      'TimestampISO',
      'EventType',
      'Level',
      'Transport',
      'ConnectedPort',
      'AvailablePortsSnapshot',
      'DeviceId',
      'ErrorCode',
      'Details',
    ].join(',');
    const rows = filteredActivities.map((a) => {
      const { date, time, iso } = splitDateAndTime(a.createdAt);
      const avail = Array.isArray(a.availablePorts) ? a.availablePorts.join(' | ') : '';
      return [
        date,
        time,
        iso,
        a.eventType,
        a.level,
        a.transport,
        a.portName || '',
        avail,
        a.deviceId || '',
        a.errorCode || '',
        a.message || '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    triggerDownload(
      `weighgo-activities-behaviour-${new Date().toISOString().slice(0, 10)}.csv`,
      [header, ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const exportActivitiesJson = () => {
    const rows = filteredActivities.map((a) => {
      const { date, time, iso } = splitDateAndTime(a.createdAt);
      return { ...a, date, time, timestampIso: iso };
    });
    triggerDownload(
      `weighgo-activities-behaviour-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(rows, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const exportReadingsCsv = () => {
    const header = [
      'Date',
      'Time',
      'TimestampISO',
      'PortOrDevice',
      'Transport',
      'WeightKG',
      'WeightTON',
      'Unit',
      'Stability',
      'WeightType',
      'ProtocolName',
      'RawASCII',
      'RawHEX',
    ].join(',');
    const rows = filteredReadings.map((r) => {
      const { date, time, iso } = splitDateAndTime(r.recordedAt);
      const ton = Number.isFinite(Number(r.weightKg)) ? (Number(r.weightKg) / 1000).toFixed(3) : '';
      return [
        date,
        time,
        iso,
        r.deviceId || '',
        r.transport || '',
        r.weightKg ?? '',
        ton,
        r.unit || 'KG',
        r.stability || 'UNKNOWN',
        r.weightType || 'UNKNOWN',
        r.protocolName || '',
        r.rawAscii || '',
        r.rawHex || '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    triggerDownload(
      `weighgo-sensor-readings-${new Date().toISOString().slice(0, 10)}.csv`,
      [header, ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const exportReadingsJson = () => {
    const rows = filteredReadings.map((r) => {
      const { date, time, iso } = splitDateAndTime(r.recordedAt);
      return { ...r, date, time, timestampIso: iso };
    });
    triggerDownload(
      `weighgo-sensor-readings-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(rows, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const exportTicketsCsv = () => {
    const header = [
      'Date',
      'Time',
      'TicketNumber',
      'VehicleNumber',
      'MaterialType',
      'Buyer',
      'Supplier',
      'GrossWeightKg',
      'GrossSource',
      'TareWeightKg',
      'TareSource',
      'NetWeightKg',
      'HardwareVerified',
    ].join(',');
    const rows = filteredTickets.map((t) => {
      const { date, time } = splitDateAndTime(t.ticketTimestamp || t.createdAt);
      return [
        date,
        time,
        t.ticketNumber,
        t.vehicleNumber,
        t.materialType,
        t.buyer || '',
        t.supplier || '',
        t.grossWeightKg,
        t.grossSource,
        t.tareWeightKg,
        t.tareSource,
        t.netWeightKg,
        t.isHardwareVerified ? 'YES' : 'NO',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    triggerDownload(
      `weighgo-tickets-${new Date().toISOString().slice(0, 10)}.csv`,
      [header, ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const exportFullBundleJson = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      system: 'WEIGHGO – Smart Weighbridge Communication & Monitoring System',
      counts: {
        activities: filteredActivities.length,
        sensorReadings: filteredReadings.length,
        confirmedTickets: filteredTickets.length,
      },
      activitiesAndBehaviour: filteredActivities.map((a) => ({
        ...splitDateAndTime(a.createdAt),
        ...a,
      })),
      sensorReadings: filteredReadings.map((r) => ({
        ...splitDateAndTime(r.recordedAt),
        ...r,
      })),
      confirmedTickets: filteredTickets.map((t) => ({
        ...splitDateAndTime(t.ticketTimestamp || t.createdAt),
        ...t,
      })),
    };
    triggerDownload(
      `weighgo-full-audit-export-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(bundle, null, 2),
      'application/json;charset=utf-8'
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="no-print wg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#0F3D2E]">REPORTS &amp; DATA EXPORT</h1>
            <p className="mt-0.5 text-xs text-[#4B5563]">
              Export recorded site activities, port connection behaviour, sensor readings, and tickets with full date and timestamps.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportFullBundleJson}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#0F3D2E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#14532D]"
            >
              <FileJson className="h-4 w-4" aria-hidden="true" />
              Export Full Audit Bundle (JSON)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#D7DEDA] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F3F5F4]"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print View
            </button>
            <button
              type="button"
              onClick={loadAllExportData}
              disabled={!user || loading}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F3F5F4] disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Sync Cloud
            </button>
          </div>
        </div>

        <search className="mt-4 border-t border-[#E5E7EB] pt-4">
          <form onSubmit={(e) => e.preventDefault()} className="max-w-md">
            <label htmlFor="rep-filter" className="block text-xs font-semibold text-[#374151]">
              Search Activities, Ports, Sensor Readings, or Tickets
            </label>
            <input
              id="rep-filter"
              type="search"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter by COM port, event type, vehicle, or material..."
              className="mt-1 block w-full min-h-[38px] rounded-md border border-[#D7DEDA] bg-white px-3 py-1.5 text-sm"
            />
          </form>
        </search>

        {errorMsg && (
          <div role="alert" className="mt-3 rounded border border-red-300 bg-red-50 p-3 text-xs text-red-900">
            {errorMsg}
          </div>
        )}
      </div>

      {/* 3 Dedicated Export Cards */}
      <div className="no-print grid gap-4 md:grid-cols-3">
        <section className="wg-card p-4" aria-labelledby="exp-act-heading">
          <div className="flex items-center justify-between">
            <h2 id="exp-act-heading" className="text-sm font-bold text-[#111827]">
              Activities &amp; Port Behaviour
            </h2>
            <Activity className="h-4 w-4 text-[#0F3D2E]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#0F3D2E]">
            {filteredActivities.length}
          </div>
          <p className="mt-0.5 text-xs text-[#4B5563]">
            Site opens, scans, available ports &amp; connects
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={exportActivitiesCsv}
              disabled={filteredActivities.length === 0}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-[#0F3D2E] bg-[#F2F8F5] px-2.5 py-1.5 text-xs font-semibold text-[#0F3D2E] hover:bg-[#E6F2EC] disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              CSV
            </button>
            <button
              type="button"
              onClick={exportActivitiesJson}
              disabled={filteredActivities.length === 0}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-[#D7DEDA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F3F5F4] disabled:opacity-45"
            >
              <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
              JSON
            </button>
          </div>
        </section>

        <section className="wg-card p-4" aria-labelledby="exp-read-heading">
          <div className="flex items-center justify-between">
            <h2 id="exp-read-heading" className="text-sm font-bold text-[#111827]">
              Sensor Weight Readings
            </h2>
            <Scale className="h-4 w-4 text-[#0F3D2E]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#0F3D2E]">
            {filteredReadings.length}
          </div>
          <p className="mt-0.5 text-xs text-[#4B5563]">
            Hardware readings, raw ASCII/HEX &amp; timestamps
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={exportReadingsCsv}
              disabled={filteredReadings.length === 0}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-[#0F3D2E] bg-[#F2F8F5] px-2.5 py-1.5 text-xs font-semibold text-[#0F3D2E] hover:bg-[#E6F2EC] disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              CSV
            </button>
            <button
              type="button"
              onClick={exportReadingsJson}
              disabled={filteredReadings.length === 0}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-[#D7DEDA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F3F5F4] disabled:opacity-45"
            >
              <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
              JSON
            </button>
          </div>
        </section>

        <section className="wg-card p-4" aria-labelledby="exp-tkt-heading">
          <div className="flex items-center justify-between">
            <h2 id="exp-tkt-heading" className="text-sm font-bold text-[#111827]">
              Confirmed Tickets
            </h2>
            <ClipboardList className="h-4 w-4 text-[#0F3D2E]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[#0F3D2E]">
            {filteredTickets.length}
          </div>
          <p className="mt-0.5 text-xs text-[#4B5563]">
            Gross, Tare &amp; Net weighbridge slips
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={exportTicketsCsv}
              disabled={filteredTickets.length === 0}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-[#0F3D2E] bg-[#F2F8F5] px-2.5 py-1.5 text-xs font-semibold text-[#0F3D2E] hover:bg-[#E6F2EC] disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              CSV
            </button>
          </div>
        </section>
      </div>

      {/* Tabbed Inspection Preview */}
      <div className="no-print flex flex-wrap gap-2">
        {[
          { id: 'ACTIVITIES', label: `Activities & Behaviour (${filteredActivities.length})` },
          { id: 'READINGS', label: `Sensor Readings (${filteredReadings.length})` },
          { id: 'TICKETS', label: `Confirmed Tickets (${filteredTickets.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            aria-pressed={activeTab === tab.id}
            className={`min-h-[38px] rounded-md border px-3.5 py-1.5 text-xs font-semibold ${
              activeTab === tab.id
                ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white'
                : 'border-[#D7DEDA] bg-white text-[#374151] hover:bg-[#F3F5F4]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'ACTIVITIES' && (
        <div className="print-only-area wg-table-wrapper" tabIndex={0} role="region" aria-label="Activities Export Preview">
          <table className="wg-table wg-responsive">
            <caption>Activities &amp; Port Behaviour ({filteredActivities.length})</caption>
            <thead>
              <tr>
                <th scope="col">Date &amp; Time</th>
                <th scope="col">Event</th>
                <th scope="col">Port / Transport</th>
                <th scope="col">Available Ports Snapshot</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {filteredActivities.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#4B5563]">
                    No recorded activities yet.
                  </td>
                </tr>
              ) : (
                filteredActivities.slice(0, 120).map((a) => (
                  <tr key={a.id}>
                    <th scope="row" className="font-mono text-xs">{formatTimestamp(a.createdAt)}</th>
                    <td data-label="Event" className="font-mono text-xs font-semibold">{a.eventType}</td>
                    <td data-label="Port / Transport" className="font-mono text-xs">{a.portName || a.transport}</td>
                    <td data-label="Available Ports" className="font-mono text-xs text-[#4B5563]">
                      {Array.isArray(a.availablePorts) && a.availablePorts.length > 0
                        ? a.availablePorts.join(', ')
                        : '--'}
                    </td>
                    <td data-label="Details" className="text-xs text-[#374151]">{a.message}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'READINGS' && (
        <div className="print-only-area wg-table-wrapper" tabIndex={0} role="region" aria-label="Sensor Readings Export Preview">
          <table className="wg-table wg-responsive">
            <caption>Recorded Sensor Readings ({filteredReadings.length})</caption>
            <thead>
              <tr>
                <th scope="col">Date &amp; Time</th>
                <th scope="col">Port / Device</th>
                <th scope="col">Weight ({displayUnit})</th>
                <th scope="col">Stability</th>
                <th scope="col">Raw ASCII</th>
              </tr>
            </thead>
            <tbody>
              {filteredReadings.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#4B5563]">
                    No hardware sensor readings captured yet.
                  </td>
                </tr>
              ) : (
                filteredReadings.slice(0, 120).map((r) => (
                  <tr key={r.id}>
                    <th scope="row" className="font-mono text-xs">{formatTimestamp(r.recordedAt)}</th>
                    <td data-label="Port / Device" className="text-xs">{r.deviceId}</td>
                    <td data-label={`Weight (${displayUnit})`} className="font-mono font-bold text-[#0F3D2E]">
                      {formatWeight(r.weightKg, displayUnit)} {displayUnit}
                    </td>
                    <td data-label="Stability" className="text-xs font-semibold">{r.stability}</td>
                    <td data-label="Raw ASCII" className="font-mono text-xs text-[#4B5563]">{r.rawAscii || '--'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'TICKETS' && (
        <div className="print-only-area wg-table-wrapper" tabIndex={0} role="region" aria-label="Confirmed Tickets Export Preview">
          <table className="wg-table wg-responsive">
            <caption>Confirmed Weighbridge Tickets ({filteredTickets.length})</caption>
            <thead>
              <tr>
                <th scope="col">Ticket #</th>
                <th scope="col">Date &amp; Time</th>
                <th scope="col">Vehicle</th>
                <th scope="col">Material</th>
                <th scope="col">Net ({displayUnit})</th>
                <th scope="col">Origin</th>
              </tr>
            </thead>
            <tbody>
              {filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-[#4B5563]">
                    No confirmed tickets recorded yet.
                  </td>
                </tr>
              ) : (
                filteredTickets.map((t) => (
                  <tr key={t.id}>
                    <th scope="row" className="font-mono text-[#0F3D2E]">{t.ticketNumber}</th>
                    <td data-label="Date & Time" className="font-mono text-xs">
                      {formatTimestamp(t.ticketTimestamp || t.createdAt)}
                    </td>
                    <td data-label="Vehicle" className="font-mono font-semibold">{t.vehicleNumber}</td>
                    <td data-label="Material">{t.materialType}</td>
                    <td data-label={`Net (${displayUnit})`} className="font-mono font-bold text-[#0F3D2E]">
                      {formatWeight(t.netWeightKg, displayUnit)}
                    </td>
                    <td data-label="Origin" className="text-xs font-semibold">
                      {t.isHardwareVerified ? 'HARDWARE_LIVE' : 'INCLUDES_MANUAL'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
