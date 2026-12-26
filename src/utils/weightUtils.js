/**
 * Weight conversion, formatting, and ticket validation utilities.
 */

export function formatWeight(weightKg, displayUnit = 'KG') {
  if (weightKg === null || weightKg === undefined || !Number.isFinite(Number(weightKg))) {
    return '--';
  }
  const numericKg = Number(weightKg);
  if (displayUnit === 'TON') {
    return (numericKg / 1000).toFixed(3);
  }
  return Number.isInteger(numericKg) ? numericKg.toLocaleString('en-IN') : numericKg.toFixed(2);
}

export function formatWeightNumeric(weightKg, displayUnit = 'KG') {
  if (weightKg === null || weightKg === undefined || !Number.isFinite(Number(weightKg))) {
    return '';
  }
  const numericKg = Number(weightKg);
  if (displayUnit === 'TON') {
    return (numericKg / 1000).toFixed(3);
  }
  return Number.isInteger(numericKg) ? String(numericKg) : numericKg.toFixed(2);
}

export function calculateNetWeight(grossKg, tareKg) {
  const g = grossKg === '' || grossKg === null || grossKg === undefined ? NaN : Number(grossKg);
  const t = tareKg === '' || tareKg === null || tareKg === undefined ? NaN : Number(tareKg);

  if (!Number.isFinite(g) || g <= 0) {
    return {
      netKg: null,
      isValid: false,
      error: 'Valid Gross Weight (> 0 kg) is required.',
    };
  }
  if (!Number.isFinite(t) || t < 0) {
    return {
      netKg: null,
      isValid: false,
      error: 'Valid Tare Weight (>= 0 kg) is required.',
    };
  }
  if (t > g) {
    return {
      netKg: null,
      isValid: false,
      error: 'Tare Weight cannot exceed Gross Weight.',
    };
  }

  return {
    netKg: Number((g - t).toFixed(3)),
    isValid: true,
    error: null,
  };
}

export function generateTicketNumber(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  return `WG-${y}${m}${d}-${suffix}`;
}

export function formatTimestamp(ts) {
  if (!ts) return 'Never';
  const date = typeof ts?.toDate === 'function' ? ts.toDate() : new Date(ts);
  if (Number.isNaN(date.getTime())) return 'Invalid time';
  return date.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}
