import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_PROTOCOL_CONFIG,
  DEFAULT_SERIAL_CONFIG,
  SerialPacketizer,
  parseWeightPacket,
} from '../utils/serialParser';
import { ERROR_CATALOG, mapWebSerialError } from '../utils/errorMessages';
import {
  DEFAULT_BRIDGE_HTTP_URL,
  checkBridgeHealth,
  connectBridgePort,
  deriveWsUrlFromHttp,
  disconnectBridgePort,
  listWindowsComPorts,
  openBridgeWebSocket,
} from '../services/pythonBridgeClient';
import { saveDeviceLog } from '../services/firestoreService';
import { useAuth } from './AuthContext';

const SerialContext = createContext(null);

const STORAGE_KEYS = {
  serialConfig: 'weighgo_serial_config_v1',
  protocolConfig: 'weighgo_protocol_config_v1',
  bridgeHttpUrl: 'weighgo_bridge_http_v1',
  displayUnit: 'weighgo_display_unit_v1',
  deviceLogs: 'weighgo_device_logs_v1',
};

function readStorageJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function readStorageArray(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function base64ToUint8Array(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function isGarbledChunk(bytes) {
  if (!bytes || bytes.length < 4) return false;
  let unusual = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    const allowedCtrl = b === 0x02 || b === 0x03 || b === 0x09 || b === 0x0a || b === 0x0d;
    const printableAscii = b >= 0x20 && b <= 0x7e;
    if (!allowedCtrl && !printableAscii) unusual += 1;
  }
  return unusual / bytes.length > 0.45;
}

export function SerialProvider({ children }) {
  const { user } = useAuth();

  // Mode: 'WEB_SERIAL' | 'PYTHON_BRIDGE'
  const [transportMode, setTransportMode] = useState('WEB_SERIAL');

  // Serial Port Configuration (Test defaults only)
  const [serialConfig, setSerialConfig] = useState(() =>
    readStorageJson(STORAGE_KEYS.serialConfig, { portName: '', ...DEFAULT_SERIAL_CONFIG })
  );

  // Protocol Parser Configuration (Default: UNCONFIGURED)
  const [protocolConfig, setProtocolConfig] = useState(() =>
    readStorageJson(STORAGE_KEYS.protocolConfig, DEFAULT_PROTOCOL_CONFIG)
  );

  const [displayUnit, setDisplayUnit] = useState(
    () => localStorage.getItem(STORAGE_KEYS.displayUnit) || 'KG'
  );

  // Bridge configuration & health
  const [bridgeHttpUrl, setBridgeHttpUrl] = useState(
    () => localStorage.getItem(STORAGE_KEYS.bridgeHttpUrl) || DEFAULT_BRIDGE_HTTP_URL
  );
  const [bridgeHealth, setBridgeHealth] = useState({
    reachable: false,
    checking: false,
    info: null,
    error: null,
    lastCheckedAt: null,
  });

  // 1. STATE ONE: Detected Windows COM Ports (ONLY from Python Bridge)
  const [detectedComPorts, setDetectedComPorts] = useState([]);
  const [comScanStatus, setComScanStatus] = useState('IDLE'); // IDLE | SCANNING | DONE | EMPTY | ERROR
  const [lastComScanAt, setLastComScanAt] = useState(null);

  // 2. STATE TWO: Browser-Authorized Web Serial Ports (ONLY from navigator.serial.getPorts())
  const [authorizedWebPorts, setAuthorizedWebPorts] = useState([]);
  const [selectedWebPortIndex, setSelectedWebPortIndex] = useState(0);

  // 3. STATE THREE: Actively Connected Serial Port
  const [activeConnection, setActiveConnection] = useState(null);
  const [isConnecting, setIsConnecting] = useState(false);

  // Live Serial Stream Data & Parsed Hardware Weight
  const [rawPackets, setRawPackets] = useState([]);
  const [bytesReceived, setBytesReceived] = useState(0);
  const [packetsReceived, setPacketsReceived] = useState(0);
  const [lastPacketAt, setLastPacketAt] = useState(null);
  const [pendingBufferBytes, setPendingBufferBytes] = useState(0);
  const [latestParsedReading, setLatestParsedReading] = useState(null);
  const [baudMismatchWarning, setBaudMismatchWarning] = useState(false);

  // Optional dashboard Gross/Tare reference captures (from hardware only)
  const [sessionGrossKg, setSessionGrossKg] = useState(null);
  const [sessionGrossSource, setSessionGrossSource] = useState(null);
  const [sessionTareKg, setSessionTareKg] = useState(null);
  const [sessionTareSource, setSessionTareSource] = useState(null);

  // Diagnostics Error State & Event Logs
  const [errorState, setErrorState] = useState(null);
  const [deviceLogs, setDeviceLogs] = useState(() => readStorageArray(STORAGE_KEYS.deviceLogs));

  // Separate Simulation Mode (NEVER mixed with hardware readings)
  const [isSimulationMode, setIsSimulationMode] = useState(false);
  const [simulationReading, setSimulationReading] = useState({
    weightKg: 18420,
    stability: 'STABLE',
    weightType: 'GROSS',
    rawAscii: 'SIM,ST,GS,+0018420,kg',
    rawHex: '53 49 4D 2C 53 54 2C 47 53 2C 2B 30 30 31 38 34 32 30 2C 6B 67',
    timestampIso: new Date().toISOString(),
  });

  // Mutable refs for active streams & latest configs
  const webPortRef = useRef(null);
  const webReaderRef = useRef(null);
  const webReadAbortRef = useRef(false);
  const bridgeWsRef = useRef(null);
  const packetizerRef = useRef(
    new SerialPacketizer(protocolConfig.delimiterMode, protocolConfig.customDelimiterHex)
  );
  const protocolRef = useRef(protocolConfig);
  const garbledStreakRef = useRef(0);

  useEffect(() => {
    protocolRef.current = protocolConfig;
    packetizerRef.current.setDelimiters(
      protocolConfig.delimiterMode,
      protocolConfig.customDelimiterHex
    );
  }, [protocolConfig]);

  const appendDeviceLog = useCallback(
    async ({ eventType, level = 'INFO', message, deviceId = '', portName = '', transport = 'SYSTEM', errorCode = '' }) => {
      const entry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        eventType,
        level,
        message,
        deviceId,
        portName,
        transport,
        errorCode,
        createdAt: new Date().toISOString(),
      };
      setDeviceLogs((prev) => {
        const next = [entry, ...prev].slice(0, 200);
        try {
          localStorage.setItem(STORAGE_KEYS.deviceLogs, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });

      if (user) {
        try {
          await saveDeviceLog(user, entry);
        } catch {
          // Non-blocking cloud log failure
        }
      }
    },
    [user]
  );

  const webSerialSupported = typeof navigator !== 'undefined' && 'serial' in navigator;
  const isSecureContextReady = typeof window !== 'undefined' ? window.isSecureContext : false;

  const processIncomingChunk = useCallback((bytes, timestampMs = Date.now()) => {
    if (!bytes || bytes.length === 0) return;

    if (isGarbledChunk(bytes)) {
      garbledStreakRef.current += 1;
      if (garbledStreakRef.current >= 4) {
        setBaudMismatchWarning(true);
      }
    } else {
      garbledStreakRef.current = 0;
      setBaudMismatchWarning(false);
    }

    setBytesReceived((prev) => prev + bytes.length);
    const packets = packetizerRef.current.push(bytes, timestampMs);
    setPendingBufferBytes(packetizerRef.current.getPendingByteCount());

    if (packets.length === 0) return;

    const currentProto = protocolRef.current;
    const enriched = packets.map((pkt) => ({
      ...pkt,
      parsedResult: parseWeightPacket(pkt, currentProto),
    }));

    setPacketsReceived((prev) => prev + enriched.length);
    const lastPkt = enriched[enriched.length - 1];
    setLastPacketAt(lastPkt.timestampIso);

    setRawPackets((prev) => [...enriched.reverse(), ...prev].slice(0, 250));
    setLatestParsedReading({
      ...lastPkt.parsedResult,
      timestampIso: lastPkt.timestampIso,
      byteLength: lastPkt.byteLength,
    });

    setActiveConnection((prev) =>
      prev
        ? {
            ...prev,
            status: 'RECEIVING_DATA',
            lastPacketAt: lastPkt.timestampIso,
          }
        : prev
    );
  }, []);

  // Re-parse existing buffered packets when protocol config changes
  const updateProtocolConfig = useCallback(
    (nextConfig) => {
      const merged = { ...DEFAULT_PROTOCOL_CONFIG, ...nextConfig };
      setProtocolConfig(merged);
      localStorage.setItem(STORAGE_KEYS.protocolConfig, JSON.stringify(merged));
      setRawPackets((prev) => {
        const updated = prev.map((pkt) => ({
          ...pkt,
          parsedResult: parseWeightPacket(pkt, merged),
        }));
        if (updated.length > 0) {
          setLatestParsedReading({
            ...updated[0].parsedResult,
            timestampIso: updated[0].timestampIso,
            byteLength: updated[0].byteLength,
          });
        }
        return updated;
      });
      appendDeviceLog({
        eventType: 'PROTOCOL_UPDATED',
        level: 'INFO',
        message: `Protocol parser set to "${merged.name}" (${merged.mode}, delimiter: ${merged.delimiterMode}).`,
        transport: 'SYSTEM',
      });
    },
    [appendDeviceLog]
  );

  const saveSerialConfig = useCallback(
    (nextConfig) => {
      const merged = { ...serialConfig, ...nextConfig };
      setSerialConfig(merged);
      localStorage.setItem(STORAGE_KEYS.serialConfig, JSON.stringify(merged));
      appendDeviceLog({
        eventType: 'CONFIG_SAVED',
        level: 'INFO',
        message: `Serial settings saved: ${merged.baudRate} baud, ${merged.dataBits}-${merged.parity}-${merged.stopBits}, flow: ${merged.flowControl}.`,
        portName: merged.portName || '',
        transport: transportMode,
      });
    },
    [serialConfig, transportMode, appendDeviceLog]
  );

  const changeDisplayUnit = useCallback((unit) => {
    setDisplayUnit(unit);
    localStorage.setItem(STORAGE_KEYS.displayUnit, unit);
  }, []);

  const updateBridgeHttpUrl = useCallback((url) => {
    const clean = url.trim().replace(/\/$/, '') || DEFAULT_BRIDGE_HTTP_URL;
    setBridgeHttpUrl(clean);
    localStorage.setItem(STORAGE_KEYS.bridgeHttpUrl, clean);
  }, []);

  // Refresh Browser-Authorized Ports (navigator.serial.getPorts)
  const refreshAuthorizedWebPorts = useCallback(async () => {
    if (!webSerialSupported) {
      return [];
    }
    try {
      const ports = await navigator.serial.getPorts();
      const mapped = ports.map((port, idx) => {
        const info = port.getInfo ? port.getInfo() : {};
        const vid =
          info.usbVendorId !== undefined
            ? `0x${info.usbVendorId.toString(16).padStart(4, '0').toUpperCase()}`
            : null;
        const pid =
          info.usbProductId !== undefined
            ? `0x${info.usbProductId.toString(16).padStart(4, '0').toUpperCase()}`
            : null;
        return {
          index: idx,
          id: `webserial-${vid || 'native'}-${pid || 'port'}-${idx}`,
          label: vid ? `USB Serial Device (VID ${vid} / PID ${pid})` : `Authorized Serial Device #${idx + 1}`,
          vendorIdHex: vid,
          productIdHex: pid,
          portRef: port,
        };
      });
      setAuthorizedWebPorts(mapped);
      return mapped;
    } catch (err) {
      setErrorState(mapWebSerialError(err));
      return [];
    }
  }, [webSerialSupported]);

  // Explicit user gesture to authorize a port via browser picker
  const requestWebSerialPort = useCallback(async () => {
    if (!isSecureContextReady) {
      setErrorState(ERROR_CATALOG.SERIAL_API_UNAVAILABLE);
      return null;
    }
    if (!webSerialSupported) {
      setErrorState(ERROR_CATALOG.BROWSER_NOT_SUPPORTED);
      return null;
    }
    setErrorState(null);
    try {
      const chosenPort = await navigator.serial.requestPort();
      const updated = await refreshAuthorizedWebPorts();
      const idx = updated.findIndex((p) => p.portRef === chosenPort);
      const selectedIdx = idx >= 0 ? idx : 0;
      setSelectedWebPortIndex(selectedIdx);
      await appendDeviceLog({
        eventType: 'PORT_SCAN',
        level: 'INFO',
        message: 'User authorized a serial device via Web Serial browser picker.',
        deviceId: updated[selectedIdx]?.label || 'Web Serial Device',
        transport: 'WEB_SERIAL',
      });
      return { port: chosenPort, index: selectedIdx, meta: updated[selectedIdx] };
    } catch (err) {
      const mapped = mapWebSerialError(err);
      setErrorState(mapped);
      await appendDeviceLog({
        eventType: 'ERROR',
        level: 'WARN',
        message: mapped.message,
        transport: 'WEB_SERIAL',
        errorCode: mapped.code,
      });
      return null;
    }
  }, [isSecureContextReady, webSerialSupported, refreshAuthorizedWebPorts, appendDeviceLog]);

  // Clean Disconnect across either transport
  const disconnectDevice = useCallback(
    async ({ silent = false } = {}) => {
      webReadAbortRef.current = true;

      if (webReaderRef.current) {
        try {
          await webReaderRef.current.cancel();
        } catch {
          // Ignore cancel error
        }
        try {
          webReaderRef.current.releaseLock();
        } catch {
          // Ignore lock error
        }
        webReaderRef.current = null;
      }

      if (webPortRef.current) {
        try {
          await webPortRef.current.close();
        } catch {
          // Ignore close error if already closed
        }
        webPortRef.current = null;
      }

      if (bridgeWsRef.current) {
        try {
          bridgeWsRef.current.close();
        } catch {
          // Ignore WS close error
        }
        bridgeWsRef.current = null;
      }

      if (activeConnection?.transport === 'PYTHON_BRIDGE') {
        try {
          await disconnectBridgePort(bridgeHttpUrl);
        } catch {
          // Best effort release on bridge
        }
      }

      const prevInfo = activeConnection;
      setActiveConnection(null);
      setPendingBufferBytes(0);
      packetizerRef.current.reset();

      if (!silent && prevInfo) {
        await appendDeviceLog({
          eventType: 'DISCONNECT',
          level: 'INFO',
          message: `Disconnected from ${prevInfo.deviceLabel || prevInfo.portName}.`,
          deviceId: prevInfo.deviceLabel || '',
          portName: prevInfo.portName || '',
          transport: prevInfo.transport,
        });
      }
    },
    [activeConnection, bridgeHttpUrl, appendDeviceLog]
  );

  // Connect via Web Serial API
  const connectWebSerial = useCallback(
    async (explicitPortIndex = null) => {
      if (isSimulationMode) {
        setIsSimulationMode(false);
      }
      if (!isSecureContextReady) {
        setErrorState(ERROR_CATALOG.SERIAL_API_UNAVAILABLE);
        return false;
      }
      if (!webSerialSupported) {
        setErrorState(ERROR_CATALOG.BROWSER_NOT_SUPPORTED);
        return false;
      }

      setIsConnecting(true);
      setErrorState(null);

      try {
        await disconnectDevice({ silent: true });

        let targetMeta = null;
        if (explicitPortIndex !== null && authorizedWebPorts[explicitPortIndex]) {
          targetMeta = authorizedWebPorts[explicitPortIndex];
        } else {
          const picked = await requestWebSerialPort();
          if (!picked) {
            setIsConnecting(false);
            return false;
          }
          targetMeta = picked.meta || {
            label: 'Authorized Web Serial Device',
            vendorIdHex: null,
            productIdHex: null,
            portRef: picked.port,
          };
        }

        const port = targetMeta.portRef;
        const openOpts = {
          baudRate: Number(serialConfig.baudRate) || 9600,
          dataBits: Number(serialConfig.dataBits) || 8,
          parity: serialConfig.parity || 'none',
          stopBits: Number(serialConfig.stopBits) || 1,
          flowControl: serialConfig.flowControl || 'none',
        };

        await port.open(openOpts);
        webPortRef.current = port;
        webReadAbortRef.current = false;
        packetizerRef.current.reset();
        setBaudMismatchWarning(false);

        const connInfo = {
          transport: 'WEB_SERIAL',
          portName: targetMeta.vendorIdHex
            ? `USB (${targetMeta.vendorIdHex}:${targetMeta.productIdHex})`
            : 'Browser Serial Port',
          deviceLabel: targetMeta.label,
          vendorIdHex: targetMeta.vendorIdHex,
          productIdHex: targetMeta.productIdHex,
          config: openOpts,
          connectedAt: new Date().toISOString(),
          lastPacketAt: null,
          status: 'CONNECTED',
        };
        setActiveConnection(connInfo);

        await appendDeviceLog({
          eventType: 'CONNECT',
          level: 'INFO',
          message: `Connected via Web Serial API (${openOpts.baudRate} ${openOpts.dataBits}${openOpts.parity[0].toUpperCase()}${openOpts.stopBits}).`,
          deviceId: connInfo.deviceLabel,
          portName: connInfo.portName,
          transport: 'WEB_SERIAL',
        });

        // Start continuous non-blocking ReadableStream loop
        (async () => {
          while (port.readable && !webReadAbortRef.current) {
            const reader = port.readable.getReader();
            webReaderRef.current = reader;
            try {
              while (!webReadAbortRef.current) {
                const { value, done } = await reader.read();
                if (done) break;
                if (value && value.length > 0) {
                  processIncomingChunk(value, Date.now());
                }
              }
            } catch (readErr) {
              if (!webReadAbortRef.current) {
                const mapped = mapWebSerialError(readErr);
                setErrorState(mapped);
                await appendDeviceLog({
                  eventType: 'ERROR',
                  level: 'ERROR',
                  message: `Serial stream interrupted: ${mapped.message}`,
                  deviceId: connInfo.deviceLabel,
                  portName: connInfo.portName,
                  transport: 'WEB_SERIAL',
                  errorCode: mapped.code,
                });
              }
            } finally {
              try {
                reader.releaseLock();
              } catch {
                // Ignore
              }
              if (webReaderRef.current === reader) {
                webReaderRef.current = null;
              }
            }
          }
          if (!webReadAbortRef.current) {
            // Unexpected port drop
            setActiveConnection(null);
          }
        })();

        setIsConnecting(false);
        return true;
      } catch (err) {
        const mapped = mapWebSerialError(err);
        setErrorState(mapped);
        await appendDeviceLog({
          eventType: mapped.code === 'PORT_BUSY' ? 'PORT_BUSY' : 'ERROR',
          level: 'ERROR',
          message: mapped.message,
          transport: 'WEB_SERIAL',
          errorCode: mapped.code,
        });
        setIsConnecting(false);
        return false;
      }
    },
    [
      isSimulationMode,
      isSecureContextReady,
      webSerialSupported,
      disconnectDevice,
      authorizedWebPorts,
      requestWebSerialPort,
      serialConfig,
      appendDeviceLog,
      processIncomingChunk,
    ]
  );

  // Check Python Bridge Health
  const checkBridge = useCallback(async () => {
    setBridgeHealth((prev) => ({ ...prev, checking: true, error: null }));
    try {
      const info = await checkBridgeHealth(bridgeHttpUrl);
      setBridgeHealth({
        reachable: true,
        checking: false,
        info,
        error: null,
        lastCheckedAt: new Date().toISOString(),
      });
      return info;
    } catch (err) {
      setBridgeHealth({
        reachable: false,
        checking: false,
        info: null,
        error: err.message,
        lastCheckedAt: new Date().toISOString(),
      });
      return null;
    }
  }, [bridgeHttpUrl]);

  // Scan Windows COM Ports via Python Bridge
  const scanComPorts = useCallback(async () => {
    setComScanStatus('SCANNING');
    setErrorState(null);
    try {
      const health = await checkBridgeHealth(bridgeHttpUrl);
      setBridgeHealth({
        reachable: true,
        checking: false,
        info: health,
        error: null,
        lastCheckedAt: new Date().toISOString(),
      });

      const res = await listWindowsComPorts(bridgeHttpUrl);
      const ports = Array.isArray(res?.ports) ? res.ports : [];
      setDetectedComPorts(ports);
      setLastComScanAt(new Date().toISOString());

      if (ports.length === 0) {
        setComScanStatus('EMPTY');
        setErrorState(ERROR_CATALOG.NO_COM_PORT_DETECTED);
      } else {
        setComScanStatus('DONE');
        if (!serialConfig.portName) {
          saveSerialConfig({ portName: ports[0].port });
        }
      }

      await appendDeviceLog({
        eventType: 'PORT_SCAN',
        level: ports.length === 0 ? 'WARN' : 'INFO',
        message: `Windows COM port scan via Python Bridge found ${ports.length} port(s).`,
        transport: 'PYTHON_BRIDGE',
      });
      return ports;
    } catch (err) {
      setComScanStatus('ERROR');
      setDetectedComPorts([]);
      setBridgeHealth({
        reachable: false,
        checking: false,
        info: null,
        error: err.message,
        lastCheckedAt: new Date().toISOString(),
      });
      setErrorState(ERROR_CATALOG.PYTHON_BRIDGE_UNAVAILABLE);
      return [];
    }
  }, [bridgeHttpUrl, serialConfig.portName, saveSerialConfig, appendDeviceLog]);

  // Connect via Python Local Bridge
  const connectPythonBridge = useCallback(
    async (explicitPortName = '') => {
      if (isSimulationMode) {
        setIsSimulationMode(false);
      }

      const targetPort = explicitPortName || serialConfig.portName;
      if (!targetPort) {
        setErrorState({
          code: 'NO_PORT_SELECTED',
          title: 'Select a Windows COM Port',
          message: 'Scan Windows COM ports first and select the weighbridge port (e.g. COM3) before connecting.',
          steps: [
            'Click Scan Available Ports to list active Windows COM ports via PySerial.',
            'Select the port matching your indicator/adapter and click Connect Weighbridge.',
          ],
        });
        return false;
      }

      setIsConnecting(true);
      setErrorState(null);

      try {
        await disconnectDevice({ silent: true });

        const payload = {
          port: targetPort,
          baudRate: Number(serialConfig.baudRate) || 9600,
          dataBits: Number(serialConfig.dataBits) || 8,
          parity: serialConfig.parity || 'none',
          stopBits: Number(serialConfig.stopBits) || 1,
          flowControl: serialConfig.flowControl || 'none',
        };

        const res = await connectBridgePort(bridgeHttpUrl, payload);
        packetizerRef.current.reset();
        setBaudMismatchWarning(false);

        const portMeta = detectedComPorts.find((p) => p.port === targetPort);
        const connInfo = {
          transport: 'PYTHON_BRIDGE',
          portName: targetPort,
          deviceLabel: portMeta?.description || res?.description || targetPort,
          vendorIdHex: portMeta?.vid || null,
          productIdHex: portMeta?.pid || null,
          hwid: portMeta?.hwid || '',
          config: payload,
          connectedAt: new Date().toISOString(),
          lastPacketAt: null,
          status: 'CONNECTED',
        };
        setActiveConnection(connInfo);

        const wsUrl = deriveWsUrlFromHttp(bridgeHttpUrl);
        const ws = openBridgeWebSocket(wsUrl, {
          onMessage: (msg) => {
            if (msg.type === 'data' && msg.base64) {
              const bytes = base64ToUint8Array(msg.base64);
              processIncomingChunk(bytes, msg.timestampMs || Date.now());
            } else if (msg.type === 'error') {
              const catalogMatch =
                msg.code === 'PORT_BUSY'
                  ? ERROR_CATALOG.PORT_BUSY
                  : msg.code === 'DEVICE_DISCONNECTED'
                  ? ERROR_CATALOG.DEVICE_DISCONNECTED
                  : {
                      code: msg.code || 'BRIDGE_SERIAL_ERROR',
                      title: 'Bridge Serial Error',
                      message: msg.message || 'Unknown bridge error.',
                      steps: ERROR_CATALOG.DEVICE_DISCONNECTED.steps,
                    };
              setErrorState(catalogMatch);
              if (msg.code === 'DEVICE_DISCONNECTED') {
                setActiveConnection(null);
              }
            }
          },
          onClose: () => {
            setActiveConnection((prev) =>
              prev?.transport === 'PYTHON_BRIDGE' ? null : prev
            );
          },
          onError: () => {
            setErrorState(ERROR_CATALOG.PYTHON_BRIDGE_UNAVAILABLE);
          },
        });
        bridgeWsRef.current = ws;

        await appendDeviceLog({
          eventType: 'CONNECT',
          level: 'INFO',
          message: `Connected to ${targetPort} via Python Bridge (${payload.baudRate} ${payload.dataBits}${payload.parity[0].toUpperCase()}${payload.stopBits}).`,
          deviceId: connInfo.deviceLabel,
          portName: targetPort,
          transport: 'PYTHON_BRIDGE',
        });

        setIsConnecting(false);
        return true;
      } catch (err) {
        let mapped;
        if (err.code === 'PORT_BUSY') {
          mapped = ERROR_CATALOG.PORT_BUSY;
        } else if (err.code === 'PERMISSION_DENIED') {
          mapped = ERROR_CATALOG.PERMISSION_DENIED;
        } else if (err.code === 'CONNECTION_TIMEOUT') {
          mapped = {
            code: 'CONNECTION_TIMEOUT',
            title: 'COM Port Connection Timeout',
            message: err.message,
            steps: ERROR_CATALOG.PORT_BUSY.steps,
          };
        } else if (err.code === 'PYTHON_BRIDGE_UNAVAILABLE') {
          mapped = ERROR_CATALOG.PYTHON_BRIDGE_UNAVAILABLE;
        } else {
          mapped = {
            code: err.code || 'BRIDGE_ERROR',
            title: 'Failed to Open Windows COM Port',
            message: err.message || 'Could not open selected COM port.',
            steps: ERROR_CATALOG.NO_COM_PORT_DETECTED.steps,
          };
        }

        setErrorState(mapped);
        await appendDeviceLog({
          eventType: mapped.code === 'PORT_BUSY' ? 'PORT_BUSY' : 'ERROR',
          level: 'ERROR',
          message: mapped.message,
          portName: targetPort,
          transport: 'PYTHON_BRIDGE',
          errorCode: mapped.code,
        });
        setIsConnecting(false);
        return false;
      }
    },
    [
      isSimulationMode,
      serialConfig,
      disconnectDevice,
      bridgeHttpUrl,
      detectedComPorts,
      processIncomingChunk,
      appendDeviceLog,
    ]
  );

  // Listen for browser physical USB-serial attach/detach events
  useEffect(() => {
    if (!webSerialSupported) return undefined;

    refreshAuthorizedWebPorts();

    const handleConnect = () => {
      refreshAuthorizedWebPorts();
    };
    const handleDisconnect = (ev) => {
      refreshAuthorizedWebPorts();
      if (webPortRef.current && ev?.target === webPortRef.current) {
        setErrorState(ERROR_CATALOG.DEVICE_DISCONNECTED);
        appendDeviceLog({
          eventType: 'DISCONNECT',
          level: 'WARN',
          message: 'Serial adapter disconnected physically from USB/COM port.',
          transport: 'WEB_SERIAL',
          errorCode: 'DEVICE_DISCONNECTED',
        });
        disconnectDevice({ silent: true });
      }
    };

    navigator.serial.addEventListener('connect', handleConnect);
    navigator.serial.addEventListener('disconnect', handleDisconnect);
    return () => {
      navigator.serial.removeEventListener('connect', handleConnect);
      navigator.serial.removeEventListener('disconnect', handleDisconnect);
    };
  }, [webSerialSupported, refreshAuthorizedWebPorts, appendDeviceLog, disconnectDevice]);

  // Simulation controls (strictly isolated from hardware state)
  const toggleSimulationMode = useCallback(
    async (enable) => {
      if (enable) {
        if (activeConnection) {
          await disconnectDevice({ silent: false });
        }
        setErrorState(null);
        setIsSimulationMode(true);
      } else {
        setIsSimulationMode(false);
      }
    },
    [activeConnection, disconnectDevice]
  );

  const updateSimulationReading = useCallback((weightKg, stability = 'STABLE', weightType = 'GROSS') => {
    const val = Number(weightKg) || 0;
    const prefix = stability === 'STABLE' ? 'ST' : stability === 'UNSTABLE' ? 'US' : 'UK';
    const typeTok = weightType === 'TARE' ? 'TR' : weightType === 'NET' ? 'NT' : 'GS';
    const ascii = `SIM,${prefix},${typeTok},+${String(Math.round(val)).padStart(7, '0')},kg`;
    const hex = Array.from(new TextEncoder().encode(ascii))
      .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
      .join(' ');
    setSimulationReading({
      weightKg: val,
      stability,
      weightType,
      rawAscii: ascii,
      rawHex: hex,
      timestampIso: new Date().toISOString(),
    });
  }, []);

  const clearRawLogs = useCallback(() => {
    setRawPackets([]);
    setBytesReceived(0);
    setPacketsReceived(0);
    setPendingBufferBytes(0);
    setLatestParsedReading(null);
    packetizerRef.current.reset();
  }, []);

  const captureLiveAsGross = useCallback(() => {
    if (isSimulationMode || !activeConnection || latestParsedReading?.status !== 'PARSED') return false;
    setSessionGrossKg(latestParsedReading.weightKg);
    setSessionGrossSource('HARDWARE_LIVE');
    return true;
  }, [isSimulationMode, activeConnection, latestParsedReading]);

  const captureLiveAsTare = useCallback(() => {
    if (isSimulationMode || !activeConnection || latestParsedReading?.status !== 'PARSED') return false;
    setSessionTareKg(latestParsedReading.weightKg);
    setSessionTareSource('HARDWARE_LIVE');
    return true;
  }, [isSimulationMode, activeConnection, latestParsedReading]);

  const clearSessionWeights = useCallback(() => {
    setSessionGrossKg(null);
    setSessionGrossSource(null);
    setSessionTareKg(null);
    setSessionTareSource(null);
  }, []);

  return (
    <SerialContext.Provider
      value={{
        transportMode,
        setTransportMode,
        webSerialSupported,
        isSecureContextReady,
        serialConfig,
        saveSerialConfig,
        protocolConfig,
        updateProtocolConfig,
        displayUnit,
        changeDisplayUnit,
        bridgeHttpUrl,
        updateBridgeHttpUrl,
        bridgeHealth,
        checkBridge,
        detectedComPorts,
        comScanStatus,
        lastComScanAt,
        scanComPorts,
        authorizedWebPorts,
        selectedWebPortIndex,
        setSelectedWebPortIndex,
        refreshAuthorizedWebPorts,
        requestWebSerialPort,
        activeConnection,
        isConnecting,
        connectWebSerial,
        connectPythonBridge,
        disconnectDevice,
        rawPackets,
        bytesReceived,
        packetsReceived,
        lastPacketAt,
        pendingBufferBytes,
        latestParsedReading,
        baudMismatchWarning,
        clearRawLogs,
        errorState,
        setErrorState,
        deviceLogs,
        appendDeviceLog,
        isSimulationMode,
        simulationReading,
        toggleSimulationMode,
        updateSimulationReading,
        sessionGrossKg,
        sessionGrossSource,
        sessionTareKg,
        sessionTareSource,
        captureLiveAsGross,
        captureLiveAsTare,
        clearSessionWeights,
      }}
    >
      {children}
    </SerialContext.Provider>
  );
}

export function useSerial() {
  const ctx = useContext(SerialContext);
  if (!ctx) {
    throw new Error('useSerial must be used inside SerialProvider');
  }
  return ctx;
}
