import React, { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSerial } from '../context/SerialContext';
import { fetchWeightReadings } from '../services/firestoreService';
import { formatTimestamp, formatWeight } from '../utils/weightUtils';

export default function WeightHistoryPage() {
  const { user, isFirebaseConfigured } = useAuth();
  const {
    activeConnection,
    latestParsedReading,
    displayUnit,
    isSimulationMode,
    recordedReadings,
    recordHardwareReading,
  } = useSerial();

  const [cloudReadings, setCloudReadings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [stabilityFilter, setStabilityFilter] = useState('ALL');
  const [statusMsg, setStatusMsg] = useState('');

  const loadHistory = async () => {
    if (!user || !isFirebaseConfigured) return;
    setLoading(true);
    setStatusMsg('');
    try {
      const list = await fetchWeightReadings(user, 150);
      setCloudReadings(list);
    } catch (err) {
      setStatusMsg(`Cloud history note: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleSaveCurrentReading = async () => {
    if (isSimulationMode || !activeConnection || latestParsedReading?.status !== 'PARSED') {
      return;
    }
    setStatusMsg('');
    try {
      await recordHardwareReading({
        weightKg: latestParsedReading.weightKg,
        rawValue: latestParsedReading.rawNumericValue,
        unit: latestParsedReading.unit,
        stability: latestParsedReading.stability,
        weightType: latestParsedReading.weightType,
        deviceId: `${activeConnection.portName} (${activeConnection.deviceLabel || 'Serial'})`.slice(0, 120),
        portName: activeConnection.portName,
        transport: activeConnection.transport,
        protocolName: latestParsedReading.protocolName,
        rawAscii: latestParsedReading.rawAscii,
        rawHex: latestParsedReading.rawHex,
        isSimulation: false,
      });
      setStatusMsg(
        user
          ? 'Hardware weight reading recorded locally and synced to Firestore.'
          : 'Hardware weight reading recorded in local session log.'
      );
    } catch (err) {
      setStatusMsg(`Save error: ${err.message}`);
    }
  };

  const mergedReadings = useMemo(() => {
    // Combine local recorded readings + fetched Firestore readings without obvious duplicates
    const combined = [...recordedReadings];
    const seenKeys = new Set(
      recordedReadings.map((r) => `${r.deviceId}|${r.weightKg}|${String(r.recordedAt).slice(0, 19)}`)
    );
    for (const c of cloudReadings) {
      const ts = typeof c.recordedAt?.toDate === 'function' ? c.recordedAt.toDate().toISOString() : String(c.recordedAt || '');
      const key = `${c.deviceId}|${c.weightKg}|${ts.slice(0, 19)}`;
      if (!seenKeys.has(key)) {
        combined.push({ ...c, syncedToCloud: true });
      }
    }
    return combined;
  }, [recordedReadings, cloudReadings]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return mergedReadings.filter((r) => {
      if (stabilityFilter !== 'ALL' && r.stability !== stabilityFilter) return false;
      if (!q) return true;
      return (
        String(r.deviceId || '').toLowerCase().includes(q) ||
        String(r.protocolName || '').toLowerCase().includes(q) ||
        String(r.rawAscii || '').toLowerCase().includes(q)
      );
    });
  }, [mergedReadings, searchTerm, stabilityFilter]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="wg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#0F3D2E]">HARDWARE WEIGHT HISTORY</h1>
            <p className="mt-1 text-sm text-[#4B5563]">
              Captured hardware sensor readings with date, timestamp, port/device, and stability.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleSaveCurrentReading}
              disabled={
                isSimulationMode ||
                !activeConnection ||
                latestParsedReading?.status !== 'PARSED'
              }
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#0F3D2E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#14532D] disabled:opacity-50"
            >
              <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
              Log Current Live Reading
            </button>
            <button
              type="button"
              onClick={loadHistory}
              disabled={!user || loading}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F3F5F4] disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Sync Cloud History
            </button>
          </div>
        </div>

        <search className="mt-4 border-t border-[#E5E7EB] pt-4">
          <form onSubmit={(e) => e.preventDefault()} className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="hist-search" className="block text-xs font-semibold text-[#374151]">
                Search Device / Protocol / Raw Frame
              </label>
              <input
                id="hist-search"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter by device ID, COM port, or ASCII frame..."
                className="mt-1 block w-full min-h-[40px] rounded-md border border-[#D7DEDA] bg-white px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="hist-stability" className="block text-xs font-semibold text-[#374151]">
                Stability Filter
              </label>
              <select
                id="hist-stability"
                value={stabilityFilter}
                onChange={(e) => setStabilityFilter(e.target.value)}
                className="mt-1 block w-full min-h-[40px] rounded-md border border-[#D7DEDA] bg-white px-3 py-1.5 text-sm"
              >
                <option value="ALL">All Stability States</option>
                <option value="STABLE">STABLE</option>
                <option value="UNSTABLE">UNSTABLE</option>
                <option value="UNKNOWN">UNKNOWN</option>
              </select>
            </div>
          </form>
        </search>

        {statusMsg && (
          <div role="status" className="mt-3 rounded border border-[#D7DEDA] bg-[#F2F8F5] px-3 py-2 text-xs font-medium text-[#0F3D2E]">
            {statusMsg}
          </div>
        )}
      </div>

      <div className="wg-table-wrapper" tabIndex={0} role="region" aria-label="Hardware Weight History Table">
        <table className="wg-table wg-responsive">
          <caption>Recorded Hardware Weight Readings ({filtered.length})</caption>
          <thead>
            <tr>
              <th scope="col">Date &amp; Time</th>
              <th scope="col">Weight ({displayUnit})</th>
              <th scope="col">Stability</th>
              <th scope="col">Port / Device</th>
              <th scope="col">Transport</th>
              <th scope="col">Raw ASCII Frame</th>
            </tr>
          </thead>
          <tbody>
            {loading && filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-[#4B5563]">
                  Loading hardware readings...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-[#4B5563]">
                  No hardware weight readings recorded yet. Readings from connected ports appear here automatically.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id}>
                  <th scope="row" className="font-mono text-xs text-[#111827]">
                    {formatTimestamp(item.recordedAt)}
                  </th>
                  <td data-label={`Weight (${displayUnit})`} className="font-mono font-bold text-[#0F3D2E]">
                    {formatWeight(item.weightKg, displayUnit)} {displayUnit}
                  </td>
                  <td data-label="Stability">
                    <span className="rounded bg-[#F3F5F4] px-2 py-0.5 text-xs font-semibold text-[#111827]">
                      {item.stability}
                    </span>
                  </td>
                  <td data-label="Port / Device" className="text-xs">{item.deviceId}</td>
                  <td data-label="Transport" className="font-mono text-xs">{item.transport}</td>
                  <td data-label="Raw ASCII Frame" className="font-mono text-xs text-[#4B5563]">
                    {item.rawAscii || '--'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
