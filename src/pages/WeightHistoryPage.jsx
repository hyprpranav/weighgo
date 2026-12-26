import React, { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSerial } from '../context/SerialContext';
import { fetchWeightReadings, saveWeightReading } from '../services/firestoreService';
import { formatTimestamp, formatWeight } from '../utils/weightUtils';

export default function WeightHistoryPage() {
  const { user, isFirebaseConfigured } = useAuth();
  const { activeConnection, latestParsedReading, displayUnit, isSimulationMode } = useSerial();

  const [readings, setReadings] = useState([]);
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
      setReadings(list);
    } catch (err) {
      setStatusMsg(`Failed to fetch weight history: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleSaveCurrentReading = async () => {
    if (!user || isSimulationMode || !activeConnection || latestParsedReading?.status !== 'PARSED') {
      return;
    }
    setStatusMsg('');
    try {
      const saved = await saveWeightReading(user, {
        weightKg: latestParsedReading.weightKg,
        rawValue: latestParsedReading.rawNumericValue,
        unit: latestParsedReading.unit,
        stability: latestParsedReading.stability,
        weightType: latestParsedReading.weightType,
        deviceId: activeConnection.deviceLabel || activeConnection.portName,
        transport: activeConnection.transport,
        protocolName: latestParsedReading.protocolName,
        rawAscii: latestParsedReading.rawAscii,
        rawHex: latestParsedReading.rawHex,
        isSimulation: false,
      });
      setReadings((prev) => [saved, ...prev]);
      setStatusMsg('Hardware reading saved to Firestore weight_readings.');
    } catch (err) {
      setStatusMsg(`Save error: ${err.message}`);
    }
  };

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return readings.filter((r) => {
      if (stabilityFilter !== 'ALL' && r.stability !== stabilityFilter) return false;
      if (!q) return true;
      return (
        String(r.deviceId || '').toLowerCase().includes(q) ||
        String(r.protocolName || '').toLowerCase().includes(q) ||
        String(r.rawAscii || '').toLowerCase().includes(q)
      );
    });
  }, [readings, searchTerm, stabilityFilter]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="wg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#0F3D2E]">HARDWARE WEIGHT HISTORY</h1>
            <p className="mt-1 text-sm text-[#4B5563]">
              Saved hardware measurements from Firestore <code>weight_readings</code>. Raw incoming byte streams are NOT stored byte-by-byte; only confirmed or manually captured readings appear here. Simulation readings are never recorded.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleSaveCurrentReading}
              disabled={
                !user ||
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
              Refresh
            </button>
          </div>
        </div>

        {/* Search & Filter Bar */}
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
              <th scope="col">Timestamp</th>
              <th scope="col">Weight ({displayUnit})</th>
              <th scope="col">Stability</th>
              <th scope="col">Device ID</th>
              <th scope="col">Transport</th>
              <th scope="col">Raw ASCII Frame</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-[#4B5563]">
                  Loading hardware readings...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-[#4B5563]">
                  {user
                    ? 'No hardware weight readings stored yet.'
                    : 'Sign in on the Operator Login page to access cloud weight history.'}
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
                  <td data-label="Device ID" className="text-xs">{item.deviceId}</td>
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
