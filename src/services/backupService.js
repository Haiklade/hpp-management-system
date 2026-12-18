/**
 * Backup & restore seluruh data dalam format JSON.
 * Data lama TIDAK diubah sebelum file backup lolos validasi (validateBackup).
 */
import { APP_ID, APP_VERSION, ARRAY_COLLECTIONS, SCHEMA_VERSION } from '../config/constants.js';
import { migrateData, normalizeAllData } from './migrations.js';

const BACKUP_COLLECTIONS = ['products', 'ingredients', 'fixedCosts', 'categories', 'transactions', 'cashEntries', 'settings', 'activityLogs', 'appMetadata'];

/** Bangun objek backup dari state aplikasi. */
export function createBackup(state, now = new Date()) {
  const data = {};
  BACKUP_COLLECTIONS.forEach((name) => {
    data[name] = state[name];
  });
  return {
    app: APP_ID,
    appVersion: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    counts: countRecords(data),
    data,
  };
}

export function countRecords(data = {}) {
  const counts = {};
  ARRAY_COLLECTIONS.forEach((name) => {
    counts[name] = Array.isArray(data[name]) ? data[name].length : 0;
  });
  return counts;
}

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Validasi struktur file backup.
 * @param {unknown} json - hasil JSON.parse
 * @returns {{valid: boolean, errors: string[], warnings: string[], data: object|null, counts: object, exportedAt: string|null}}
 */
export function validateBackup(json) {
  const errors = [];
  const warnings = [];
  const fail = () => ({ valid: false, errors, warnings, data: null, counts: {}, exportedAt: null });

  if (!isPlainObject(json)) {
    errors.push('File bukan objek JSON yang valid.');
    return fail();
  }
  if (json.app !== APP_ID) {
    errors.push('File ini bukan backup dari HPP Management System.');
    return fail();
  }
  if (!isPlainObject(json.data)) {
    errors.push('Bagian "data" tidak ditemukan di file backup.');
    return fail();
  }
  const schemaVersion = Number(json.schemaVersion);
  if (!Number.isFinite(schemaVersion) || schemaVersion < 0) {
    errors.push('Versi skema backup tidak valid.');
    return fail();
  }
  if (schemaVersion > SCHEMA_VERSION) {
    errors.push(`Backup dibuat oleh versi aplikasi yang lebih baru (skema v${schemaVersion}). Perbarui aplikasi terlebih dahulu.`);
    return fail();
  }

  ARRAY_COLLECTIONS.forEach((name) => {
    const value = json.data[name];
    if (value === undefined) {
      warnings.push(`Koleksi "${name}" tidak ada di backup dan akan dianggap kosong.`);
      return;
    }
    if (!Array.isArray(value)) {
      errors.push(`Koleksi "${name}" harus berupa array.`);
      return;
    }
    const invalid = value.filter((item) => !isPlainObject(item) || typeof item.id !== 'string' || item.id.trim() === '');
    if (invalid.length > 0) errors.push(`${invalid.length} data pada "${name}" tidak memiliki ID yang valid.`);
    const ids = value.filter(isPlainObject).map((item) => item.id);
    if (new Set(ids).size !== ids.length) errors.push(`Terdapat ID ganda pada koleksi "${name}".`);
  });

  (json.data.products || []).forEach((product, index) => {
    if (isPlainObject(product) && (typeof product.name !== 'string' || product.name.trim() === '')) {
      errors.push(`Produk ke-${index + 1} tidak memiliki nama.`);
    }
  });

  if (json.data.settings !== undefined && !isPlainObject(json.data.settings)) {
    errors.push('Pengaturan pada backup tidak valid.');
  }

  if (errors.length > 0) return fail();

  try {
    const { data: migrated } = migrateData({ ...json.data }, schemaVersion);
    const data = normalizeAllData(migrated);
    return {
      valid: true,
      errors,
      warnings,
      data,
      counts: countRecords(data),
      exportedAt: typeof json.exportedAt === 'string' ? json.exportedAt : null,
    };
  } catch (error) {
    errors.push(error.message || 'Gagal memproses data backup.');
    return fail();
  }
}

/** Gabungkan dua koleksi berdasarkan ID; konflik dimenangkan data dengan updatedAt terbaru. */
export function mergeById(existing = [], incoming = []) {
  const map = new Map(existing.map((item) => [item.id, item]));
  incoming.forEach((item) => {
    const current = map.get(item.id);
    if (!current) {
      map.set(item.id, item);
      return;
    }
    const currentTime = new Date(current.updatedAt || current.timestamp || 0).getTime();
    const incomingTime = new Date(item.updatedAt || item.timestamp || 0).getTime();
    if (incomingTime >= currentTime) map.set(item.id, item);
  });
  return Array.from(map.values());
}

/**
 * Terapkan restore ke state.
 * @param {'replace'|'merge'} mode - replace: ganti semua data; merge: gabungkan berdasarkan ID (pengaturan saat ini dipertahankan).
 */
export function applyRestore(currentState, backupData, mode = 'replace', now = new Date()) {
  const restoredAt = now.toISOString();
  if (mode === 'merge') {
    return {
      products: mergeById(currentState.products, backupData.products),
      ingredients: mergeById(currentState.ingredients, backupData.ingredients),
      fixedCosts: mergeById(currentState.fixedCosts, backupData.fixedCosts),
      categories: mergeById(currentState.categories, backupData.categories),
      transactions: mergeById(currentState.transactions, backupData.transactions),
      cashEntries: mergeById(currentState.cashEntries, backupData.cashEntries),
      activityLogs: mergeById(currentState.activityLogs, backupData.activityLogs).sort(
        (a, b) => new Date(b.timestamp) - new Date(a.timestamp),
      ),
      settings: currentState.settings,
      appMetadata: { ...currentState.appMetadata, lastRestoreAt: restoredAt },
    };
  }
  return {
    ...backupData,
    appMetadata: { ...backupData.appMetadata, seeded: true, lastRestoreAt: restoredAt },
  };
}
