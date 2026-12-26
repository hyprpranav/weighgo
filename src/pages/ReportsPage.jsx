import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSerial } from '../context/SerialContext';
import { fetchWeighbridgeTickets } from '../services/firestoreService';
import { formatTimestamp, formatWeight } from '../utils/weightUtils';

export default function ReportsPage() {
  const { user, isFirebaseConfigured } = useAuth();
  const { displayUnit } = useSerial();

  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [materialFilter, setMaterialFilter] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadReportData = async () => {
    if (!user || !isFirebaseConfigured) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const list = await fetchWeighbridgeTickets(user, 200);
      setTickets(list);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReportData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const confirmedTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (t.status === 'VOIDED') return false;
      if (!materialFilter.trim()) return true;
      const q = materialFilter.trim().toLowerCase();
      return (
        String(t.materialType || '').toLowerCase().includes(q) ||
        String(t.vehicleNumber || '').toLowerCase().includes(q) ||
        String(t.buyer || '').toLowerCase().includes(q) ||
        String(t.supplier || '').toLowerCase().includes(q)
      );
    });
  }, [tickets, materialFilter]);

  const summary = useMemo(() => {
    let totalNetKg = 0;
    let totalGrossKg = 0;
    let hardwareVerifiedCount = 0;
    for (const t of confirmedTickets) {
      totalNetKg += Number(t.netWeightKg) || 0;
      totalGrossKg += Number(t.grossWeightKg) || 0;
      if (t.isHardwareVerified) hardwareVerifiedCount += 1;
    }
    return {
      count: confirmedTickets.length,
      totalNetKg,
      totalGrossKg,
      hardwareVerifiedCount,
      manualIncludedCount: confirmedTickets.length - hardwareVerifiedCount,
    };
  }, [confirmedTickets]);

  const handleExportCsv = () => {
    if (confirmedTickets.length === 0) return;
    const header = [
      'TicketNumber',
      'DateTime',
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
    const rows = confirmedTickets.map((t) =>
      [
        t.ticketNumber,
        t.ticketTimestamp || '',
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
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weighgo-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="no-print wg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#0F3D2E]">WEIGHBRIDGE REPORTS</h1>
            <p className="mt-1 text-sm text-[#4B5563]">
              Summary and CSV/print exports of confirmed weighbridge tickets (simulated readings are strictly excluded).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={confirmedTickets.length === 0}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#0F3D2E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#14532D] disabled:opacity-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={confirmedTickets.length === 0}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#D7DEDA] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F3F5F4] disabled:opacity-50"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print Report
            </button>
            <button
              type="button"
              onClick={loadReportData}
              disabled={!user || loading}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F3F5F4] disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>

        <search className="mt-4 border-t border-[#E5E7EB] pt-4">
          <form onSubmit={(e) => e.preventDefault()} className="max-w-md">
            <label htmlFor="rep-filter" className="block text-xs font-semibold text-[#374151]">
              Filter by Vehicle, Material, Buyer, or Supplier
            </label>
            <input
              id="rep-filter"
              type="search"
              value={materialFilter}
              onChange={(e) => setMaterialFilter(e.target.value)}
              placeholder="Search confirmed tickets..."
              className="mt-1 block w-full min-h-[40px] rounded-md border border-[#D7DEDA] bg-white px-3 py-1.5 text-sm"
            />
          </form>
        </search>

        {errorMsg && (
          <div role="alert" className="mt-3 rounded border border-red-300 bg-red-50 p-3 text-xs text-red-900">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Summary Metrics */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="wg-card p-4">
          <div className="text-xs font-semibold uppercase text-[#4B5563]">Confirmed Tickets</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#0F3D2E]">{summary.count}</div>
          <div className="mt-0.5 text-xs text-[#4B5563]">
            {summary.hardwareVerifiedCount} hardware verified • {summary.manualIncludedCount} manual/mixed
          </div>
        </div>
        <div className="wg-card p-4">
          <div className="text-xs font-semibold uppercase text-[#4B5563]">
            Total Net Weight ({displayUnit})
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#0F3D2E]">
            {formatWeight(summary.totalNetKg, displayUnit)} {displayUnit}
          </div>
        </div>
        <div className="wg-card p-4">
          <div className="text-xs font-semibold uppercase text-[#4B5563]">
            Total Gross Weight ({displayUnit})
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#111827]">
            {formatWeight(summary.totalGrossKg, displayUnit)} {displayUnit}
          </div>
        </div>
      </div>

      {/* Printable Report Table */}
      <div className="print-only-area wg-table-wrapper" tabIndex={0} role="region" aria-label="Weighbridge Ticket Report">
        <table className="wg-table wg-responsive">
          <caption>WEIGHGO Confirmed Ticket Summary ({confirmedTickets.length} records)</caption>
          <thead>
            <tr>
              <th scope="col">Ticket #</th>
              <th scope="col">Date</th>
              <th scope="col">Vehicle</th>
              <th scope="col">Material</th>
              <th scope="col">Buyer / Supplier</th>
              <th scope="col">Net ({displayUnit})</th>
              <th scope="col">Origin</th>
            </tr>
          </thead>
          <tbody>
            {confirmedTickets.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-[#4B5563]">
                  {user
                    ? 'No matching confirmed tickets found.'
                    : 'Sign in on Operator Login to generate cloud ticket reports.'}
                </td>
              </tr>
            ) : (
              confirmedTickets.map((t) => (
                <tr key={t.id}>
                  <th scope="row" className="font-mono text-[#0F3D2E]">
                    {t.ticketNumber}
                  </th>
                  <td data-label="Date" className="font-mono text-xs">
                    {formatTimestamp(t.ticketTimestamp || t.createdAt)}
                  </td>
                  <td data-label="Vehicle" className="font-mono font-semibold">
                    {t.vehicleNumber}
                  </td>
                  <td data-label="Material">{t.materialType}</td>
                  <td data-label="Buyer / Supplier">
                    {[t.buyer, t.supplier].filter(Boolean).join(' / ') || '--'}
                  </td>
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
    </div>
  );
}
