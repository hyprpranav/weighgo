/**
 * Client for the optional WEIGHGO Python Local Serial Bridge (PySerial + FastAPI + WebSocket)
 * running on the Windows computer connected to the weighbridge indicator.
 */

export const DEFAULT_BRIDGE_HTTP_URL =
  import.meta.env?.VITE_BRIDGE_HTTP_URL || 'http://127.0.0.1:8765';
export const DEFAULT_BRIDGE_WS_URL =
  import.meta.env?.VITE_BRIDGE_WS_URL || 'ws://127.0.0.1:8765/ws/serial';

async function fetchJson(url, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = { ...options.headers };
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers,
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
        'Python local serial bridge is unreachable. Ensure WEIGHGO-Bridge.exe or bridge.py is running on the Windows PC.'
      );
      netErr.code = 'PYTHON_BRIDGE_UNAVAILABLE';
      throw netErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function normalizeBridgeUrl(url) {
  const trimmed = String(url || '').trim().replace(/\/$/, '');
  if (!trimmed) return DEFAULT_BRIDGE_HTTP_URL;
  return trimmed.replace('://localhost:', '://127.0.0.1:');
}

export function deriveWsUrlFromHttp(httpUrl) {
  try {
    const parsed = new URL(normalizeBridgeUrl(httpUrl));
    const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProtocol}//${parsed.host}/ws/serial`;
  } catch {
    return DEFAULT_BRIDGE_WS_URL;
  }
}

export async function checkBridgeHealth(httpUrl = DEFAULT_BRIDGE_HTTP_URL) {
  return fetchJson(`${normalizeBridgeUrl(httpUrl)}/api/health`, {}, 2500);
}

export async function listWindowsComPorts(httpUrl = DEFAULT_BRIDGE_HTTP_URL) {
  return fetchJson(`${normalizeBridgeUrl(httpUrl)}/api/ports`);
}

export async function probeWindowsComPorts(httpUrl = DEFAULT_BRIDGE_HTTP_URL, port = null) {
  return fetchJson(
    `${normalizeBridgeUrl(httpUrl)}/api/ports/probe`,
    {
      method: 'POST',
      body: JSON.stringify(port ? { port } : {}),
    },
    8000
  );
}

export async function connectBridgePort(httpUrl, payload) {
  return fetchJson(
    `${normalizeBridgeUrl(httpUrl)}/api/connect`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    6000
  );
}

export async function disconnectBridgePort(httpUrl) {
  return fetchJson(`${normalizeBridgeUrl(httpUrl)}/api/disconnect`, {
    method: 'POST',
  });
}

export async function getBridgeStatus(httpUrl = DEFAULT_BRIDGE_HTTP_URL) {
  return fetchJson(`${normalizeBridgeUrl(httpUrl)}/api/status`);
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
