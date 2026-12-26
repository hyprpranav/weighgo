/**
 * Client for the optional WEIGHGO Python Local Serial Bridge (PySerial + FastAPI + WebSocket)
 * running on the Windows computer connected to the weighbridge indicator.
 */

export const DEFAULT_BRIDGE_HTTP_URL =
  import.meta.env.VITE_BRIDGE_HTTP_URL || 'http://localhost:8765';
export const DEFAULT_BRIDGE_WS_URL =
  import.meta.env.VITE_BRIDGE_WS_URL || 'ws://localhost:8765/ws/serial';

async function fetchJson(url, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detailObj = typeof data?.detail === 'object' && data.detail !== null ? data.detail : null;
      const errMsg =
        data?.message ||
        detailObj?.message ||
        (typeof data?.detail === 'string' ? data.detail : null) ||
        `Bridge HTTP ${res.status}`;
      const error = new Error(errMsg);
      error.code = data?.code || detailObj?.code || `HTTP_${res.status}`;
      error.details = detailObj || data;
      throw error;
    }
    return data;
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('Python bridge connection timed out.');
      timeoutErr.code = 'CONNECTION_TIMEOUT';
      throw timeoutErr;
    }
    if (!err.code) {
      const netErr = new Error(
        'Python local serial bridge is unreachable. Ensure bridge.py is running on the Windows PC.'
      );
      netErr.code = 'PYTHON_BRIDGE_UNAVAILABLE';
      throw netErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function deriveWsUrlFromHttp(httpUrl) {
  try {
    const parsed = new URL(httpUrl);
    const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProtocol}//${parsed.host}/ws/serial`;
  } catch {
    return DEFAULT_BRIDGE_WS_URL;
  }
}

export async function checkBridgeHealth(httpUrl = DEFAULT_BRIDGE_HTTP_URL) {
  return fetchJson(`${httpUrl.replace(/\/$/, '')}/api/health`);
}

export async function listWindowsComPorts(httpUrl = DEFAULT_BRIDGE_HTTP_URL) {
  return fetchJson(`${httpUrl.replace(/\/$/, '')}/api/ports`);
}

export async function connectBridgePort(httpUrl, payload) {
  return fetchJson(`${httpUrl.replace(/\/$/, '')}/api/connect`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }, 6000);
}

export async function disconnectBridgePort(httpUrl) {
  return fetchJson(`${httpUrl.replace(/\/$/, '')}/api/disconnect`, {
    method: 'POST',
  });
}

export async function getBridgeStatus(httpUrl = DEFAULT_BRIDGE_HTTP_URL) {
  return fetchJson(`${httpUrl.replace(/\/$/, '')}/api/status`);
}

export function openBridgeWebSocket(wsUrl, { onMessage, onOpen, onClose, onError }) {
  const ws = new WebSocket(wsUrl);
  ws.onopen = () => onOpen?.();
  ws.onclose = (ev) => onClose?.(ev);
  ws.onerror = (ev) => onError?.(ev);
  ws.onmessage = (ev) => {
    try {
      const parsed = JSON.parse(ev.data);
      onMessage?.(parsed);
    } catch {
      // Ignore malformed non-JSON frame
    }
  };
  return ws;
}
