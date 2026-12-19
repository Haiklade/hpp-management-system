/**
 * Utilitas format & parsing angka untuk locale Indonesia (id-ID).
 * Format Rupiah memakai Intl.NumberFormat('id-ID') → "Rp 1.250.000".
 */

const LOCALE = 'id-ID';
const formatterCache = new Map();

function getFormatter(cacheKey, options) {
  if (!formatterCache.has(cacheKey)) {
    formatterCache.set(cacheKey, new Intl.NumberFormat(LOCALE, options));
  }
  return formatterCache.get(cacheKey);
}

/** Pembulatan simetris (half away from zero) ke n desimal. */
export function roundTo(value, decimals = 2) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  const factor = 10 ** decimals;
  const rounded = (Math.sign(number) * Math.round((Math.abs(number) + Number.EPSILON) * factor)) / factor;
  return normalizeZero(rounded);
}

/** Mengubah -0 dan angka sangat kecil menjadi 0 agar tidak tampil "-Rp 0". */
export function normalizeZero(value) {
  return Math.abs(value) < 1e-9 ? 0 : value;
}

function isMissing(value) {
  return value === null || value === undefined || value === '' || !Number.isFinite(Number(value));
}

/**
 * Format nominal Rupiah: "Rp 1.250.000", "-Rp 5.000".
 * Disusun manual (bukan style:'currency') karena Safari iOS menampilkan "Rp0" tanpa spasi,
 * sehingga tampilan berbeda antar browser. Spasi tak-terputus menjaga "Rp" tetap satu baris dengan angkanya.
 * @param {number} value
 * @param {{precise?: boolean, fallback?: string}} [options]
 *   precise=true menampilkan hingga 2 desimal (untuk harga per gram/ml, HPP per unit).
 */
export function formatRupiah(value, { precise = false, fallback = '—' } = {}) {
  if (isMissing(value)) return fallback;
  const decimals = precise ? 2 : 0;
  const rounded = roundTo(Number(value), decimals);
  const digits = getFormatter(`idr-${decimals}`, { minimumFractionDigits: 0, maximumFractionDigits: decimals }).format(Math.abs(rounded));
  return `${rounded < 0 ? '-' : ''}Rp\u00a0${digits}`;
}

/** Format angka biasa dengan pemisah ribuan titik dan desimal koma. */
export function formatNumber(value, { maximumFractionDigits = 2, minimumFractionDigits = 0, fallback = '—' } = {}) {
  if (isMissing(value)) return fallback;
  const formatter = getFormatter(`num-${minimumFractionDigits}-${maximumFractionDigits}`, {
    minimumFractionDigits,
    maximumFractionDigits,
  });
  return formatter.format(roundTo(Number(value), maximumFractionDigits));
}

/** Format persen dari nilai persen (40 → "40%"). */
export function formatPercent(value, { digits = 1, fallback = '—' } = {}) {
  if (isMissing(value)) return fallback;
  return `${formatNumber(value, { maximumFractionDigits: digits })}%`;
}

/** Format ringkas untuk sumbu grafik: 1.250.000 → "1,25 jt". */
export function formatCompactNumber(value) {
  if (isMissing(value)) return '—';
  const formatter = getFormatter('compact', { notation: 'compact', maximumFractionDigits: 1 });
  return formatter.format(Number(value));
}

export function formatCompactRupiah(value) {
  if (isMissing(value)) return '—';
  const number = Number(value);
  const sign = number < 0 ? '-' : '';
  return `${sign}Rp ${formatCompactNumber(Math.abs(number))}`;
}

/** Format angka untuk ditampilkan di dalam input (tanpa simbol mata uang). */
export function formatInputNumber(value, maximumFractionDigits = 2) {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return '';
  return formatNumber(value, { maximumFractionDigits, fallback: '' });
}

/**
 * Parsing angka format Indonesia dari input teks.
 * - "1.250.000" → 1250000 (titik = pemisah ribuan)
 * - "12,5"      → 12.5    (koma = desimal)
 * - "1.250,75"  → 1250.75
 * - "12.5"      → 12.5    (satu titik yang bukan pola ribuan dianggap desimal)
 * - "1,250.50"  → 1250.5  (format Inggris tetap dikenali)
 * @returns {number|null} null bila kosong, NaN bila tidak valid.
 */
export function parseLocaleNumber(input) {
  if (typeof input === 'number') return Number.isFinite(input) ? input : NaN;
  if (input === null || input === undefined) return null;

  let text = String(input).trim().replace(/\s/g, '').replace(/^rp\.?/i, '').replace(/%$/, '');
  if (text === '') return null;

  let negative = false;
  if (text.startsWith('-')) {
    negative = true;
    text = text.slice(1);
  }
  if (!/^[\d.,]+$/.test(text) || !/\d/.test(text)) return NaN;

  const commaCount = (text.match(/,/g) || []).length;
  const dotCount = (text.match(/\./g) || []).length;
  let normalized;

  if (commaCount > 0 && dotCount > 0) {
    // Separator yang muncul terakhir adalah desimal.
    if (text.lastIndexOf(',') > text.lastIndexOf('.')) {
      if (commaCount > 1) return NaN;
      normalized = text.replace(/\./g, '').replace(',', '.');
    } else {
      if (dotCount > 1) return NaN;
      normalized = text.replace(/,/g, '');
    }
  } else if (commaCount > 0) {
    if (commaCount > 1) return NaN;
    normalized = text.replace(',', '.');
  } else if (dotCount > 0) {
    if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
      normalized = text.replace(/\./g, '');
    } else if (dotCount === 1) {
      normalized = text;
    } else {
      return NaN;
    }
  } else {
    normalized = text;
  }

  const number = Number(normalized);
  if (!Number.isFinite(number)) return NaN;
  return negative ? -number : number;
}
