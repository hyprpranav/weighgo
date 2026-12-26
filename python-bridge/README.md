# WEIGHGO Python Local Serial Bridge

Optional local Windows service for enumerating actual Windows `COM` port names (`COM3`, `COM5`, `COM7`, etc.) via **PySerial** and streaming raw weighbridge indicator data to the hosted WEIGHGO web app (`https://weighgo.vercel.app`) over localhost WebSocket.

## Why Use the Python Bridge?

1. **Direct Web Serial API** in Chrome/Edge does not expose Windows `COMx` names or allow automatic port enumeration without a user picker.
2. **Python Bridge Mode** uses `serial.tools.list_ports.comports()` to inspect Windows COM port numbers, device descriptions, and USB `VID`/`PID` hardware IDs, then opens the port locally on the college PC and streams incoming ASCII/HEX frames via `ws://localhost:8765/ws/serial`.

## Prerequisites (College Windows Computer)

- Windows 10 / 11 connected to the weighbridge indicator.
- Python 3.10 or newer (`python --version`).
- Existing desktop weighbridge software **closed** before connecting (so Windows releases the COM port lock).

## Quick Start (Windows)

Double-click `start-bridge.bat`, or run manually in Command Prompt / PowerShell:

```bat
cd python-bridge
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python bridge.py
```

The bridge starts at:
- HTTP REST: `http://127.0.0.1:8765`
- WebSocket: `ws://127.0.0.1:8765/ws/serial`

## Endpoints

- `GET /api/health` — Bridge health, Python & PySerial versions, current port state
- `GET /api/ports` — Enumerates Windows COM ports (`?probe=true` checks busy/driver status)
- `POST /api/ports/probe` — Tests port availability without altering indicator configuration
- `POST /api/connect` — Opens selected COM port with user-configured baud/framing settings
- `POST /api/disconnect` — Cleanly closes serial handle and releases the COM port
- `GET /api/status` — Current serial connection status and byte counter
- `WS /ws/serial` — Continuous stream of raw serial frames (`base64`, `hex`, `ascii`, `timestampMs`)
