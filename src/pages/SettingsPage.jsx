import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Cloud, Server, Sliders } from 'lucide-react';
import { useSerial } from '../context/SerialContext';
import { useAuth } from '../context/AuthContext';

export default function SettingsPage() {
  const { user, isFirebaseConfigured, anonBlocked, signInWithEmail, logout } = useAuth();
  const {
    serialConfig,
    saveSerialConfig,
    bridgeHttpUrl,
    updateBridgeHttpUrl,
    bridgeHealth,
    checkBridge,
    isSimulationMode,
    simulationReading,
    toggleSimulationMode,
    updateSimulationReading,
  } = useSerial();

  const [formSerial, setFormSerial] = useState(serialConfig);
  const [formBridgeUrl, setFormBridgeUrl] = useState(bridgeHttpUrl);
  const [simWeight, setSimWeight] = useState(String(simulationReading.weightKg));
  const [simStability, setSimStability] = useState(simulationReading.stability);
  const [notice, setNotice] = useState('');

  const [opEmail, setOpEmail] = useState('');
  const [opPassword, setOpPassword] = useState('');
  const [authNotice, setAuthNotice] = useState('');

  useEffect(() => {
    setFormSerial(serialConfig);
  }, [serialConfig]);

  useEffect(() => {
    setFormBridgeUrl(bridgeHttpUrl);
  }, [bridgeHttpUrl]);

  const handleSaveDefaults = (e) => {
    e.preventDefault();
    saveSerialConfig({
      ...formSerial,
      baudRate: Number(formSerial.baudRate),
      dataBits: Number(formSerial.dataBits),
      stopBits: Number(formSerial.stopBits),
    });
    updateBridgeHttpUrl(formBridgeUrl);
    setNotice('Serial defaults and Python Bridge URL saved.');
    setTimeout(() => setNotice(''), 3500);
  };

  const handleApplySimulation = (e) => {
    e.preventDefault();
    updateSimulationReading(Number(simWeight) || 0, simStability, 'GROSS');
  };

  const handleOptionalSignIn = async (e) => {
    e.preventDefault();
    setAuthNotice('');
    try {
      await signInWithEmail(opEmail, opPassword);
      setAuthNotice('Signed in with operator email.');
      setOpPassword('');
    } catch (err) {
      setAuthNotice(`Sign-in error: ${err.message}`);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="wg-card p-5">
        <h1 className="text-xl font-bold text-[#0F3D2E]">WEIGHGO SYSTEM SETTINGS</h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Configure serial port defaults, Python local bridge URL, Simulation Mode, and Firebase cloud connectivity.
        </p>
      </div>

      {/* Serial & Bridge Settings */}
      <section className="wg-card p-5" aria-labelledby="settings-serial-heading">
        <div className="flex items-center gap-2">
          <Sliders className="h-5 w-5 text-[#0F3D2E]" aria-hidden="true" />
          <h2 id="settings-serial-heading" className="text-base font-bold text-[#111827]">
            Serial Defaults &amp; Python Bridge Endpoint
          </h2>
        </div>

        <form onSubmit={handleSaveDefaults} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="s-baud" className="block text-xs font-semibold text-[#374151]">
                Baud Rate (Test Default: 9600)
              </label>
              <select
                id="s-baud"
                value={formSerial.baudRate}
                onChange={(e) => setFormSerial({ ...formSerial, baudRate: Number(e.target.value) })}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              >
                {[1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200].map((b) => (
                  <option key={b} value={b}>
                    {b} bps
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="s-data" className="block text-xs font-semibold text-[#374151]">
                Data Bits
              </label>
              <select
                id="s-data"
                value={formSerial.dataBits}
                onChange={(e) => setFormSerial({ ...formSerial, dataBits: Number(e.target.value) })}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              >
                <option value={8}>8</option>
                <option value={7}>7</option>
              </select>
            </div>
            <div>
              <label htmlFor="s-parity" className="block text-xs font-semibold text-[#374151]">
                Parity
              </label>
              <select
                id="s-parity"
                value={formSerial.parity}
                onChange={(e) => setFormSerial({ ...formSerial, parity: e.target.value })}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              >
                <option value="none">None</option>
                <option value="even">Even</option>
                <option value="odd">Odd</option>
              </select>
            </div>
            <div>
              <label htmlFor="s-stop" className="block text-xs font-semibold text-[#374151]">
                Stop Bits
              </label>
              <select
                id="s-stop"
                value={formSerial.stopBits}
                onChange={(e) => setFormSerial({ ...formSerial, stopBits: Number(e.target.value) })}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              >
                <option value={1}>1</option>
                <option value={2}>2</option>
              </select>
            </div>
            <div>
              <label htmlFor="s-flow" className="block text-xs font-semibold text-[#374151]">
                Flow Control
              </label>
              <select
                id="s-flow"
                value={formSerial.flowControl}
                onChange={(e) => setFormSerial({ ...formSerial, flowControl: e.target.value })}
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 text-sm"
              >
                <option value="none">None</option>
                <option value="hardware">Hardware (RTS/CTS)</option>
              </select>
            </div>
            <div>
              <label htmlFor="s-port" className="block text-xs font-semibold text-[#374151]">
                Preferred COM Port (Bridge)
              </label>
              <input
                id="s-port"
                type="text"
                value={formSerial.portName || ''}
                onChange={(e) => setFormSerial({ ...formSerial, portName: e.target.value.toUpperCase() })}
                placeholder="COM3"
                className="mt-1 block w-full min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="border-t border-[#E5E7EB] pt-4">
            <label htmlFor="s-bridge-url" className="flex items-center gap-1.5 text-xs font-semibold text-[#374151]">
              <Server className="h-3.5 w-3.5 text-[#0F3D2E]" aria-hidden="true" />
              Python Local Serial Bridge URL
            </label>
            <div className="mt-1 flex flex-wrap gap-2">
              <input
                id="s-bridge-url"
                type="url"
                value={formBridgeUrl}
                onChange={(e) => setFormBridgeUrl(e.target.value)}
                className="min-w-64 flex-1 min-h-10 rounded-md border border-[#D7DEDA] bg-white px-3 py-2 font-mono text-sm"
              />
              <button
                type="button"
                onClick={checkBridge}
                className="rounded-md border border-[#D7DEDA] bg-[#F3F5F4] px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#E5E7EB]"
              >
                Test Bridge Health
              </button>
            </div>
            <p className="mt-1 text-xs text-[#4B5563]">
              Status:{' '}
              {bridgeHealth.checking ? (
                <span className="font-semibold text-[#4B5563]">Checking...</span>
              ) : bridgeHealth.reachable ? (
                <span className="font-semibold text-emerald-800">
                  Online ({bridgeHealth.info?.systemInfo?.hostname || 'Connected'})
                </span>
              ) : bridgeHealth.error ? (
                <span className="font-semibold text-red-700">
                  Offline ({bridgeHealth.error})
                </span>
              ) : (
                <span className="font-semibold text-[#4B5563]">Offline / Not Checked</span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#0F3D2E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#14532D]"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Save Settings
            </button>
            {notice && <span role="status" className="text-xs font-semibold text-emerald-800">{notice}</span>}
          </div>
        </form>
      </section>

      {/* Isolated Simulation Mode Sandbox */}
      <section className="wg-card border-amber-300 p-5" aria-labelledby="sim-mode-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-700" aria-hidden="true" />
            <h2 id="sim-mode-heading" className="text-base font-bold text-[#111827]">
              Simulation Mode (UI Testing Only)
            </h2>
          </div>

          <button
            type="button"
            onClick={() => toggleSimulationMode(!isSimulationMode)}
            aria-pressed={isSimulationMode}
            className={`min-h-9 rounded-md px-3.5 py-1.5 text-xs font-bold ${
              isSimulationMode
                ? 'bg-amber-600 text-white hover:bg-amber-700'
                : 'border border-amber-600 bg-amber-50 text-amber-950 hover:bg-amber-100'
            }`}
          >
            {isSimulationMode ? 'Disable Simulation Mode' : 'Enable Simulation Mode'}
          </button>
        </div>

        <p className="mt-2 text-xs text-[#4B5563]">
          Displays sample test weights without touching Firestore or hardware logs.
        </p>

        {isSimulationMode && (
          <form onSubmit={handleApplySimulation} className="mt-4 grid gap-3 rounded-md border border-amber-300 bg-amber-50 p-4 sm:grid-cols-3">
            <div>
              <label htmlFor="sim-weight" className="block text-xs font-semibold text-amber-950">
                Sample Weight (KG)
              </label>
              <input
                id="sim-weight"
                type="number"
                value={simWeight}
                onChange={(e) => setSimWeight(e.target.value)}
                className="mt-1 block w-full min-h-9 rounded border border-amber-300 bg-white px-3 py-1 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="sim-stab" className="block text-xs font-semibold text-amber-950">
                Sample Stability
              </label>
              <select
                id="sim-stab"
                value={simStability}
                onChange={(e) => setSimStability(e.target.value)}
                className="mt-1 block w-full min-h-9 rounded border border-amber-300 bg-white px-3 py-1 text-sm"
              >
                <option value="STABLE">STABLE</option>
                <option value="UNSTABLE">UNSTABLE</option>
                <option value="UNKNOWN">UNKNOWN</option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="min-h-9 w-full rounded bg-amber-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-900"
              >
                Update Sample Reading
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Firebase Connection Status & Optional Operator Link */}
      <section className="wg-card p-5" aria-labelledby="fb-status-heading">
        <div className="flex items-center gap-2">
          <Cloud className="h-5 w-5 text-[#0F3D2E]" aria-hidden="true" />
          <h2 id="fb-status-heading" className="text-base font-bold text-[#111827]">
            Firebase Cloud Connectivity
          </h2>
        </div>
        <dl className="mt-3 divide-y divide-[#E5E7EB] text-xs">
          <div className="flex justify-between py-2">
            <dt className="text-[#4B5563]">Firebase Environment Configured</dt>
            <dd className="font-semibold text-[#111827]">
              {isFirebaseConfigured ? 'Yes' : 'No (Add VITE_FIREBASE_* keys to .env / Vercel)'}
            </dd>
          </div>
          <div className="flex justify-between py-2">
            <dt className="text-[#4B5563]">Session Auth State</dt>
            <dd className="font-semibold text-[#111827]">
              {user
                ? user.isAnonymous
                  ? `Anonymous Session (${user.uid.slice(0, 8)}...)`
                  : `${user.email} (${user.uid.slice(0, 8)}...)`
                : anonBlocked
                ? 'Enable Anonymous Auth in Firebase Console (or sign in below)'
                : 'Not Connected'}
            </dd>
          </div>
        </dl>

        {isFirebaseConfigured && (
          <details className="mt-4 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-xs">
            <summary className="cursor-pointer font-semibold text-[#0F3D2E]">
              Optional: Sign in with Operator Email / Password
            </summary>
            {user && !user.isAnonymous ? (
              <div className="mt-3 flex items-center justify-between">
                <span>Signed in as <strong>{user.email}</strong></span>
                <button
                  type="button"
                  onClick={logout}
                  className="rounded border border-[#D7DEDA] bg-white px-3 py-1 font-semibold hover:bg-[#F3F5F4]"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <form onSubmit={handleOptionalSignIn} className="mt-3 grid gap-2 sm:grid-cols-3">
                <input
                  type="email"
                  required
                  value={opEmail}
                  onChange={(e) => setOpEmail(e.target.value)}
                  placeholder="operator@college.edu"
                  className="rounded border border-[#D7DEDA] bg-white px-2.5 py-1.5"
                />
                <input
                  type="password"
                  required
                  value={opPassword}
                  onChange={(e) => setOpPassword(e.target.value)}
                  placeholder="Password"
                  className="rounded border border-[#D7DEDA] bg-white px-2.5 py-1.5"
                />
                <button
                  type="submit"
                  className="rounded bg-[#0F3D2E] px-3 py-1.5 font-semibold text-white hover:bg-[#14532D]"
                >
                  Sign In
                </button>
              </form>
            )}
            {authNotice && <div className="mt-2 font-medium text-[#0F3D2E]">{authNotice}</div>}
          </details>
        )}
      </section>
    </div>
  );
}
