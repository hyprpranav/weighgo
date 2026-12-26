/**
 * WEIGHGO Serial Packetizer & Modular Indicator Protocol Parser
 *
 * Strictly processes actual incoming serial bytes without ever inventing
 * or interpolating weight measurements.
 */

export const DEFAULT_SERIAL_CONFIG = {
  baudRate: 9600,
  dataBits: 8,
  parity: 'none',
  stopBits: 1,
  flowControl: 'none',
};

export const DELIMITER_MODES = {
  CRLF: 'CRLF',
  CR: 'CR',
  LF: 'LF',
  STX_ETX: 'STX_ETX',
  RAW_CHUNK: 'RAW_CHUNK',
  CUSTOM_HEX: 'CUSTOM_HEX',
};

export const DEFAULT_PROTOCOL_CONFIG = {
  mode: 'UNCONFIGURED',
  name: 'Unconfigured (Raw Inspection)',
  delimiterMode: DELIMITER_MODES.CRLF,
  customDelimiterHex: '0D 0A',
  templateId: '',
  regexPattern: '',
  defaultUnit: 'KG',
  decimalDivisor: 1,
  sliceStart: 0,
  sliceLength: 8,
  signIndex: -1,
  stabilityStart: -1,
  stabilityLength: 2,
  delimiterChar: ',',
  weightTokenIndex: 2,
  stabilityTokenIndex: 0,
  unitTokenIndex: 3,
  stableTokens: 'ST,S,STABLE,G,OK',
  unstableTokens: 'US,U,UNSTABLE,M,MOTION,DYN',
  grossTokens: 'GS,G,GROSS',
  netTokens: 'NT,N,NET',
  tareTokens: 'TR,T,TARE',
};

export const PROTOCOL_TEMPLATES = [
  {
    id: 'std_csv',
    name: 'Standard ASCII Comma-Separated (e.g. ST,GS,+0012450,kg)',
    note: 'Reference Template only — verify against actual raw indicator packets.',
    delimiterMode: DELIMITER_MODES.CRLF,
    mode: 'DELIMITER_TOKEN',
    delimiterChar: ',',
    weightTokenIndex: 2,
    stabilityTokenIndex: 0,
    unitTokenIndex: 3,
    defaultUnit: 'KG',
    decimalDivisor: 1,
  },
  {
    id: 'stx_etx_ascii',
    name: 'STX/ETX Framed ASCII (e.g. <STX>+006880<ETX> or <STX>S 12450 kg<ETX>)',
    note: 'Reference Template only — verify STX (0x02) / ETX (0x03) framing in HEX mode.',
    delimiterMode: DELIMITER_MODES.STX_ETX,
    mode: 'REGEX',
    regexPattern: '(?<sign>[+-])?\\s*(?<value>\\d+(?:\\.\\d+)?)\\s*(?<unit>kg|ton|t|lb)?\\s*(?<stability>ST|US|S|U|M)?',
    defaultUnit: 'KG',
    decimalDivisor: 1,
  },
  {
    id: 'simple_ascii_unit',
    name: 'Simple Space-Delimited Weight + Unit (e.g. +12450 kg / 14.52 t)',
    note: 'Reference Template only — verify decimal formatting and sign position.',
    delimiterMode: DELIMITER_MODES.CRLF,
    mode: 'REGEX',
    regexPattern: '^(?:(?<stability>ST|US|G|N)\\s+)?(?<sign>[+-])?\\s*(?<value>\\d+(?:\\.\\d+)?)\\s*(?<unit>kg|ton|tons|t|lb)?',
    defaultUnit: 'KG',
    decimalDivisor: 1,
  },
  {
    id: 'cr_numeric_only',
    name: 'CR-Terminated Signed Numeric Frame (e.g. +0014250<CR>)',
    note: 'Reference Template only — verify fixed decimal divisor (1, 10, 100).',
    delimiterMode: DELIMITER_MODES.CR,
    mode: 'REGEX',
    regexPattern: '(?<sign>[+-])?(?<value>\\d+(?:\\.\\d+)?)',
    defaultUnit: 'KG',
    decimalDivisor: 1,
  },
];

const CONTROL_NAMES = {
  0x00: '<NUL>',
  0x01: '<SOH>',
  0x02: '<STX>',
  0x03: '<ETX>',
  0x04: '<EOT>',
  0x05: '<ENQ>',
  0x06: '<ACK>',
  0x09: '<TAB>',
  0x0a: '<LF>',
  0x0d: '<CR>',
  0x15: '<NAK>',
  0x1b: '<ESC>',
};

export function bytesToHex(bytes) {
  if (!bytes || bytes.length === 0) return '';
  const parts = [];
  for (let i = 0; i < bytes.length; i += 1) {
    parts.push(bytes[i].toString(16).padStart(2, '0').toUpperCase());
  }
  return parts.join(' ');
}

export function hexStringToBytes(hexStr) {
  const cleaned = String(hexStr || '').replace(/[^0-9a-fA-F]/g, '');
  if (!cleaned || cleaned.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < cleaned.length; i += 2) {
    out[i / 2] = parseInt(cleaned.slice(i, i + 2), 16);
  }
  return out;
}

export function bytesToAsciiClean(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    if (b >= 0x20 && b <= 0x7e) {
      out += String.fromCharCode(b);
    } else if (b === 0x09) {
      out += '\t';
    }
  }
  return out;
}

export function bytesToAsciiAnnotated(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    if (b >= 0x20 && b <= 0x7e) {
      out += String.fromCharCode(b);
    } else if (CONTROL_NAMES[b]) {
      out += CONTROL_NAMES[b];
    } else {
      out += `<0x${b.toString(16).padStart(2, '0').toUpperCase()}>`;
    }
  }
  return out;
}

function findSubsequence(haystack, needle, startIndex = 0) {
  if (!needle || needle.length === 0) return -1;
  outer: for (let i = startIndex; i <= haystack.length - needle.length; i += 1) {
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function concatUint8Arrays(a, b) {
  if (!a || a.length === 0) return new Uint8Array(b);
  if (!b || b.length === 0) return new Uint8Array(a);
  const res = new Uint8Array(a.length + b.length);
  res.set(a, 0);
  res.set(b, a.length);
  return res;
}

let packetSeq = 0;

function createPacket(rawBytes, { isPartialFlush = false, timestampMs = Date.now() } = {}) {
  packetSeq += 1;
  return {
    id: `pkt-${timestampMs}-${packetSeq}`,
    timestampMs,
    timestampIso: new Date(timestampMs).toISOString(),
    byteLength: rawBytes.length,
    rawBytes,
    hex: bytesToHex(rawBytes),
    ascii: bytesToAsciiClean(rawBytes),
    asciiAnnotated: bytesToAsciiAnnotated(rawBytes),
    isPartialFlush,
  };
}

/**
 * Stateful stream packetizer handling partial chunks and multi-packet chunks.
 */
export class SerialPacketizer {
  constructor(delimiterMode = DELIMITER_MODES.CRLF, customDelimiterHex = '0D 0A', maxBufferBytes = 4096) {
    this.delimiterMode = delimiterMode;
    this.customDelimiterHex = customDelimiterHex;
    this.maxBufferBytes = maxBufferBytes;
    this.buffer = new Uint8Array(0);
  }

  setDelimiters(delimiterMode, customDelimiterHex = '0D 0A') {
    this.delimiterMode = delimiterMode;
    this.customDelimiterHex = customDelimiterHex;
    this.buffer = new Uint8Array(0);
  }

  reset() {
    this.buffer = new Uint8Array(0);
  }

  getPendingByteCount() {
    return this.buffer.length;
  }

  push(chunk, timestampMs = Date.now()) {
    if (!chunk || chunk.length === 0) return [];
    const bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);

    if (this.delimiterMode === DELIMITER_MODES.RAW_CHUNK) {
      this.buffer = new Uint8Array(0);
      return [createPacket(bytes, { timestampMs })];
    }

    this.buffer = concatUint8Arrays(this.buffer, bytes);
    const packets = [];

    if (this.delimiterMode === DELIMITER_MODES.STX_ETX) {
      while (this.buffer.length > 0) {
        const stxIdx = this.buffer.indexOf(0x02);
        if (stxIdx === -1) {
          // No STX yet; keep tail bounded if stream is not STX/ETX framed
          if (this.buffer.length > this.maxBufferBytes) {
            packets.push(createPacket(this.buffer, { isPartialFlush: true, timestampMs }));
            this.buffer = new Uint8Array(0);
          }
          break;
        }
        const etxIdx = this.buffer.indexOf(0x03, stxIdx + 1);
        if (etxIdx === -1) {
          if (stxIdx > 0) {
            // Emit stray preceding bytes as partial flush so nothing disappears silently
            packets.push(createPacket(this.buffer.slice(0, stxIdx), { isPartialFlush: true, timestampMs }));
            this.buffer = this.buffer.slice(stxIdx);
          }
          if (this.buffer.length > this.maxBufferBytes) {
            packets.push(createPacket(this.buffer, { isPartialFlush: true, timestampMs }));
            this.buffer = new Uint8Array(0);
          }
          break;
        }
        const frame = this.buffer.slice(stxIdx, etxIdx + 1);
        if (stxIdx > 0) {
          packets.push(createPacket(this.buffer.slice(0, stxIdx), { isPartialFlush: true, timestampMs }));
        }
        packets.push(createPacket(frame, { timestampMs }));
        this.buffer = this.buffer.slice(etxIdx + 1);
      }
      return packets;
    }

    let delimiterBytes;
    if (this.delimiterMode === DELIMITER_MODES.CRLF) {
      delimiterBytes = new Uint8Array([0x0d, 0x0a]);
    } else if (this.delimiterMode === DELIMITER_MODES.CR) {
      delimiterBytes = new Uint8Array([0x0d]);
    } else if (this.delimiterMode === DELIMITER_MODES.LF) {
      delimiterBytes = new Uint8Array([0x0a]);
    } else if (this.delimiterMode === DELIMITER_MODES.CUSTOM_HEX) {
      delimiterBytes = hexStringToBytes(this.customDelimiterHex);
    }

    if (!delimiterBytes || delimiterBytes.length === 0) {
      const out = [createPacket(this.buffer, { timestampMs })];
      this.buffer = new Uint8Array(0);
      return out;
    }

    while (this.buffer.length > 0) {
      const idx = findSubsequence(this.buffer, delimiterBytes);
      if (idx === -1) {
        if (this.buffer.length > this.maxBufferBytes) {
          packets.push(createPacket(this.buffer, { isPartialFlush: true, timestampMs }));
          this.buffer = new Uint8Array(0);
        }
        break;
      }
      const frameEnd = idx + delimiterBytes.length;
      const frameWithDelim = this.buffer.slice(0, frameEnd);
      if (frameWithDelim.length > 0) {
        packets.push(createPacket(frameWithDelim, { timestampMs }));
      }
      this.buffer = this.buffer.slice(frameEnd);
    }

    return packets;
  }
}

function normalizeUnit(rawUnit, fallbackUnit = 'KG') {
  const token = String(rawUnit || '').trim().toUpperCase();
  if (!token) return fallbackUnit;
  if (token === 'KG' || token === 'KGS' || token === 'K') return 'KG';
  if (token === 'T' || token === 'TON' || token === 'TONS' || token === 'MT') return 'TON';
  if (token === 'LB' || token === 'LBS') return 'LB';
  return fallbackUnit;
}

function convertToKg(value, unit) {
  if (!Number.isFinite(value)) return null;
  if (unit === 'TON') return value * 1000;
  if (unit === 'LB') return value * 0.45359237;
  return value;
}

function parseTokenList(str) {
  return String(str || '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

function classifyStability(token, config) {
  const clean = String(token || '').trim().toUpperCase();
  if (!clean) return 'UNKNOWN';
  const stableList = parseTokenList(config.stableTokens);
  const unstableList = parseTokenList(config.unstableTokens);
  if (stableList.includes(clean)) return 'STABLE';
  if (unstableList.includes(clean)) return 'UNSTABLE';
  return 'UNKNOWN';
}

function classifyWeightType(token, config) {
  const clean = String(token || '').trim().toUpperCase();
  if (!clean) return 'UNKNOWN';
  if (parseTokenList(config.grossTokens).includes(clean)) return 'GROSS';
  if (parseTokenList(config.netTokens).includes(clean)) return 'NET';
  if (parseTokenList(config.tareTokens).includes(clean)) return 'TARE';
  return 'UNKNOWN';
}

/**
 * Parses a single serial packet using the active user-confirmed protocol config.
 * Never invents numbers if protocol is unconfigured or frame does not match.
 */
export function parseWeightPacket(packet, protocolConfig = DEFAULT_PROTOCOL_CONFIG) {
  const config = { ...DEFAULT_PROTOCOL_CONFIG, ...protocolConfig };
  const rawAscii = packet?.ascii ?? '';
  const rawHex = packet?.hex ?? '';

  if (config.mode === 'UNCONFIGURED') {
    return {
      status: 'PROTOCOL_NOT_CONFIGURED',
      message: 'RAW DATA RECEIVED – PROTOCOL NOT CONFIGURED',
      weightKg: null,
      rawNumericValue: null,
      unit: 'UNKNOWN',
      stability: 'UNKNOWN',
      weightType: 'UNKNOWN',
      protocolName: config.name,
      rawAscii,
      rawHex,
    };
  }

  const trimmedAscii = rawAscii.trim();
  if (!trimmedAscii) {
    return {
      status: 'INVALID_DATA',
      message: 'Empty or non-ASCII serial packet received.',
      weightKg: null,
      rawNumericValue: null,
      unit: 'UNKNOWN',
      stability: 'UNKNOWN',
      weightType: 'UNKNOWN',
      protocolName: config.name,
      rawAscii,
      rawHex,
    };
  }

  const divisor = Number(config.decimalDivisor) > 0 ? Number(config.decimalDivisor) : 1;

  try {
    if (config.mode === 'REGEX') {
      if (!config.regexPattern) {
        return {
          status: 'PROTOCOL_NOT_CONFIGURED',
          message: 'RAW DATA RECEIVED – PROTOCOL NOT CONFIGURED',
          weightKg: null,
          rawNumericValue: null,
          unit: 'UNKNOWN',
          stability: 'UNKNOWN',
          weightType: 'UNKNOWN',
          protocolName: config.name,
          rawAscii,
          rawHex,
        };
      }
      const regex = new RegExp(config.regexPattern, 'i');
      const match = trimmedAscii.match(regex);
      if (!match) {
        return {
          status: 'UNKNOWN_PACKET',
          message: 'RAW DATA RECEIVED – PROTOCOL NOT CONFIGURED',
          weightKg: null,
          rawNumericValue: null,
          unit: 'UNKNOWN',
          stability: 'UNKNOWN',
          weightType: 'UNKNOWN',
          protocolName: config.name,
          rawAscii,
          rawHex,
        };
      }

      const groups = match.groups || {};
      const valueStr = groups.value ?? match[1];
      const signStr = groups.sign ?? '';
      const rawNum = Number(String(valueStr || '').replace(/,/g, ''));
      if (!Number.isFinite(rawNum)) {
        return {
          status: 'INVALID_DATA',
          message: 'Matched packet did not contain a valid numeric weight.',
          weightKg: null,
          rawNumericValue: null,
          unit: 'UNKNOWN',
          stability: 'UNKNOWN',
          weightType: 'UNKNOWN',
          protocolName: config.name,
          rawAscii,
          rawHex,
        };
      }

      const signedValue = (signStr === '-' ? -Math.abs(rawNum) : rawNum) / divisor;
      const unit = normalizeUnit(groups.unit, config.defaultUnit || 'KG');
      const stability = classifyStability(groups.stability, config);
      const weightType = classifyWeightType(groups.type, config);

      return {
        status: 'PARSED',
        message: 'Weight decoded from live serial frame.',
        weightKg: convertToKg(signedValue, unit),
        rawNumericValue: signedValue,
        unit,
        stability,
        weightType,
        protocolName: config.name,
        rawAscii,
        rawHex,
      };
    }

    if (config.mode === 'DELIMITER_TOKEN') {
      const sep = config.delimiterChar === '\\t' ? '\t' : config.delimiterChar || ',';
      const tokens = sep === ' ' ? trimmedAscii.split(/\s+/) : trimmedAscii.split(sep).map((t) => t.trim());
      const weightToken = tokens[Number(config.weightTokenIndex)];
      if (weightToken === undefined || weightToken === '') {
        return {
          status: 'UNKNOWN_PACKET',
          message: 'RAW DATA RECEIVED – PROTOCOL NOT CONFIGURED',
          weightKg: null,
          rawNumericValue: null,
          unit: 'UNKNOWN',
          stability: 'UNKNOWN',
          weightType: 'UNKNOWN',
          protocolName: config.name,
          rawAscii,
          rawHex,
        };
      }

      const numericMatch = weightToken.match(/([+-]?\s*\d+(?:\.\d+)?)/);
      if (!numericMatch) {
        return {
          status: 'INVALID_DATA',
          message: 'Configured weight token is not numeric.',
          weightKg: null,
          rawNumericValue: null,
          unit: 'UNKNOWN',
          stability: 'UNKNOWN',
          weightType: 'UNKNOWN',
          protocolName: config.name,
          rawAscii,
          rawHex,
        };
      }

      const rawNum = Number(numericMatch[1].replace(/\s+/g, '')) / divisor;
      const unitToken =
        Number(config.unitTokenIndex) >= 0 ? tokens[Number(config.unitTokenIndex)] : '';
      const unit = normalizeUnit(unitToken, config.defaultUnit || 'KG');
      const stabilityToken =
        Number(config.stabilityTokenIndex) >= 0 ? tokens[Number(config.stabilityTokenIndex)] : '';
      const stability = classifyStability(stabilityToken, config);
      const weightType = tokens.map((t) => classifyWeightType(t, config)).find((v) => v !== 'UNKNOWN') || 'UNKNOWN';

      return {
        status: 'PARSED',
        message: 'Weight decoded from delimited serial frame.',
        weightKg: convertToKg(rawNum, unit),
        rawNumericValue: rawNum,
        unit,
        stability,
        weightType,
        protocolName: config.name,
        rawAscii,
        rawHex,
      };
    }

    if (config.mode === 'FIXED_SLICE') {
      const start = Math.max(0, Number(config.sliceStart) || 0);
      const length = Math.max(1, Number(config.sliceLength) || 1);
      if (rawAscii.length < start + length) {
        return {
          status: 'UNKNOWN_PACKET',
          message: 'RAW DATA RECEIVED – PROTOCOL NOT CONFIGURED',
          weightKg: null,
          rawNumericValue: null,
          unit: 'UNKNOWN',
          stability: 'UNKNOWN',
          weightType: 'UNKNOWN',
          protocolName: config.name,
          rawAscii,
          rawHex,
        };
      }

      const slice = rawAscii.slice(start, start + length).trim();
      const rawNum = Number(slice.replace(/\s+/g, ''));
      if (!Number.isFinite(rawNum)) {
        return {
          status: 'INVALID_DATA',
          message: 'Configured fixed-width slice did not parse as a number.',
          weightKg: null,
          rawNumericValue: null,
          unit: 'UNKNOWN',
          stability: 'UNKNOWN',
          weightType: 'UNKNOWN',
          protocolName: config.name,
          rawAscii,
          rawHex,
        };
      }

      let signMult = 1;
      const signIdx = Number(config.signIndex);
      if (signIdx >= 0 && signIdx < rawAscii.length && rawAscii[signIdx] === '-') {
        signMult = -1;
      }

      const scaled = (rawNum * signMult) / divisor;
      const stabIdx = Number(config.stabilityStart);
      const stabLen = Math.max(1, Number(config.stabilityLength) || 1);
      const stabToken = stabIdx >= 0 ? rawAscii.slice(stabIdx, stabIdx + stabLen) : '';
      const unit = normalizeUnit(config.defaultUnit, 'KG');

      return {
        status: 'PARSED',
        message: 'Weight decoded from fixed-width serial frame.',
        weightKg: convertToKg(scaled, unit),
        rawNumericValue: scaled,
        unit,
        stability: classifyStability(stabToken, config),
        weightType: 'UNKNOWN',
        protocolName: config.name,
        rawAscii,
        rawHex,
      };
    }
  } catch (err) {
    return {
      status: 'INVALID_DATA',
      message: `Parser rule error: ${err.message}`,
      weightKg: null,
      rawNumericValue: null,
      unit: 'UNKNOWN',
      stability: 'UNKNOWN',
      weightType: 'UNKNOWN',
      protocolName: config.name,
      rawAscii,
      rawHex,
    };
  }

  return {
    status: 'PROTOCOL_NOT_CONFIGURED',
    message: 'RAW DATA RECEIVED – PROTOCOL NOT CONFIGURED',
    weightKg: null,
    rawNumericValue: null,
    unit: 'UNKNOWN',
    stability: 'UNKNOWN',
    weightType: 'UNKNOWN',
    protocolName: config.name,
    rawAscii,
    rawHex,
  };
}
