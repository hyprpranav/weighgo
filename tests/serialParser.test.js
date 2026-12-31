import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SerialPacketizer,
  DELIMITER_MODES,
  DEFAULT_PROTOCOL_CONFIG,
  parseWeightPacket,
  bytesToHex,
} from '../src/utils/serialParser.js';
import { calculateNetWeight, formatWeight } from '../src/utils/weightUtils.js';
import { ERROR_CATALOG, mapWebSerialError } from '../src/utils/errorMessages.js';
import { normalizeBridgeUrl, deriveWsUrlFromHttp } from '../src/services/pythonBridgeClient.js';

test('SerialPacketizer handles partial packets and multiple CRLF packets in one chunk', () => {
  const packetizer = new SerialPacketizer(DELIMITER_MODES.CRLF);

  const part1 = new TextEncoder().encode('ST,GS,+0012');
  const packets1 = packetizer.push(part1, 1000);
  assert.equal(packets1.length, 0);
  assert.equal(packetizer.getPendingByteCount(), 11);

  const part2 = new TextEncoder().encode('450,kg\r\nST,GS,+0012460,kg\r\n');
  const packets2 = packetizer.push(part2, 1050);
  assert.equal(packets2.length, 2);
  assert.equal(packets2[0].ascii, 'ST,GS,+0012450,kg');
  assert.equal(packets2[1].ascii, 'ST,GS,+0012460,kg');
  assert.equal(packetizer.getPendingByteCount(), 0);
});

test('SerialPacketizer supports STX/ETX framing and HEX representation', () => {
  const packetizer = new SerialPacketizer(DELIMITER_MODES.STX_ETX);
  const frame = new Uint8Array([0x02, 0x30, 0x30, 0x36, 0x38, 0x38, 0x30, 0x03]);
  const packets = packetizer.push(frame, 2000);

  assert.equal(packets.length, 1);
  assert.equal(packets[0].hex, '02 30 30 36 38 38 30 03');
  assert.equal(packets[0].ascii, '006880');
  assert.equal(packets[0].asciiAnnotated, '<STX>006880<ETX>');
});

test('SerialPacketizer supports RAW_CHUNK and CUSTOM_HEX framing', () => {
  const rawPktz = new SerialPacketizer(DELIMITER_MODES.RAW_CHUNK);
  const rawOut = rawPktz.push(new Uint8Array([0x31, 0x32, 0x33]), 3000);
  assert.equal(rawOut.length, 1);
  assert.equal(rawOut[0].ascii, '123');

  const customPktz = new SerialPacketizer(DELIMITER_MODES.CUSTOM_HEX, '0D');
  const customOut = customPktz.push(new Uint8Array([0x2b, 0x35, 0x30, 0x30, 0x0d, 0x2b, 0x36]), 3100);
  assert.equal(customOut.length, 1);
  assert.equal(customOut[0].ascii, '+500');
  assert.equal(customPktz.getPendingByteCount(), 2);
});

test('parseWeightPacket never invents weights when protocol is unconfigured or frame mismatches', () => {
  const raw = new Uint8Array([0x02, 0x30, 0x30, 0x36, 0x38, 0x38, 0x30, 0x03]);
  const packet = {
    ascii: '006880',
    hex: bytesToHex(raw),
  };

  const result = parseWeightPacket(packet, DEFAULT_PROTOCOL_CONFIG);
  assert.equal(result.status, 'PROTOCOL_NOT_CONFIGURED');
  assert.equal(result.message, 'RAW DATA RECEIVED – PROTOCOL NOT CONFIGURED');
  assert.equal(result.weightKg, null);

  const mismatch = parseWeightPacket(
    { ascii: 'UNKNOWN_HEADER_XYZ', hex: '' },
    {
      ...DEFAULT_PROTOCOL_CONFIG,
      mode: 'REGEX',
      regexPattern: '^WT:(?<value>\\d+)$',
    }
  );
  assert.equal(mismatch.status, 'UNKNOWN_PACKET');
  assert.equal(mismatch.weightKg, null);
});

test('parseWeightPacket parses DELIMITER_TOKEN, REGEX (with TON conversion), and FIXED_SLICE', () => {
  const csvPkt = { ascii: 'ST,GS,+0012450,kg', hex: '' };
  const csvParsed = parseWeightPacket(csvPkt, {
    ...DEFAULT_PROTOCOL_CONFIG,
    mode: 'DELIMITER_TOKEN',
    name: 'College Indicator CSV',
    delimiterChar: ',',
    weightTokenIndex: 2,
    stabilityTokenIndex: 0,
    unitTokenIndex: 3,
  });
  assert.equal(csvParsed.status, 'PARSED');
  assert.equal(csvParsed.weightKg, 12450);
  assert.equal(csvParsed.stability, 'STABLE');
  assert.equal(csvParsed.weightType, 'GROSS');

  const tonPkt = { ascii: 'US +14.250 t', hex: '' };
  const tonParsed = parseWeightPacket(tonPkt, {
    ...DEFAULT_PROTOCOL_CONFIG,
    mode: 'REGEX',
    regexPattern: '^(?<stability>ST|US)\\s+(?<sign>[+-])?(?<value>\\d+(?:\\.\\d+)?)\\s*(?<unit>t|kg)$',
  });
  assert.equal(tonParsed.status, 'PARSED');
  assert.equal(tonParsed.weightKg, 14250);
  assert.equal(tonParsed.unit, 'TON');
  assert.equal(tonParsed.stability, 'UNSTABLE');

  const fixedPkt = { ascii: '-004520ST', hex: '' };
  const fixedParsed = parseWeightPacket(fixedPkt, {
    ...DEFAULT_PROTOCOL_CONFIG,
    mode: 'FIXED_SLICE',
    sliceStart: 1,
    sliceLength: 6,
    signIndex: 0,
    stabilityStart: 7,
    stabilityLength: 2,
    decimalDivisor: 10,
    defaultUnit: 'KG',
  });
  assert.equal(fixedParsed.status, 'PARSED');
  assert.equal(fixedParsed.weightKg, -452);
  assert.equal(fixedParsed.stability, 'STABLE');
});

test('calculateNetWeight computes Net = Gross - Tare and rejects invalid weights', () => {
  const valid = calculateNetWeight(24850, 8250);
  assert.equal(valid.isValid, true);
  assert.equal(valid.netKg, 16600);
  assert.equal(formatWeight(valid.netKg, 'TON'), '16.600');

  const invalidTareGtGross = calculateNetWeight(5000, 7000);
  assert.equal(invalidTareGtGross.isValid, false);

  const invalidZeroGross = calculateNetWeight(0, 0);
  assert.equal(invalidZeroGross.isValid, false);
});

test('mapWebSerialError classifies busy port and exact required diagnostic strings', () => {
  const busy = mapWebSerialError({ name: 'NetworkError', message: 'Failed to open serial port: Access denied' });
  assert.equal(busy.code, 'PORT_BUSY');
  assert.equal(
    busy.message,
    'Port is currently in use by another application. Close the existing weighbridge software and retry.'
  );
  assert.equal(
    ERROR_CATALOG.NO_COM_PORT_DETECTED.message,
    'No serial communication ports detected. Check the cable, USB adapter and Windows Device Manager.'
  );
});

test('normalizeBridgeUrl and deriveWsUrlFromHttp convert localhost to IPv4 127.0.0.1 cleanly', () => {
  assert.equal(normalizeBridgeUrl('http://localhost:8765/'), 'http://127.0.0.1:8765');
  assert.equal(deriveWsUrlFromHttp('http://localhost:8765'), 'ws://127.0.0.1:8765/ws/serial');
  assert.equal(deriveWsUrlFromHttp('https://127.0.0.1:8765'), 'wss://127.0.0.1:8765/ws/serial');
});
