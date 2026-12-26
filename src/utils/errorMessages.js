/**
 * Standardized diagnostic error mapping for WEIGHGO hardware, browser, bridge, and cloud errors.
 */

export const ERROR_CATALOG = {
  SERIAL_API_UNAVAILABLE: {
    code: 'SERIAL_API_UNAVAILABLE',
    title: 'Web Serial API Unavailable',
    message:
      'Web Serial API is not available in this browser or security context. Direct browser serial ports require Google Chrome or Microsoft Edge over HTTPS (or localhost).',
    steps: [
      'Open WEIGHGO in Google Chrome or Microsoft Edge on the Windows computer.',
      'Ensure the site URL uses HTTPS (https://weighgo.vercel.app) or http://localhost.',
      'Alternatively, switch to Python Local Bridge mode to connect via PySerial + WebSocket.',
    ],
  },
  BROWSER_NOT_SUPPORTED: {
    code: 'BROWSER_NOT_SUPPORTED',
    title: 'Browser Not Supported for Web Serial',
    message:
      'This browser does not implement navigator.serial (Firefox and Safari do not support Web Serial API).',
    steps: [
      'Use Google Chrome (89+) or Microsoft Edge (89+) for direct Web Serial communication.',
      'Or run the WEIGHGO Python Local Serial Bridge on the Windows PC and connect in Bridge Mode.',
    ],
  },
  PERMISSION_DENIED: {
    code: 'PERMISSION_DENIED',
    title: 'Serial Port Permission Denied',
    message: 'Serial port selection was cancelled or OS/browser permission to open the port was denied.',
    steps: [
      'Click CONNECT WEIGHBRIDGE and select your serial adapter in the browser prompt.',
      'Verify Windows user account permissions and USB-to-serial driver status in Device Manager.',
    ],
  },
  NO_COM_PORT_DETECTED: {
    code: 'NO_COM_PORT_DETECTED',
    title: 'No Serial Ports Detected',
    message:
      'No serial communication ports detected. Check the cable, USB adapter and Windows Device Manager.',
    steps: [
      'Inspect the physical serial cable between the weighing indicator and the Windows CPU.',
      'Open Windows Device Manager (Win + X -> Device Manager) and expand Ports (COM & LPT).',
      'If a yellow warning icon appears on the USB-to-serial adapter, reinstall the adapter driver (FTDI / CH340 / CP210x / PL2303).',
    ],
  },
  DEVICE_DISCONNECTED: {
    code: 'DEVICE_DISCONNECTED',
    title: 'Weighbridge Serial Device Disconnected',
    message: 'The active serial port disconnected unexpectedly or the USB adapter was unplugged.',
    steps: [
      'Verify cable seating at both the weighbridge indicator and the Windows computer.',
      'Click Refresh Port List and reconnect once the COM port reappears.',
    ],
  },
  PORT_BUSY: {
    code: 'PORT_BUSY',
    title: 'Serial Port Busy / Occupied',
    message:
      'Port is currently in use by another application. Close the existing weighbridge software and retry.',
    steps: [
      'Check if the college’s existing desktop weighbridge software is currently open and reading the COM port.',
      'Close the existing weighbridge application cleanly (do not force-kill if a ticket is mid-save).',
      'Click Retry Connection in WEIGHGO.',
    ],
  },
  INCORRECT_BAUD_RATE: {
    code: 'INCORRECT_BAUD_RATE',
    title: 'Possible Baud Rate or Framing Mismatch',
    message:
      'Incoming bytes contain repeated framing errors or unprintable garbled symbols, which commonly indicates a mismatched baud rate, data bits, parity, or stop bits.',
    steps: [
      'Open Settings or Serial Device Manager and test standard baud rates (9600, 4800, 2400, 19200, 38400, 115200).',
      'Check Data Bits (7 vs 8) and Parity (None vs Even vs Odd) in the existing weighbridge software or indicator manual.',
      'Do NOT alter indicator calibration settings.',
    ],
  },
  INVALID_SERIAL_DATA: {
    code: 'INVALID_SERIAL_DATA',
    title: 'Invalid or Unparseable Serial Frame',
    message: 'Bytes were received from the port, but the frame failed numeric or framing validation.',
    steps: [
      'Inspect raw bytes in Live Weight Monitor -> HEX Mode to verify exact frame boundaries (CR, LF, CRLF, STX/ETX).',
      'Adjust the delimiter or parser rule to match the observed indicator frame structure.',
    ],
  },
  UNKNOWN_PACKET_FORMAT: {
    code: 'UNKNOWN_PACKET_FORMAT',
    title: 'Protocol Not Configured',
    message: 'RAW DATA RECEIVED – PROTOCOL NOT CONFIGURED',
    steps: [
      'Open Live Weight Monitor to view incoming ASCII and HEX frames.',
      'Click any received packet to inspect byte offsets and configure the Modular Protocol Parser.',
    ],
  },
  PYTHON_BRIDGE_UNAVAILABLE: {
    code: 'PYTHON_BRIDGE_UNAVAILABLE',
    title: 'Python Local Serial Bridge Unavailable',
    message:
      'Cannot reach the WEIGHGO Python Local Serial Bridge on localhost. Direct Windows COM port enumeration requires the bridge running on the PC connected to the indicator.',
    steps: [
      'On the college Windows PC, open Command Prompt in python-bridge/ and run: python bridge.py (or start-bridge.bat).',
      'Verify the bridge HTTP/WebSocket URL in Settings (default: http://localhost:8765).',
      'Or switch to Web Serial API mode in Chrome/Edge if no local Python installation is available.',
    ],
  },
  FIREBASE_CONNECTION_FAILURE: {
    code: 'FIREBASE_CONNECTION_FAILURE',
    title: 'Firebase Cloud Sync Unavailable',
    message:
      'Could not connect to Firebase Firestore or Firebase environment variables are not configured.',
    steps: [
      'Check internet connectivity and verify VITE_FIREBASE_* variables in .env or Vercel Project Settings.',
      'Ensure you are signed in on the WEIGHGO Login page to read/write Cloud Firestore records.',
      'Live serial hardware monitoring still works locally without cloud sync.',
    ],
  },
};

export function mapWebSerialError(err) {
  const name = err?.name || '';
  const msg = String(err?.message || err || '');
  const lower = msg.toLowerCase();

  if (name === 'NotFoundError') {
    return {
      ...ERROR_CATALOG.PERMISSION_DENIED,
      rawError: msg,
    };
  }
  if (name === 'SecurityError' || lower.includes('permission') || lower.includes('not allowed')) {
    return {
      ...ERROR_CATALOG.PERMISSION_DENIED,
      rawError: msg,
    };
  }
  if (
    name === 'InvalidStateError' ||
    name === 'NetworkError' ||
    lower.includes('already open') ||
    lower.includes('failed to open') ||
    lower.includes('access denied') ||
    lower.includes('in use') ||
    lower.includes('busy')
  ) {
    return {
      ...ERROR_CATALOG.PORT_BUSY,
      rawError: msg,
    };
  }
  if (lower.includes('disconnected') || lower.includes('device has been lost')) {
    return {
      ...ERROR_CATALOG.DEVICE_DISCONNECTED,
      rawError: msg,
    };
  }
  return {
    code: 'SERIAL_ERROR',
    title: 'Serial Communication Error',
    message: msg || 'Unexpected serial port error occurred.',
    steps: [
      'Check cable connection and Windows Device Manager.',
      'Verify no other weighbridge application holds the port.',
      'Disconnect and reconnect the serial device.',
    ],
    rawError: msg,
  };
}
