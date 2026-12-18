/**
 * Utilitas tanggal berbasis locale Indonesia.
 * Tanggal transaksi/biaya disimpan sebagai "YYYY-MM-DD" (tanggal lokal),
 * sedangkan timestamp (createdAt/updatedAt) disimpan sebagai ISO string.
 */

const LOCALE = 'id-ID';
const DAY_MS = 24 * 60 * 60 * 1000;

const DATE_STYLE_OPTIONS = {
  short: { day: '2-digit', month: '2-digit', year: 'numeric' },
  medium: { day: 'numeric', month: 'short', year: 'numeric' },
  long: { day: 'numeric', month: 'long', year: 'numeric' },
};

export function nowIso() {
  return new Date().toISOString();
}

/** Mengubah string/Date menjadi Date yang valid, atau null. "YYYY-MM-DD" dibaca sebagai tanggal lokal. */
export function toDate(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value, style = 'medium') {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat(LOCALE, DATE_STYLE_OPTIONS[style] || DATE_STYLE_OPTIONS.medium).format(date);
}

export function formatDateTime(value, style = 'medium') {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat(LOCALE, {
    ...(DATE_STYLE_OPTIONS[style] || DATE_STYLE_OPTIONS.medium),
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** "3 jam lalu", "kemarin", dsb. */
export function formatRelativeTime(value, now = new Date()) {
  const date = toDate(value);
  if (!date) return '—';
  const diffSeconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const formatter = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
  const units = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];
  for (const [unit, seconds] of units) {
    if (Math.abs(diffSeconds) >= seconds) {
      return formatter.format(Math.round(diffSeconds / seconds), unit);
    }
  }
  return 'baru saja';
}

/** Date → "YYYY-MM-DD" (tanggal lokal). */
export function toDateInputValue(value = new Date()) {
  const date = toDate(value);
  if (!date) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function startOfDay(date) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

export function endOfDay(date) {
  const result = new Date(date);
  result.setHours(23, 59, 59, 999);
  return result;
}

/** Minggu dimulai hari Senin (konvensi Indonesia). */
export function startOfWeek(date) {
  const result = startOfDay(date);
  const offset = (result.getDay() + 6) % 7;
  result.setDate(result.getDate() - offset);
  return result;
}

export function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function endOfMonth(date) {
  return endOfDay(new Date(date.getFullYear(), date.getMonth() + 1, 0));
}

export function startOfYear(date) {
  return new Date(date.getFullYear(), 0, 1);
}

export function endOfYear(date) {
  return endOfDay(new Date(date.getFullYear(), 11, 31));
}

export function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function addMonths(date, months) {
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
}

/**
 * Rentang tanggal berdasarkan preset.
 * @param {'today'|'week'|'month'|'year'|'custom'|'all'} preset
 * @param {{start?: string, end?: string}} custom - "YYYY-MM-DD"
 * @returns {{start: Date, end: Date}|null} null untuk "all" atau rentang khusus tidak valid.
 */
export function getPeriodRange(preset, custom = {}, now = new Date()) {
  switch (preset) {
    case 'today':
      return { start: startOfDay(now), end: endOfDay(now) };
    case 'week':
      return { start: startOfWeek(now), end: endOfDay(addDays(startOfWeek(now), 6)) };
    case 'month':
      return { start: startOfMonth(now), end: endOfMonth(now) };
    case 'lastMonth': {
      const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return { start: previous, end: endOfMonth(previous) };
    }
    case 'year':
      return { start: startOfYear(now), end: endOfYear(now) };
    case 'custom': {
      const start = toDate(custom.start);
      const end = toDate(custom.end);
      if (!start || !end || start > end) return null;
      return { start: startOfDay(start), end: endOfDay(end) };
    }
    default:
      return null;
  }
}

/** Apakah tanggal berada dalam rentang (inklusif). Rentang null = semua tanggal. */
export function isWithinRange(value, range) {
  if (!range) return true;
  const date = toDate(value);
  if (!date) return false;
  return date >= range.start && date <= range.end;
}

/** Jumlah hari kalender dalam rentang (inklusif). */
export function daysInRange(range) {
  if (!range) return 0;
  return Math.max(1, Math.round((endOfDay(range.end).getTime() - startOfDay(range.start).getTime() + 1) / DAY_MS));
}

export function monthKey(value) {
  const date = toDate(value);
  if (!date) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** Daftar n bulan terakhir (termasuk bulan ini), dari yang paling lama. */
export function getLastMonths(count, now = new Date()) {
  const months = [];
  for (let index = count - 1; index >= 0; index -= 1) {
    const start = new Date(now.getFullYear(), now.getMonth() - index, 1);
    months.push({
      key: monthKey(start),
      label: new Intl.DateTimeFormat(LOCALE, { month: 'short', year: '2-digit' }).format(start),
      start,
      end: endOfMonth(start),
    });
  }
  return months;
}
