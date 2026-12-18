/**
 * Schema versioning & migrasi data.
 * Setiap migrasi menerima data versi (n-1) dan mengembalikan data versi n.
 * Cara menambah versi: naikkan SCHEMA_VERSION di constants.js lalu daftarkan MIGRATIONS[n].
 */
import { ARRAY_COLLECTIONS, SCHEMA_VERSION } from '../config/constants.js';
import { normalizeProduct } from './productService.js';
import {
  normalizeActivityLog,
  normalizeCashEntry,
  normalizeCategory,
  normalizeFixedCost,
  normalizeIngredient,
  normalizeMetadata,
  normalizeSettings,
  normalizeTransaction,
} from './entityService.js';

export const MIGRATIONS = {
  /** v0 (data tanpa versi) → v1: pastikan semua koleksi berbentuk array dan kategori bertipe. */
  1: (data) => {
    const next = { ...data };
    ARRAY_COLLECTIONS.forEach((name) => {
      if (!Array.isArray(next[name])) next[name] = [];
    });
    next.categories = next.categories.map((category) => ({ type: 'product', ...category }));
    return next;
  },
};

/**
 * Jalankan migrasi berurutan dari `fromVersion` ke `toVersion`.
 * @returns {{data: object, version: number, migrated: boolean}}
 */
export function migrateData(data, fromVersion = 0, toVersion = SCHEMA_VERSION) {
  let version = Number.isFinite(Number(fromVersion)) ? Number(fromVersion) : 0;
  if (version > toVersion) {
    throw new Error(`Data dibuat oleh versi aplikasi yang lebih baru (skema v${version}). Perbarui aplikasi terlebih dahulu.`);
  }
  let current = data;
  const startVersion = version;
  while (version < toVersion) {
    const migrate = MIGRATIONS[version + 1];
    if (!migrate) throw new Error(`Migrasi skema v${version + 1} tidak ditemukan.`);
    current = migrate(current);
    version += 1;
  }
  return { data: current, version, migrated: version !== startVersion };
}

const asArray = (value) => (Array.isArray(value) ? value : []);

/** Normalisasi seluruh koleksi agar strukturnya lengkap dan aman dipakai UI. */
export function normalizeAllData(data = {}) {
  return {
    products: asArray(data.products).filter((item) => item && typeof item === 'object').map(normalizeProduct),
    ingredients: asArray(data.ingredients).filter((item) => item && typeof item === 'object').map(normalizeIngredient),
    fixedCosts: asArray(data.fixedCosts).filter((item) => item && typeof item === 'object').map(normalizeFixedCost),
    categories: asArray(data.categories).filter((item) => item && typeof item === 'object').map(normalizeCategory),
    transactions: asArray(data.transactions).filter((item) => item && typeof item === 'object').map(normalizeTransaction),
    cashEntries: asArray(data.cashEntries).filter((item) => item && typeof item === 'object').map(normalizeCashEntry),
    settings: normalizeSettings(data.settings),
    activityLogs: asArray(data.activityLogs).filter((item) => item && typeof item === 'object').map(normalizeActivityLog),
    appMetadata: normalizeMetadata({ ...(data.appMetadata || {}), schemaVersion: SCHEMA_VERSION }),
  };
}
