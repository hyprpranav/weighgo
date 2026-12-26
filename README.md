# WEIGHGO – Smart Weighbridge Communication & Monitoring System

**Tagline:** Smart Weighbridge System  
**Deployment Target:** `https://weighgo.vercel.app`

WEIGHGO is a web-based industrial weighbridge monitoring and communication interface engineered to connect to an **existing operational weighbridge indicator** over its Windows serial link—without replacing load cells, modifying summing/junction PCBs, changing indicator calibration, or installing new weighing hardware.

---

## Core Design Principles

1. **Zero Hardware Replacement:** Reads live weight telemetry from the existing calibrated digital weighing indicator.
2. **Strict Serial State Separation:** Clearly distinguishes between:
   - **Detected Windows COM Ports** (via Python PySerial `serial.tools.list_ports.comports()`)
   - **Browser-Authorized Serial Ports** (via Web Serial `navigator.serial.getPorts()` / `requestPort()`)
   - **Actively Connected Serial Ports** (open read stream / active WebSocket link)
3. **Never Guess Hardware Parameters:** Does not assume a VGA-looking cable is VGA or standard RS-232, does not assume `COM3`, does not assume `9600` baud, and never invents weight values. Unconfigured incoming bytes always report:  
   `RAW DATA RECEIVED – PROTOCOL NOT CONFIGURED`
4. **Minimal Industrial Dashboard:** Clean Dark Green, White, and Light Grey UI keeping live weight centered and secondary modules on dedicated routes.
5. **Isolated Simulation Mode:** UI testing simulation is strictly separated and blocked from being saved to Firestore or confirmed as weighbridge tickets.

---

## Navigation & Modules

1. **Dashboard (`/`)** — Opens directly to the live weight display (`KG` / `TON`), stability badge (`STABLE` / `UNSTABLE` / `UNKNOWN`), Gross / Tare / Net summary, connection status, and last received timestamp.
2. **Serial Device Manager (`/serial-manager`)** — Clean hardware hub featuring `CONNECT WEIGHBRIDGE`, `DISCONNECT DEVICE`, `SCAN AVAILABLE PORTS`, `REFRESH PORT LIST`, `CONNECTION STATUS`, `DEVICE INFORMATION`, and serial settings (`9600 / 8-N-1` marked as test defaults only).
3. **Live Weight Monitor (`/live-monitor`)** — Continuous serial packetizer handling partial chunks, multi-packet chunks, `CR` / `LF` / `CRLF` / `STX-ETX` / custom hex delimiters, **A. ASCII MODE**, **B. HEX MODE**, byte counters, and a modular indicator protocol parser with interactive byte/index ruler.
4. **Ticket Management (`/tickets`)** — Ticket workflow (`Ticket Number`, `Vehicle Registration`, `Material Type`, `Buyer`, `Supplier`, `Contact Person`, `Contact Number`, `Gross`, `Tare`, `Net = Gross - Tare`, `Date & Time`) differentiating `HARDWARE_LIVE` vs `MANUAL_ENTRY` values, plus printable slips.
5. **Weight History (`/history`)** — Saved discrete hardware readings (`weight_readings` in Firestore + local session capture; never logs raw bytes per byte).
6. **Reports & Export (`/reports`)** — Export Center for Activities & Port Behaviour (`.csv` / `.json`), Sensor Weight Readings (`.csv` / `.json`), Confirmed Tickets (`.csv` / print), and Full Audit Bundle (`.json`) with full dates & timestamps.
7. **Device Diagnostics (`/diagnostics`)** — Windows COM Port diagnostics table (`Port | Device | Status`), port-busy probing, and recorded activity/port logs.
8. **Hardware Guide (`/hardware-guide`)** — Reference guide for Web Serial vs COM ports, VGA-looking DE-15/DB-9 connectors, RS-232/RS-485 interfaces, Windows Device Manager checklist, and Python bridge instructions.
9. **Settings (`/settings`)** — Serial defaults, Python bridge URL, Simulation Mode sandbox, Firebase status, and optional email operator login.

---

## Milestone 1: First Hardware Verification Workflow

Follow this exact sequence on the college Windows computer connected to the weighbridge indicator:

1. **Close Existing Weighbridge Software** on the Windows PC so it releases the COM port handle.
2. **Inspect Windows Device Manager** (`Win + X` -> *Device Manager* -> *Ports (COM & LPT)*) to record the device name, COM port number, USB-to-serial chip (if any), and driver health.
3. Open **`https://weighgo.vercel.app`** (or `http://localhost:5173`) in **Google Chrome** or **Microsoft Edge**.
4. Navigate to **Serial Device Manager** (`/serial-manager`).
5. Choose **Web Serial API** (direct browser picker) or **Python Local Bridge** (exact Windows `COMx` enumeration).
6. Authorize/select the weighbridge port and click **CONNECT WEIGHBRIDGE**.
7. Open **Live Weight Monitor** (`/live-monitor`) and observe raw frames in **A. ASCII MODE** and **B. HEX MODE**.
8. Once real frames arrive, inspect delimiters and byte positions in the **Modular Protocol Parser**, test live decoding, and save the confirmed protocol.

---

## Frontend Setup (React + Vite + Tailwind + Firebase)

### 1. Install Dependencies

```bash
npm install
```

### 2. Firebase Configuration (Optional Override)

[src/services/firebase.js](src/services/firebase.js) includes the public Firebase Web SDK configuration for project `weighgo` as default values, so deploying directly to Vercel works without manual environment setup. To point a fork at a different Firebase project, copy `.env.example` to `.env` (or set Vercel Environment Variables) and override:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

> **Security Note:** Never place Firebase Admin SDK service-account private keys or `FIREBASE_TOKEN` in `VITE_*` frontend variables.

### 3. Run Locally & Test

```bash
npm run test
npm run dev
npm run build
```

---

## Python Local Serial Bridge Setup (Windows)

Use the optional Python bridge (`python-bridge/bridge.py`) whenever you want exact Windows COM port names (`COM3`, `COM5`, `COM7`), USB `VID`/`PID` hardware IDs, and port-busy probing directly inside WEIGHGO.

See [`python-bridge/README.md`](python-bridge/README.md) or double-click `python-bridge/start-bridge.bat` on the college Windows computer:

```bat
cd python-bridge
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python bridge.py --host 127.0.0.1 --port 8765
```

> **Important:** The Python bridge runs locally on the Windows PC connected to the weighbridge indicator. A Vercel cloud server cannot access local Windows COM ports; instead, the browser on the college PC communicates with `http://localhost:8765` / `ws://localhost:8765/ws/serial`.

---

## Firebase Firestore Setup

Collections created and secured in `firestore.rules`:
- `weight_readings` — Discrete stabilized/confirmed hardware readings (`isHardwareVerified: true`)
- `weighbridge_tickets` — Confirmed weighbridge tickets (`Net = Gross - Tare`, immutable audit weights, voidable status)
- `device_logs` — Connection, disconnect, port busy, scan, and diagnostic events

Deploy rules and composite indexes:

```bash
npx -y firebase-tools@latest deploy --only firestore
```

---

## Vercel Deployment (`weighgo`)

`vercel.json` configures SPA rewrites and `Permissions-Policy: serial=(self)` for HTTPS Web Serial access.

```bash
npx -y vercel@latest login
npx -y vercel@latest --prod --name weighgo
```

If the `weighgo` project slug is unavailable on your Vercel account/team, pass an alternative slug (e.g., `--name weighgo-college`) and update `WEIGHGO_ALLOWED_ORIGINS` if running the Python bridge against a custom domain. Remember to add all `VITE_FIREBASE_*` environment variables in Vercel Project Settings -> Environment Variables before deploying production builds.
