/**
 * STORAGE LAYER
 * - createLocalStorageAdapter: akses mentah localStorage (sinkron) + penanganan JSON rusak & kuota.
 * - createRepository: abstraksi async (Promise) di atas adapter. Untuk migrasi ke PHP/MySQL
 *   atau REST API cukup buat adapter/repository baru dengan method yang sama
 *   (loadAll, save, saveMany, clear, getUsage) tanpa mengubah UI.
 */
import { COLLECTIONS, STORAGE_LIMIT_BYTES, STORAGE_PREFIX, STORAGE_WARNING_RATIO } from '../config/constants.js';

export class StorageError extends Error {
  constructor(code, message, cause) {
    super(message);
    this.name = 'StorageError';
    this.code = code;
    this.cause = cause;
  }
}

function isQuotaError(error) {
  return (
    error instanceof DOMException &&
    (error.code === 22 || error.code === 1014 || error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  );
}

/** Penyimpanan memori untuk lingkungan tanpa localStorage (mode privat ketat / pengujian). */
export function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    key: (index) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    },
  };
}

function resolveStorage(storage) {
  if (storage) return storage;
  try {
    const candidate = globalThis.localStorage;
    const probeKey = `${STORAGE_PREFIX}__probe__`;
    candidate.setItem(probeKey, '1');
    candidate.removeItem(probeKey);
    return candidate;
  } catch {
    return null;
  }
}

export function createLocalStorageAdapter(storageOverride, prefix = STORAGE_PREFIX) {
  const storage = resolveStorage(storageOverride);
  const backend = storage || createMemoryStorage();

  return {
    persistent: Boolean(storage),

    /** @returns {{status: 'ok'|'missing'|'corrupt', value?: any}} */
    read(key) {
      const raw = backend.getItem(prefix + key);
      if (raw === null) return { status: 'missing' };
      try {
        return { status: 'ok', value: JSON.parse(raw) };
      } catch {
        // Simpan salinan data rusak agar tidak hilang, lalu laporkan.
        try {
          backend.setItem(`${prefix}corrupt:${key}:${Date.now()}`, raw);
        } catch {
          /* kapasitas penuh: abaikan salinan */
        }
        return { status: 'corrupt' };
      }
    },

    write(key, value) {
      try {
        backend.setItem(prefix + key, JSON.stringify(value));
      } catch (error) {
        if (isQuotaError(error)) {
          throw new StorageError('quota', 'Kapasitas penyimpanan browser penuh. Hapus foto produk atau data lama, lalu coba lagi.', error);
        }
        throw new StorageError('write', 'Gagal menyimpan data ke browser.', error);
      }
    },

    remove(key) {
      backend.removeItem(prefix + key);
    },

    /** Daftar semua kunci milik aplikasi (termasuk salinan data rusak). */
    keys() {
      const result = [];
      for (let index = 0; index < backend.length; index += 1) {
        const key = backend.key(index);
        if (key && key.startsWith(prefix)) result.push(key);
      }
      return result;
    },

    /** Perkiraan pemakaian (localStorage menyimpan UTF-16 → 2 byte per karakter). */
    usage() {
      let characters = 0;
      this.keys().forEach((key) => {
        characters += key.length + (backend.getItem(key) || '').length;
      });
      const bytes = characters * 2;
      const ratio = bytes / STORAGE_LIMIT_BYTES;
      return { bytes, limit: STORAGE_LIMIT_BYTES, ratio, isNearLimit: ratio >= STORAGE_WARNING_RATIO };
    },
  };
}

/**
 * Repository async di atas adapter.
 * @param {ReturnType<typeof createLocalStorageAdapter>} adapter
 */
export function createRepository(adapter) {
  return {
    isPersistent: () => adapter.persistent,

    async loadAll() {
      const data = {};
      const warnings = [];
      COLLECTIONS.forEach((name) => {
        const result = adapter.read(name);
        if (result.status === 'ok') data[name] = result.value;
        if (result.status === 'corrupt') {
          warnings.push(`Data "${name}" rusak dan tidak bisa dibaca. Salinan mentahnya disimpan; data diganti nilai default.`);
        }
      });
      return { data, warnings };
    },

    async save(name, value) {
      if (!COLLECTIONS.includes(name)) throw new StorageError('unknown', `Koleksi tidak dikenal: ${name}`);
      adapter.write(name, value);
    },

    async saveMany(entries) {
      Object.entries(entries).forEach(([name, value]) => {
        if (COLLECTIONS.includes(name)) adapter.write(name, value);
      });
    },

    async clear() {
      adapter.keys().forEach((key) => adapter.remove(key.slice(STORAGE_PREFIX.length)));
    },

    getUsage() {
      return adapter.usage();
    },
  };
}

let defaultRepository = null;

/** Repository default aplikasi (localStorage). */
export function getRepository() {
  if (!defaultRepository) defaultRepository = createRepository(createLocalStorageAdapter());
  return defaultRepository;
}
