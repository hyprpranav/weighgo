import { checkBridgeHealth } from './pythonBridgeClient';

function detectDeviceFormFactor() {
  const ua = navigator.userAgent || '';
  if (/Mobi|Android|iPhone|iPad|iPod/i.test(ua)) {
    return 'Mobile';
  }
  return 'Desktop/PC';
}

/**
 * Collects real client environment telemetry (Public IP when online, Device type, Browser/OS,
 * and Windows Hostname/Local IP/MAC when the Python Local Serial Bridge is running).
 * Never fabricates MAC addresses or IPs when inaccessible due to browser sandboxing.
 */
export async function collectSystemTelemetry(bridgeHttpUrl) {
  let publicIp = 'Unavailable';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch('https://api.ipify.org?format=json', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      if (json?.ip) publicIp = json.ip;
    }
  } catch {
    // Offline or blocked
  }

  const deviceType = detectDeviceFormFactor();
  let hostname = window.location.hostname || 'BrowserClient';
  let localIp = 'Browser Sandbox (Use Bridge)';
  let macAddress = 'Unavailable (Browser Sandbox)';
  let osLabel = navigator.userAgentData?.platform || navigator.platform || 'Unknown OS';

  if (bridgeHttpUrl) {
    try {
      const health = await checkBridgeHealth(bridgeHttpUrl);
      const sys = health?.systemInfo;
      if (sys) {
        if (sys.hostname) hostname = sys.hostname;
        if (sys.primaryLocalIp) localIp = sys.primaryLocalIp;
        if (sys.macAddress) macAddress = sys.macAddress;
        if (sys.os) osLabel = sys.os;
      }
    } catch {
      // Python bridge not running on this device
    }
  }

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  return {
    publicIp,
    localIp,
    macAddress,
    hostname,
    deviceType,
    osLabel,
    timezone,
    origin: window.location.origin,
    userAgent: navigator.userAgent.slice(0, 140),
  };
}
