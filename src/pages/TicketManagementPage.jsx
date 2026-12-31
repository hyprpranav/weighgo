import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Printer,
  Scale,
  XCircle,
} from 'lucide-react';
import { useSerial } from '../context/SerialContext';
import { useAuth } from '../context/AuthContext';
import {
  calculateNetWeight,
  formatTimestamp,
  formatWeight,
  generateTicketNumber,
} from '../utils/weightUtils';
import {
  createWeighbridgeTicket,
  fetchWeighbridgeTickets,
  voidWeighbridgeTicket,
} from '../services/firestoreService';

function toLocalDateTimeInputValue(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function TicketManagementPage() {
  const { user, isFirebaseConfigured } = useAuth();
  const {
    activeConnection,
    latestParsedReading,
    isSimulationMode,
    displayUnit,
    sessionGrossKg,
    sessionTareKg,
  } = useSerial();

  const [ticketNumber, setTicketNumber] = useState(() => generateTicketNumber());
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [materialType, setMaterialType] = useState('');
  const [buyer, setBuyer] = useState('');
  const [supplier, setSupplier] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactNumber, setContactNumber] = useState('');

  const [grossInput, setGrossInput] = useState(() =>
    sessionGrossKg !== null ? String(sessionGrossKg) : ''
  );
  const [grossSource, setGrossSource] = useState(() =>
    sessionGrossKg !== null ? 'HARDWARE_LIVE' : 'MANUAL_ENTRY'
  );
  const [tareInput, setTareInput] = useState(() =>
    sessionTareKg !== null ? String(sessionTareKg) : ''
  );
  const [tareSource, setTareSource] = useState(() =>
    sessionTareKg !== null ? 'HARDWARE_LIVE' : 'MANUAL_ENTRY'
  );
  const [ticketTimestamp, setTicketTimestamp] = useState(() =>
    toLocalDateTimeInputValue()
  );

  useEffect(() => {
    if (sessionGrossKg !== null && grossInput === '') {
      setGrossInput(String(sessionGrossKg));
      setGrossSource('HARDWARE_LIVE');
    }
  }, [sessionGrossKg, grossInput]);

  useEffect(() => {
    if (sessionTareKg !== null && tareInput === '') {
      setTareInput(String(sessionTareKg));
      setTareSource('HARDWARE_LIVE');
    }
  }, [sessionTareKg, tareInput]);

  const [tickets, setTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [printableTicket, setPrintableTicket] = useState(null);

  const canCaptureLiveHardware =
    !isSimulationMode &&
    Boolean(activeConnection) &&
    latestParsedReading?.status === 'PARSED' &&
    latestParsedReading.weightKg !== null;

  const netCalc = useMemo(
    () => calculateNetWeight(grossInput, tareInput),
    [grossInput, tareInput]
  );

  const loadTickets = async () => {
    if (!user || !isFirebaseConfigured) return;
    setLoadingTickets(true);
    try {
      const list = await fetchWeighbridgeTickets(user, 100);
      setTickets(list);
    } catch (err) {
      setFeedback({ type: 'error', text: `Failed to load tickets: ${err.message}` });
    } finally {
      setLoadingTickets(false);
    }
  };

  useEffect(() => {
    loadTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const captureGrossFromHardware = () => {
    if (!canCaptureLiveHardware) return;
    setGrossInput(String(latestParsedReading.weightKg));
    setGrossSource('HARDWARE_LIVE');
  };

  const captureTareFromHardware = () => {
    if (!canCaptureLiveHardware) return;
    setTareInput(String(latestParsedReading.weightKg));
    setTareSource('HARDWARE_LIVE');
  };

  const handleConfirmTicket = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });

    if (isSimulationMode) {
      setFeedback({
        type: 'error',
        text: 'Simulation Mode is active. Simulated readings cannot be confirmed or saved as official weighbridge tickets.',
      });
      return;
    }

    if (!netCalc.isValid) {
      setFeedback({ type: 'error', text: netCalc.error });
      return;
    }

    if (!user || !isFirebaseConfigured) {
      setFeedback({
        type: 'error',
        text: 'Firebase Cloud Sync is not ready yet. Configure VITE_FIREBASE_* keys and enable Anonymous Auth in Firebase Console (or sign in via Settings).',
      });
      return;
    }

    setSubmitting(true);
    try {
      const saved = await createWeighbridgeTicket(user, {
        ticketNumber,
        vehicleNumber,
        materialType,
        buyer,
        supplier,
        contactPerson,
        contactNumber,
        grossWeightKg: Number(grossInput),
        tareWeightKg: Number(tareInput),
        unit: displayUnit,
        grossSource,
        tareSource,
        deviceId: activeConnection?.deviceLabel || activeConnection?.portName || 'MANUAL_TERMINAL',
        rawSampleAscii: latestParsedReading?.rawAscii || '',
        ticketTimestamp: new Date(ticketTimestamp).toISOString(),
        isSimulation: false,
      });

      setTickets((prev) => [saved, ...prev]);
      setPrintableTicket(saved);
      setFeedback({
        type: 'success',
        text: `Ticket ${saved.ticketNumber} confirmed and saved to Firestore (${saved.isHardwareVerified ? 'Hardware Verified' : 'Contains Manual Entry'}).`,
      });
      setTicketNumber(generateTicketNumber());
      setVehicleNumber('');
      setMaterialType('');
      setBuyer('');
      setSupplier('');
      setContactPerson('');
      setContactNumber('');
      setGrossInput('');
      setTareInput('');
      setGrossSource('MANUAL_ENTRY');
      setTareSource('MANUAL_ENTRY');
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoidTicket = async (id) => {
    if (!user) return;
    try {
      await voidWeighbridgeTicket(user, id);
      setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'VOIDED' } : t)));
    } catch (err) {
      setFeedback({ type: 'error', text: `Could not void ticket: ${err.message}` });
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="no-print wg-card p-5">
        <h1 className="text-xl font-bold text-[#0F3D2E]">WEIGHBRIDGE TICKET MANAGEMENT</h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Create and confirm weighbridge tickets. Automatically calculates Net Weight = Gross Weight − Tare Weight and records whether values came from live serial hardware or manual entry.
        </p>

        {isSimulationMode && (
          <div role="alert" className="mt-4 flex items-start gap-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-xs font-semibold text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              Simulation Mode Active: Ticket confirmation is blocked so simulated sample numbers are never stored as real weighbridge measurements.
            </span>
          </div>
        )}

        {feedback.text && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`mt-4 rounded-md border p-3 text-xs font-semibold ${
              feedback.type === 'error'
                ? 'border-red-300 bg-red-50 text-red-900'
                : 'border-emerald-300 bg-emerald-50 text-emerald-950'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <form onSubmit={handleConfirmTicket} className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="t-number" className="block text-xs font-semibold text-[#374151]">
                Ticket Number <span aria-hidden="true">*</span>
              </label>
              <input
                id="t-number"
                type="text"
                required
                value={ticketNumber}
                onChange={(e) => setTicketNumber(e.target.value)}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label htmlFor="t-vehicle" className="block text-xs font-semibold text-[#374151]">
                Vehicle Registration Number <span aria-hidden="true">*</span>
              </label>
              <input
                id="t-vehicle"
                type="text"
                required
                minLength={3}
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                placeholder="e.g. TN-38-AB-1234"
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm uppercase"
              />
            </div>

            <div>
              <label htmlFor="t-material" className="block text-xs font-semibold text-[#374151]">
                Material Type <span aria-hidden="true">*</span>
              </label>
              <input
                id="t-material"
                type="text"
                required
                value={materialType}
                onChange={(e) => setMaterialType(e.target.value)}
                placeholder="e.g. Blue Metal / Steel / Grain"
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="t-buyer" className="block text-xs font-semibold text-[#374151]">
                Buyer
              </label>
              <input
                id="t-buyer"
                type="text"
                value={buyer}
                onChange={(e) => setBuyer(e.target.value)}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="t-supplier" className="block text-xs font-semibold text-[#374151]">
                Supplier
              </label>
              <input
                id="t-supplier"
                type="text"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="t-datetime" className="block text-xs font-semibold text-[#374151]">
                Date and Time <span aria-hidden="true">*</span>
              </label>
              <input
                id="t-datetime"
                type="datetime-local"
                required
                value={ticketTimestamp}
                onChange={(e) => setTicketTimestamp(e.target.value)}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="t-contact-person" className="block text-xs font-semibold text-[#374151]">
                Contact Person
              </label>
              <input
                id="t-contact-person"
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="t-contact-num" className="block text-xs font-semibold text-[#374151]">
                Contact Number
              </label>
              <input
                id="t-contact-num"
                type="tel"
                autoComplete="tel"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Weight Capture Block with Hardware vs Manual Source Distinction */}
          <fieldset className="rounded-md border border-[#D7DEDA] bg-[#F9FAFB] p-4">
            <legend className="px-2 text-xs font-bold uppercase tracking-wide text-[#0F3D2E]">
              Weight Measurements (Stored in KG; Net = Gross − Tare)
            </legend>

            <div className="mt-2 grid gap-4 md:grid-cols-3">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="t-gross" className="text-xs font-semibold text-[#374151]">
                    Gross Weight (KG) <span aria-hidden="true">*</span>
                  </label>
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-bold ${
                      grossSource === 'HARDWARE_LIVE'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {grossSource === 'HARDWARE_LIVE' ? 'HARDWARE LIVE' : 'MANUAL ENTRY'}
                  </span>
                </div>
                <input
                  id="t-gross"
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={grossInput}
                  onChange={(e) => {
                    setGrossInput(e.target.value);
                    setGrossSource('MANUAL_ENTRY');
                  }}
                  className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm font-bold"
                />
                <button
                  type="button"
                  onClick={captureGrossFromHardware}
                  disabled={!canCaptureLiveHardware}
                  className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded border border-[#0F3D2E] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F3D2E] hover:bg-[#F2F8F5] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                  Capture Live Hardware Gross
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="t-tare" className="text-xs font-semibold text-[#374151]">
                    Tare Weight (KG) <span aria-hidden="true">*</span>
                  </label>
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-bold ${
                      tareSource === 'HARDWARE_LIVE'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {tareSource === 'HARDWARE_LIVE' ? 'HARDWARE LIVE' : 'MANUAL ENTRY'}
                  </span>
                </div>
                <input
                  id="t-tare"
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={tareInput}
                  onChange={(e) => {
                    setTareInput(e.target.value);
                    setTareSource('MANUAL_ENTRY');
                  }}
                  className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm font-bold"
                />
                <button
                  type="button"
                  onClick={captureTareFromHardware}
                  disabled={!canCaptureLiveHardware}
                  className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded border border-[#0F3D2E] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F3D2E] hover:bg-[#F2F8F5] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                  Capture Live Hardware Tare
                </button>
              </div>

              <div className="flex flex-col justify-between rounded-md border border-[#D7DEDA] bg-[#F2F8F5] p-3">
                <div className="text-xs font-semibold uppercase text-[#0F3D2E]">
                  Calculated Net Weight
                </div>
                <div className="my-2 font-mono text-2xl font-bold text-[#0F3D2E]">
                  {netCalc.isValid ? `${formatWeight(netCalc.netKg, 'KG')} KG` : '--'}
                </div>
                <div className="font-mono text-xs text-[#4B5563]">
                  {netCalc.isValid
                    ? `${formatWeight(netCalc.netKg, 'TON')} TON`
                    : netCalc.error}
                </div>
              </div>
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting || isSimulationMode || !netCalc.isValid}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[#0F3D2E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#14532D] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Confirming Ticket...' : 'Confirm & Save Weighbridge Ticket'}
            </button>
          </div>
        </form>
      </div>

      {/* Printable Weighbridge Slip Preview */}
      {printableTicket && (
        <section
          aria-label="Printable Weighbridge Ticket Slip"
          className="print-only-area wg-card p-6"
        >
          <div className="flex items-start justify-between border-b border-[#D7DEDA] pb-4">
            <div>
              <div className="text-lg font-bold text-[#0F3D2E]">
                WEIGHGO – Smart Weighbridge System
              </div>
              <div className="text-xs text-[#4B5563]">Official Weighment Slip</div>
            </div>
            <div className="flex items-center gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded border border-[#0F3D2E] bg-[#0F3D2E] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print Slip
              </button>
              <button
                type="button"
                onClick={() => setPrintableTicket(null)}
                className="rounded border border-[#D7DEDA] px-3 py-1.5 text-xs font-semibold text-[#374151]"
              >
                Close
              </button>
            </div>
          </div>

          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-[#4B5563]">Ticket Number</dt>
              <dd className="font-mono font-bold">{printableTicket.ticketNumber}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#4B5563]">Vehicle Reg.</dt>
              <dd className="font-mono font-bold">{printableTicket.vehicleNumber}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#4B5563]">Date &amp; Time</dt>
              <dd className="font-mono text-xs">{formatTimestamp(printableTicket.ticketTimestamp)}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#4B5563]">Material</dt>
              <dd className="font-semibold">{printableTicket.materialType}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#4B5563]">Buyer / Supplier</dt>
              <dd>{[printableTicket.buyer, printableTicket.supplier].filter(Boolean).join(' / ') || '--'}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#4B5563]">Verification</dt>
              <dd className="font-semibold">
                {printableTicket.isHardwareVerified ? 'Live Hardware Verified' : 'Manual Entry Included'}
              </dd>
            </div>
          </dl>

          <div className="mt-4 grid grid-cols-3 gap-4 border-t border-[#D7DEDA] pt-4 font-mono">
            <div>
              <div className="text-xs text-[#4B5563]">GROSS ({printableTicket.grossSource})</div>
              <div className="text-lg font-bold">{printableTicket.grossWeightKg} KG</div>
            </div>
            <div>
              <div className="text-xs text-[#4B5563]">TARE ({printableTicket.tareSource})</div>
              <div className="text-lg font-bold">{printableTicket.tareWeightKg} KG</div>
            </div>
            <div>
              <div className="text-xs text-[#0F3D2E]">NET WEIGHT</div>
              <div className="text-lg font-bold text-[#0F3D2E]">
                {printableTicket.netWeightKg} KG ({(printableTicket.netWeightKg / 1000).toFixed(3)} TON)
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Saved Tickets Table */}
      <div className="no-print wg-table-wrapper" tabIndex={0} role="region" aria-label="Saved Weighbridge Tickets">
        <table className="wg-table wg-responsive">
          <caption>Confirmed Weighbridge Tickets ({tickets.length})</caption>
          <thead>
            <tr>
              <th scope="col">Ticket #</th>
              <th scope="col">Vehicle</th>
              <th scope="col">Material</th>
              <th scope="col">Gross (KG)</th>
              <th scope="col">Tare (KG)</th>
              <th scope="col">Net (KG)</th>
              <th scope="col">Source</th>
              <th scope="col">Date</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loadingTickets ? (
              <tr>
                <td colSpan={9} className="py-6 text-center text-[#4B5563]">
                  Loading Firestore tickets...
                </td>
              </tr>
            ) : tickets.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-6 text-center text-[#4B5563]">
                  {user
                    ? 'No confirmed weighbridge tickets yet.'
                    : 'Connect Firebase in .env / Vercel settings to load and store cloud tickets.'}
                </td>
              </tr>
            ) : (
              tickets.map((t) => (
                <tr key={t.id} className={t.status === 'VOIDED' ? 'opacity-50' : ''}>
                  <th scope="row" className="font-mono text-[#0F3D2E]">
                    {t.ticketNumber}
                  </th>
                  <td data-label="Vehicle" className="font-mono font-semibold">
                    {t.vehicleNumber}
                  </td>
                  <td data-label="Material">{t.materialType}</td>
                  <td data-label="Gross (KG)" className="font-mono">
                    {t.grossWeightKg}
                  </td>
                  <td data-label="Tare (KG)" className="font-mono">
                    {t.tareWeightKg}
                  </td>
                  <td data-label="Net (KG)" className="font-mono font-bold text-[#0F3D2E]">
                    {t.netWeightKg}
                  </td>
                  <td data-label="Source">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-semibold ${
                        t.isHardwareVerified
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {t.isHardwareVerified ? 'HARDWARE' : 'MANUAL/MIXED'}
                    </span>
                  </td>
                  <td data-label="Date" className="font-mono text-xs">
                    {formatTimestamp(t.ticketTimestamp || t.createdAt)}
                  </td>
                  <td data-label="Actions">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPrintableTicket(t)}
                        className="rounded border border-[#D7DEDA] px-2 py-1 text-xs font-semibold hover:bg-[#F3F5F4]"
                      >
                        Print
                      </button>
                      {t.status !== 'VOIDED' && (
                        <button
                          type="button"
                          onClick={() => handleVoidTicket(t.id)}
                          aria-label={`Void ticket ${t.ticketNumber}`}
                          className="rounded border border-red-200 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <XCircle className="inline h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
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
