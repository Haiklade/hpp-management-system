/**
 * Ekspor data ke CSV, Excel (XLSX), dan JSON.
 *
 * Definisi kolom laporan: { key, label, type }
 * type: text | number | currency | currencyPrecise | percent | date | datetime
 * Nilai persen di data berupa angka persen (40 = 40%).
 */
import { roundTo } from '../utils/currency.js';
import { toDate, toDateInputValue } from '../utils/date.js';

const CSV_INJECTION_PATTERN = /^[=+\-@\t\r]/;

export function getColumnHeader(column) {
  if (column.type === 'currency' || column.type === 'currencyPrecise') return `${column.label} (Rp)`;
  if (column.type === 'percent') return `${column.label} (%)`;
  return column.label;
}

function formatDateTimeForCsv(value) {
  const date = toDate(value);
  if (!date) return '';
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  return `${toDateInputValue(date)} ${time}`;
}

/** Format satu sel CSV. Teks yang diawali = + - @ diberi awalan ' untuk mencegah CSV injection. */
export function formatCsvCell(value, type = 'text', { decimalSeparator = ',' } = {}) {
  if (value === null || value === undefined || value === '') return '';
  if (type === 'date') return toDateInputValue(value);
  if (type === 'datetime') return formatDateTimeForCsv(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    const text = String(roundTo(value, type === 'number' ? 4 : 2));
    return decimalSeparator === ',' ? text.replace('.', ',') : text;
  }
  const text = String(value);
  return CSV_INJECTION_PATTERN.test(text) ? `'${text}` : text;
}

function escapeCsv(text, delimiter) {
  if (text.includes(delimiter) || text.includes('"') || text.includes('\n') || text.includes('\r')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Bangun string CSV.
 * delimiter ";" (Excel Indonesia) memakai koma desimal; delimiter "," memakai titik desimal.
 */
export function toCsv(columns, rows, { delimiter = ';' } = {}) {
  const decimalSeparator = delimiter === ';' ? ',' : '.';
  const header = columns.map((column) => escapeCsv(getColumnHeader(column), delimiter)).join(delimiter);
  const body = rows.map((row) =>
    columns.map((column) => escapeCsv(formatCsvCell(row[column.key], column.type, { decimalSeparator }), delimiter)).join(delimiter),
  );
  return [header, ...body].join('\r\n');
}

export function buildFilename(base, extension, now = new Date()) {
  const slug = String(base)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'export'}-${toDateInputValue(now)}.${extension}`;
}

/** Unduh konten sebagai file di browser. */
export function downloadBlob(content, filename, mimeType) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Ekspor satu laporan ke CSV (UTF-8 dengan BOM agar karakter terbaca benar di Excel). */
export function exportReportCsv(report, { delimiter = ';' } = {}) {
  const csv = toCsv(report.columns, report.rows, { delimiter });
  downloadBlob(`\uFEFF${csv}`, buildFilename(report.title, 'csv'), 'text/csv;charset=utf-8');
}

export function exportJson(data, baseName) {
  downloadBlob(JSON.stringify(data, null, 2), buildFilename(baseName, 'json'), 'application/json');
}

const XLSX_FORMATS = {
  currency: '"Rp" #,##0',
  currencyPrecise: '"Rp" #,##0.00',
  percent: '0.0%',
  number: '#,##0.##',
  date: 'dd/mm/yyyy',
  datetime: 'dd/mm/yyyy hh:mm',
};

function toXlsxValue(value, type) {
  if (value === null || value === undefined || value === '') return null;
  if (type === 'date' || type === 'datetime') return toDate(value);
  if (type === 'percent') return typeof value === 'number' && Number.isFinite(value) ? value / 100 : null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  return String(value);
}

function safeSheetName(name, usedNames) {
  const base = String(name).replace(/[[\]:*?/\\]/g, ' ').slice(0, 31).trim() || 'Sheet';
  let candidate = base;
  let counter = 2;
  while (usedNames.has(candidate)) {
    const suffix = ` (${counter})`;
    candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }
  usedNames.add(candidate);
  return candidate;
}

/**
 * Ekspor satu atau beberapa laporan ke satu file Excel (satu sheet per laporan).
 * Library xlsx dimuat dinamis agar tidak membebani halaman lain.
 */
export async function exportReportsXlsx(reports, baseName) {
  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();
  const usedNames = new Set();

  reports.forEach((report) => {
    const header = report.columns.map(getColumnHeader);
    const body = report.rows.map((row) => report.columns.map((column) => toXlsxValue(row[column.key], column.type)));
    const sheet = XLSX.utils.aoa_to_sheet([header, ...body], { cellDates: true });

    report.columns.forEach((column, columnIndex) => {
      const format = XLSX_FORMATS[column.type];
      if (!format) return;
      for (let rowIndex = 1; rowIndex <= body.length; rowIndex += 1) {
        const cell = sheet[XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex })];
        if (cell && (cell.t === 'n' || cell.t === 'd')) cell.z = format;
      }
    });

    sheet['!cols'] = report.columns.map((column, columnIndex) => {
      const longest = Math.max(
        header[columnIndex].length,
        ...report.rows.slice(0, 200).map((row) => String(row[column.key] ?? '').length),
      );
      return { wch: Math.min(48, Math.max(10, longest + 2)) };
    });

    XLSX.utils.book_append_sheet(workbook, sheet, safeSheetName(report.sheetName || report.title, usedNames));
  });

  XLSX.writeFile(workbook, buildFilename(baseName, 'xlsx'), { compression: true });
}
