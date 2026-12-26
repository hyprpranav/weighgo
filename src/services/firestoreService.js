import {
  collection,
  addDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  updateDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './firebase';

function ensureReady(user) {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase Firestore is not configured in environment variables.');
  }
  if (!user?.uid) {
    throw new Error('Firebase authentication is required to access Cloud Firestore.');
  }
}

function sortByTimestampDesc(items, field) {
  return [...items].sort((a, b) => {
    const ta = typeof a[field]?.toMillis === 'function' ? a[field].toMillis() : new Date(a[field] || 0).getTime();
    const tb = typeof b[field]?.toMillis === 'function' ? b[field].toMillis() : new Date(b[field] || 0).getTime();
    return tb - ta;
  });
}

const missingIndexCollections = new Set();

async function runUserScopedQuery(collectionName, uid, orderField, maxCount = 100) {
  const colRef = collection(db, collectionName);
  if (missingIndexCollections.has(collectionName)) {
    const qFallback = query(colRef, where('uid', '==', uid), limit(maxCount));
    const snap = await getDocs(qFallback);
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return sortByTimestampDesc(rows, orderField);
  }
  try {
    const q = query(colRef, where('uid', '==', uid), orderBy(orderField, 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    if (err?.code === 'failed-precondition') {
      missingIndexCollections.add(collectionName);
      const qFallback = query(colRef, where('uid', '==', uid), limit(maxCount));
      const snap = await getDocs(qFallback);
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      return sortByTimestampDesc(rows, orderField);
    }
    throw err;
  }
}

function subscribeUserScopedCollection(collectionName, uid, orderField, maxCount, onData, onError) {
  if (!isFirebaseConfigured || !db || !uid) return () => {};
  const colRef = collection(db, collectionName);

  let unsub = () => {};
  let cancelled = false;

  const startFallback = () => {
    if (cancelled) return;
    const qFallback = query(colRef, where('uid', '==', uid), limit(maxCount));
    unsub = onSnapshot(
      qFallback,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        onData(sortByTimestampDesc(rows, orderField));
      },
      (err) => onError?.(err)
    );
  };

  if (missingIndexCollections.has(collectionName)) {
    startFallback();
  } else {
    const qPrimary = query(colRef, where('uid', '==', uid), orderBy(orderField, 'desc'), limit(maxCount));
    unsub = onSnapshot(
      qPrimary,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        onData(rows);
      },
      (err) => {
        if (err?.code === 'failed-precondition') {
          missingIndexCollections.add(collectionName);
          startFallback();
        } else {
          onError?.(err);
        }
      }
    );
  }

  return () => {
    cancelled = true;
    unsub();
  };
}

/**
 * Save a discrete hardware weight reading directly to Firebase Firestore.
 * Simulation readings are strictly rejected.
 */
export async function saveWeightReading(user, payload) {
  ensureReady(user);
  if (payload.isSimulation) {
    throw new Error('Simulated readings are strictly prohibited from being saved as hardware readings.');
  }

  const record = {
    uid: user.uid,
    weightKg: Number(payload.weightKg),
    rawValue: Number(payload.rawValue ?? payload.weightKg),
    unit: String(payload.unit || 'KG').slice(0, 10),
    stability: String(payload.stability || 'UNKNOWN').slice(0, 20),
    weightType: String(payload.weightType || 'UNKNOWN').slice(0, 20),
    deviceId: String(payload.deviceId || 'UNKNOWN_SERIAL_DEVICE').slice(0, 120),
    transport: String(payload.transport || 'WEB_SERIAL').slice(0, 30),
    protocolName: String(payload.protocolName || 'Configured Protocol').slice(0, 120),
    rawAscii: String(payload.rawAscii || '').slice(0, 500),
    rawHex: String(payload.rawHex || '').slice(0, 1000),
    isHardwareVerified: true,
    recordedAt: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, 'weight_readings'), record);
  return { id: ref.id, ...record, recordedAt: new Date().toISOString() };
}

export async function fetchWeightReadings(user, maxCount = 200) {
  ensureReady(user);
  return runUserScopedQuery('weight_readings', user.uid, 'recordedAt', maxCount);
}

export function subscribeWeightReadings(user, onData, onError, maxCount = 250) {
  return subscribeUserScopedCollection('weight_readings', user?.uid, 'recordedAt', maxCount, onData, onError);
}

/**
 * Confirm and store a weighbridge ticket directly in Firebase Firestore.
 */
export async function createWeighbridgeTicket(user, ticket) {
  ensureReady(user);
  if (ticket.isSimulation) {
    throw new Error('Simulated weights cannot be saved as official weighbridge tickets.');
  }

  const grossKg = Number(ticket.grossWeightKg);
  const tareKg = Number(ticket.tareWeightKg);
  const netKg = Number((grossKg - tareKg).toFixed(3));

  if (!Number.isFinite(grossKg) || grossKg <= 0 || !Number.isFinite(tareKg) || tareKg < 0 || netKg < 0) {
    throw new Error('Invalid ticket weights: Gross > 0, Tare >= 0, and Net = Gross - Tare >= 0 required.');
  }

  const record = {
    uid: user.uid,
    ticketNumber: String(ticket.ticketNumber || '').trim().slice(0, 50),
    vehicleNumber: String(ticket.vehicleNumber || '').trim().toUpperCase().slice(0, 40),
    materialType: String(ticket.materialType || '').trim().slice(0, 80),
    buyer: String(ticket.buyer || '').trim().slice(0, 120),
    supplier: String(ticket.supplier || '').trim().slice(0, 120),
    contactPerson: String(ticket.contactPerson || '').trim().slice(0, 100),
    contactNumber: String(ticket.contactNumber || '').trim().slice(0, 30),
    grossWeightKg: grossKg,
    tareWeightKg: tareKg,
    netWeightKg: netKg,
    unit: String(ticket.unit || 'KG').slice(0, 10),
    grossSource: ticket.grossSource === 'HARDWARE_LIVE' ? 'HARDWARE_LIVE' : 'MANUAL_ENTRY',
    tareSource: ticket.tareSource === 'HARDWARE_LIVE' ? 'HARDWARE_LIVE' : 'MANUAL_ENTRY',
    isHardwareVerified: ticket.grossSource === 'HARDWARE_LIVE' && ticket.tareSource === 'HARDWARE_LIVE',
    deviceId: String(ticket.deviceId || 'LOCAL_WEIGHBRIDGE').slice(0, 120),
    rawSampleAscii: String(ticket.rawSampleAscii || '').slice(0, 500),
    operatorEmail: String(user.email || 'operator').slice(0, 120),
    ticketTimestamp: String(ticket.ticketTimestamp || new Date().toISOString()).slice(0, 64),
    status: 'CONFIRMED',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, 'weighbridge_tickets'), record);
  return { id: ref.id, ...record, createdAt: new Date().toISOString() };
}

export async function voidWeighbridgeTicket(user, ticketId) {
  ensureReady(user);
  await updateDoc(doc(db, 'weighbridge_tickets', ticketId), {
    status: 'VOIDED',
    updatedAt: serverTimestamp(),
  });
}

export async function fetchWeighbridgeTickets(user, maxCount = 200) {
  ensureReady(user);
  return runUserScopedQuery('weighbridge_tickets', user.uid, 'createdAt', maxCount);
}

/**
 * Save device lifecycle, site open, IP/MAC telemetry, and port snapshot logs to Firebase Firestore.
 */
export async function saveDeviceLog(user, entry) {
  ensureReady(user);
  const record = {
    uid: user.uid,
    eventType: String(entry.eventType || 'INFO').slice(0, 40),
    level: ['INFO', 'WARN', 'ERROR'].includes(entry.level) ? entry.level : 'INFO',
    message: String(entry.message || '').slice(0, 500),
    deviceId: String(entry.deviceId || 'UNSPECIFIED').slice(0, 120),
    portName: String(entry.portName || '').slice(0, 64),
    transport: String(entry.transport || 'SYSTEM').slice(0, 30),
    errorCode: String(entry.errorCode || '').slice(0, 64),
    createdAt: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, 'device_logs'), record);
  return { id: ref.id, ...record, createdAt: new Date().toISOString() };
}

export async function fetchDeviceLogs(user, maxCount = 250) {
  ensureReady(user);
  return runUserScopedQuery('device_logs', user.uid, 'createdAt', maxCount);
}

export function subscribeDeviceLogs(user, onData, onError, maxCount = 250) {
  return subscribeUserScopedCollection('device_logs', user?.uid, 'createdAt', maxCount, onData, onError);
}
