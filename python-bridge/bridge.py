"""
WEIGHGO - Local Windows Serial Bridge (PySerial + FastAPI + WebSocket)

Runs locally on the Windows computer physically connected to the existing
industrial weighbridge indicator. Exposes real Windows COM ports, reads live
serial bytes continuously without modifying indicator settings or killing other
applications, and forwards ASCII + HEX + Base64 frames over localhost WebSocket.
"""

from __future__ import annotations

import argparse
import asyncio
import atexit
import base64
import logging
import os
import platform
import re
import socket
import subprocess
import sys
import threading
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set

import serial
import serial.tools.list_ports
import uvicorn
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

logging.basicConfig(
    level=logging.INFO,
    format="[%(asctime)s] [WEIGHGO-BRIDGE] %(levelname)s: %(message)s",
)
logger = logging.getLogger("weighgo.bridge")

PARITY_MAP = {
    "none": serial.PARITY_NONE,
    "even": serial.PARITY_EVEN,
    "odd": serial.PARITY_ODD,
    "mark": serial.PARITY_MARK,
    "space": serial.PARITY_SPACE,
}

STOPBITS_MAP = {
    1: serial.STOPBITS_ONE,
    1.5: serial.STOPBITS_ONE_POINT_FIVE,
    2: serial.STOPBITS_TWO,
}

BYTESIZE_MAP = {
    5: serial.FIVEBITS,
    6: serial.SIXBITS,
    7: serial.SEVENBITS,
    8: serial.EIGHTBITS,
}


class ConnectRequest(BaseModel):
    port: str = Field(..., min_length=1, max_length=64)
    baudRate: int = Field(default=9600, ge=300, le=921600)
    dataBits: int = Field(default=8)
    parity: str = Field(default="none")
    stopBits: float = Field(default=1)
    flowControl: str = Field(default="none")


class ProbeRequest(BaseModel):
    port: Optional[str] = None


def classify_serial_exception(exc: Exception, port_name: str) -> Dict[str, Any]:
    msg = str(exc)
    lower = msg.lower()

    if (
        isinstance(exc, PermissionError)
        or "access is denied" in lower
        or "permissionerror" in lower
        or "resource busy" in lower
        or "errno 13" in lower
        or "winerror 5" in lower
        or "already open" in lower
        or "in use" in lower
    ):
        return {
            "status_code": 409,
            "code": "PORT_BUSY",
            "message": "Port is currently in use by another application. Close the existing weighbridge software and retry.",
            "detail": msg,
        }

    if (
        isinstance(exc, FileNotFoundError)
        or "cannot find the file specified" in lower
        or "no such file" in lower
        or "winerror 2" in lower
    ):
        return {
            "status_code": 404,
            "code": "PORT_NOT_FOUND",
            "message": f"COM port {port_name} was not found. Check cable connection and Windows Device Manager.",
            "detail": msg,
        }

    if "timeout" in lower or "semaphore" in lower:
        return {
            "status_code": 504,
            "code": "CONNECTION_TIMEOUT",
            "message": f"Timed out attempting to open {port_name}. Check driver status in Windows Device Manager.",
            "detail": msg,
        }

    return {
        "status_code": 500,
        "code": "DRIVER_OR_SERIAL_ERROR",
        "message": f"Failed to open {port_name}: {msg}",
        "detail": msg,
    }


def format_vid_pid(val: Optional[int]) -> Optional[str]:
    if val is None:
        return None
    return f"0x{val:04X}"


def get_system_network_info() -> Dict[str, Any]:
    """Collect real hostname, LAN IPv4 addresses, and hardware MAC address without inventing values."""
    hostname = socket.gethostname()
    local_ips: List[str] = []
    try:
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and ip not in local_ips:
                local_ips.append(ip)
    except Exception:
        pass

    mac_address = ""
    if sys.platform.startswith("win"):
        try:
            out = subprocess.check_output(["getmac", "/FO", "CSV", "/NH"], text=True, timeout=2)
            for line in out.splitlines():
                match = re.search(r"([0-9A-Fa-f]{2}(?:-[0-9A-Fa-f]{2}){5})", line)
                if match and "N/A" not in line:
                    mac_address = match.group(1).replace("-", ":").upper()
                    break
        except Exception:
            pass

    if not mac_address:
        node = uuid.getnode()
        # Only report MAC if multicast/locally-administered random fallback bit is NOT set
        if ((node >> 40) & 1) == 0:
            mac_address = ":".join(f"{(node >> ele) & 0xFF:02X}" for ele in range(40, -1, -8))

    return {
        "hostname": hostname,
        "localIps": local_ips,
        "primaryLocalIp": local_ips[0] if local_ips else "",
        "macAddress": mac_address or "Unavailable",
        "os": f"{platform.system()} {platform.release()}",
    }


def serialize_port_info(port_info: Any, active_port: Optional[str], status_override: Optional[str] = None) -> Dict[str, Any]:
    is_active = active_port is not None and port_info.device.upper() == active_port.upper()
    status = "Connected (WEIGHGO)" if is_active else (status_override or "Available")
    return {
        "port": port_info.device,
        "device": port_info.name or port_info.device,
        "description": port_info.description or "Detected Serial Port",
        "hwid": port_info.hwid or "",
        "vid": format_vid_pid(getattr(port_info, "vid", None)),
        "pid": format_vid_pid(getattr(port_info, "pid", None)),
        "manufacturer": getattr(port_info, "manufacturer", None) or "",
        "product": getattr(port_info, "product", None) or "",
        "serial_number": getattr(port_info, "serial_number", None) or "",
        "interface": getattr(port_info, "interface", None) or "",
        "status": status,
    }


class SerialBridgeManager:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._serial: Optional[serial.Serial] = None
        self._reader_thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()
        self._clients: Set[WebSocket] = set()
        self._loop: Optional[asyncio.AbstractEventLoop] = None

        self.current_port: Optional[str] = None
        self.current_config: Optional[Dict[str, Any]] = None
        self.current_description: str = ""
        self.connected_at: Optional[str] = None
        self.bytes_received: int = 0
        self.last_error: Optional[Dict[str, Any]] = None

    def set_event_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    def register_ws(self, ws: WebSocket) -> None:
        self._clients.add(ws)

    def unregister_ws(self, ws: WebSocket) -> None:
        self._clients.discard(ws)

    def _broadcast_sync(self, payload: Dict[str, Any]) -> None:
        if not self._loop or not self._clients:
            return
        for ws in list(self._clients):
            try:
                asyncio.run_coroutine_threadsafe(ws.send_json(payload), self._loop)
            except Exception:
                self._clients.discard(ws)

    def list_ports(self, probe: bool = False) -> List[Dict[str, Any]]:
        ports = sorted(serial.tools.list_ports.comports(), key=lambda p: p.device)
        results: List[Dict[str, Any]] = []
        with self._lock:
            active = self.current_port
        for p in ports:
            status_override = None
            if probe and (not active or p.device.upper() != active.upper()):
                status_override = self._probe_single_port(p.device)
            results.append(serialize_port_info(p, active, status_override))
        return results

    def _probe_single_port(self, port_name: str) -> str:
        try:
            test_ser = serial.Serial()
            test_ser.port = port_name
            test_ser.baudrate = 9600
            test_ser.timeout = 0.1
            test_ser.dsrdtr = False
            test_ser.rtscts = False
            test_ser.open()
            test_ser.close()
            return "Available"
        except Exception as exc:
            classified = classify_serial_exception(exc, port_name)
            if classified["code"] == "PORT_BUSY":
                return "Port Busy (In Use)"
            if classified["code"] == "PORT_NOT_FOUND":
                return "Not Found"
            return f"Error ({classified['code']})"

    def connect(self, req: ConnectRequest) -> Dict[str, Any]:
        parity_key = req.parity.lower()
        if parity_key not in PARITY_MAP:
            raise HTTPException(status_code=400, detail=f"Invalid parity: {req.parity}")
        if req.dataBits not in BYTESIZE_MAP:
            raise HTTPException(status_code=400, detail=f"Invalid dataBits: {req.dataBits}")
        if req.stopBits not in STOPBITS_MAP:
            raise HTTPException(status_code=400, detail=f"Invalid stopBits: {req.stopBits}")

        self.disconnect()

        rtscts = req.flowControl.lower() == "hardware"
        try:
            ser = serial.Serial(
                port=req.port,
                baudrate=req.baudRate,
                bytesize=BYTESIZE_MAP[req.dataBits],
                parity=PARITY_MAP[parity_key],
                stopbits=STOPBITS_MAP[req.stopBits],
                rtscts=rtscts,
                xonxoff=False,
                dsrdtr=False,
                timeout=0.1,
            )
        except Exception as exc:
            info = classify_serial_exception(exc, req.port)
            self.last_error = info
            raise HTTPException(status_code=info["status_code"], detail=info)

        matching = [p for p in serial.tools.list_ports.comports() if p.device.upper() == req.port.upper()]
        desc = matching[0].description if matching else req.port

        with self._lock:
            self._serial = ser
            self._stop_event.clear()
            self.current_port = req.port
            self.current_description = desc
            self.current_config = req.model_dump()
            self.connected_at = datetime.now(timezone.utc).isoformat()
            self.bytes_received = 0
            self.last_error = None

            self._reader_thread = threading.Thread(
                target=self._read_loop,
                name=f"weighgo-serial-{req.port}",
                daemon=True,
            )
            self._reader_thread.start()

        logger.info("Opened %s (%s) at %d baud", req.port, desc, req.baudRate)
        return {
            "connected": True,
            "port": req.port,
            "description": desc,
            "config": self.current_config,
            "connectedAt": self.connected_at,
        }

    def disconnect(self) -> Dict[str, Any]:
        self._stop_event.set()
        thread_to_join: Optional[threading.Thread] = None

        with self._lock:
            ser = self._serial
            self._serial = None
            thread_to_join = self._reader_thread
            self._reader_thread = None
            prev_port = self.current_port
            self.current_port = None
            self.current_config = None
            self.current_description = ""
            self.connected_at = None

        if ser is not None:
            try:
                if ser.is_open:
                    ser.close()
            except Exception as exc:
                logger.warning("Error closing serial handle: %s", exc)

        if thread_to_join is not None and thread_to_join.is_alive():
            thread_to_join.join(timeout=1.5)

        if prev_port:
            logger.info("Released serial port %s", prev_port)

        return {"connected": False, "releasedPort": prev_port}

    def _read_loop(self) -> None:
        while not self._stop_event.is_set():
            with self._lock:
                ser = self._serial
                port_name = self.current_port or ""
            if ser is None or not ser.is_open:
                break

            try:
                waiting = ser.in_waiting
                chunk = ser.read(waiting if waiting > 0 else 1)
                if chunk:
                    ts_ms = int(time.time() * 1000)
                    with self._lock:
                        self.bytes_received += len(chunk)
                    hex_str = " ".join(f"{b:02X}" for b in chunk)
                    ascii_str = "".join(chr(b) if 32 <= b <= 126 else "" for b in chunk)
                    b64_str = base64.b64encode(chunk).decode("ascii")
                    self._broadcast_sync(
                        {
                            "type": "data",
                            "port": port_name,
                            "timestampMs": ts_ms,
                            "byteCount": len(chunk),
                            "hex": hex_str,
                            "ascii": ascii_str,
                            "base64": b64_str,
                        }
                    )
            except Exception as exc:
                if self._stop_event.is_set():
                    break
                logger.error("Serial read error on %s: %s", port_name, exc)
                err_payload = {
                    "type": "error",
                    "code": "DEVICE_DISCONNECTED",
                    "message": f"Serial device {port_name} disconnected or read failed: {exc}",
                }
                self.last_error = err_payload
                self._broadcast_sync(err_payload)
                self.disconnect()
                break

    def status(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "connected": self._serial is not None and self._serial.is_open,
                "port": self.current_port,
                "description": self.current_description,
                "config": self.current_config,
                "connectedAt": self.connected_at,
                "bytesReceived": self.bytes_received,
                "lastError": self.last_error,
            }


manager = SerialBridgeManager()
atexit.register(manager.disconnect)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    manager.set_event_loop(asyncio.get_running_loop())
    yield
    manager.disconnect()


app = FastAPI(
    title="WEIGHGO Python Local Serial Bridge",
    version="1.0.0",
    description="Localhost PySerial + WebSocket bridge for WEIGHGO Smart Weighbridge System.",
    lifespan=lifespan,
)

default_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "https://weighgo.vercel.app",
]
extra_origins = [o.strip() for o in os.getenv("WEIGHGO_ALLOWED_ORIGINS", "").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=default_origins + extra_origins,
    allow_origin_regex=r"^https://.*\.vercel\.app$",
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/api/health")
def get_health() -> Dict[str, Any]:
    return {
        "service": "WEIGHGO Python Local Serial Bridge",
        "status": "ok",
        "pythonVersion": sys.version.split()[0],
        "pyserialVersion": getattr(serial, "__version__", "unknown"),
        "platform": sys.platform,
        "systemInfo": get_system_network_info(),
        "serialStatus": manager.status(),
    }


@app.get("/api/system-info")
def get_system_info() -> Dict[str, Any]:
    return get_system_network_info()


@app.get("/api/ports")
def get_ports(probe: bool = False) -> Dict[str, Any]:
    ports = manager.list_ports(probe=probe)
    return {
        "count": len(ports),
        "ports": ports,
        "message": (
            None
            if ports
            else "No serial communication ports detected. Check the cable, USB adapter and Windows Device Manager."
        ),
    }


@app.post("/api/ports/probe")
def probe_ports(req: ProbeRequest) -> Dict[str, Any]:
    if req.port:
        return {"port": req.port, "status": manager._probe_single_port(req.port)}
    ports = manager.list_ports(probe=True)
    return {"count": len(ports), "ports": ports}


@app.post("/api/connect")
def post_connect(req: ConnectRequest):
    try:
        return manager.connect(req)
    except HTTPException as exc:
        detail = exc.detail if isinstance(exc.detail, dict) else {"code": "CONNECT_ERROR", "message": str(exc.detail)}
        return JSONResponse(status_code=exc.status_code, content=detail)


@app.post("/api/disconnect")
def post_disconnect() -> Dict[str, Any]:
    return manager.disconnect()


@app.get("/api/status")
def get_status() -> Dict[str, Any]:
    return manager.status()


@app.websocket("/ws/serial")
async def websocket_serial(websocket: WebSocket) -> None:
    await websocket.accept()
    manager.register_ws(websocket)
    try:
        await websocket.send_json({"type": "status", **manager.status()})
        while True:
            # Keep socket alive and respond to optional ping frames
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"type": "pong", "ts": int(time.time() * 1000)})
    except WebSocketDisconnect:
        manager.unregister_ws(websocket)
    except Exception:
        manager.unregister_ws(websocket)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run WEIGHGO Local Python Serial Bridge")
    parser.add_argument("--host", default="127.0.0.1", help="Bind host (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8765, help="Bind port (default: 8765)")
    parser.add_argument("--ssl-certfile", default=None, help="Optional SSL cert for wss://")
    parser.add_argument("--ssl-keyfile", default=None, help="Optional SSL key for wss://")
    args = parser.parse_args()

    logger.info("Starting WEIGHGO Bridge on %s:%d", args.host, args.port)
    uvicorn.run(
        app,
        host=args.host,
        port=args.port,
        ssl_certfile=args.ssl_certfile,
        ssl_keyfile=args.ssl_keyfile,
        log_level="info",
    )


if __name__ == "__main__":
    main()
