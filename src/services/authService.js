/**
 * Kunci aplikasi di perangkat (login 1 admin, tanpa server).
 *
 * Batasan yang disengaja: aplikasi ini statis (GitHub Pages) dan datanya ada di localStorage,
 * jadi kunci ini menghalangi orang yang memakai HP/laptop yang sama, BUKAN keamanan tingkat
 * server. Karena itu password tidak pernah ditulis di kode: admin membuatnya sendiri saat
 * pertama membuka aplikasi, dan yang disimpan hanya hash PBKDF2-SHA256 + salt acak.
 *
 * Disimpan di luar prefix "hpp:" agar tidak ikut backup JSON dan tidak terhapus oleh
 * "Reset semua data" (reset data ≠ membuka kunci).
 */

export const LOCK_POLICY = {
  storageKey: 'hpp-lock:v1',
  sessionKey: 'hpp-lock:session',
  /** OWASP Password Storage Cheat Sheet: PBKDF2-HMAC-SHA256 ≥ 600.000 iterasi. */
  iterations: 600000,
  minPasswordLength: 8,
  maxAttempts: 5,
  baseLockMs: 30 * 1000,
  maxLockMs: 15 * 60 * 1000,
};

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,32}$/;
const GENERIC_LOGIN_ERROR = 'ID atau password salah.';

const encoder = new TextEncoder();
const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

function getSubtle() {
  const subtle = globalThis.crypto?.subtle;
  // crypto.subtle hanya ada di konteks aman (https / localhost).
  if (!subtle) throw new Error('Browser tidak mendukung enkripsi. Buka aplikasi lewat https.');
  return subtle;
}

async function deriveHash(password, saltBytes, iterations) {
  const subtle = getSubtle();
  const key = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations }, key, 256);
  return new Uint8Array(bits);
}

/** Perbandingan waktu-konstan supaya lama proses tidak membocorkan berapa byte yang cocok. */
function equalBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a[index] ^ b[index];
  return diff === 0;
}

/** @returns {Promise<{algo: string, iterations: number, salt: string, hash: string}>} */
export async function hashPassword(password, { iterations = LOCK_POLICY.iterations } = {}) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const hash = await deriveHash(password, salt, iterations);
  return { algo: 'PBKDF2-SHA256', iterations, salt: toBase64(salt), hash: toBase64(hash) };
}

export async function verifyPassword(password, record) {
  if (!record?.salt || !record?.hash) return false;
  const actual = await deriveHash(String(password ?? ''), fromBase64(record.salt), record.iterations);
  return equalBytes(actual, fromBase64(record.hash));
}

function validatePassword(password, confirm, errors) {
  if (String(password ?? '').length < LOCK_POLICY.minPasswordLength) errors.password = `Password minimal ${LOCK_POLICY.minPasswordLength} karakter.`;
  if (password !== confirm) errors.confirm = 'Konfirmasi password tidak sama.';
}

export function validateSetup({ username, password, confirm }) {
  const errors = {};
  if (!USERNAME_PATTERN.test(String(username ?? '').trim())) errors.username = 'ID 3–32 karakter: huruf, angka, titik, minus, atau garis bawah (tanpa spasi).';
  validatePassword(password, confirm, errors);
  return { isValid: Object.keys(errors).length === 0, errors };
}

/**
 * Lupa password: satu-satunya jalan adalah menghapus SEMUA data aplikasi di perangkat ini
 * (data + kunci + draf). Kalau kunci bisa dibuka tanpa menghapus data, kunci tidak ada gunanya.
 * @returns {number} jumlah kunci storage yang dihapus
 */
export function resetDevice(local = globalThis.localStorage, session = globalThis.sessionStorage) {
  const keys = [];
  for (let index = 0; index < local.length; index += 1) {
    const key = local.key(index);
    if (key?.startsWith('hpp')) keys.push(key);
  }
  keys.forEach((key) => local.removeItem(key));
  session.removeItem(LOCK_POLICY.sessionKey);
  return keys.length;
}

/**
 * @param {{local?: Storage, session?: Storage, now?: () => number, iterations?: number}} options
 */
export function createLockStore({ local = globalThis.localStorage, session = globalThis.sessionStorage, now = () => Date.now(), iterations = LOCK_POLICY.iterations } = {}) {
  const read = () => {
    try {
      const record = JSON.parse(local.getItem(LOCK_POLICY.storageKey) || 'null');
      return record && typeof record === 'object' && record.username && record.hash ? record : null;
    } catch {
      return null;
    }
  };
  const write = (record) => local.setItem(LOCK_POLICY.storageKey, JSON.stringify(record));
  const unlock = (record) => session.setItem(LOCK_POLICY.sessionKey, record.username);

  return {
    read,

    /** Sesi berlaku sampai tab/browser ditutup atau tombol "Kunci" ditekan. */
    isUnlocked() {
      const record = read();
      return Boolean(record) && session.getItem(LOCK_POLICY.sessionKey) === record.username;
    },

    async setup({ username, password, confirm, logo = null }) {
      if (read()) return { ok: false, errors: { username: 'Akun admin sudah ada di perangkat ini.' } };
      const validation = validateSetup({ username, password, confirm });
      if (!validation.isValid) return { ok: false, errors: validation.errors };
      const record = {
        username: String(username).trim(),
        ...(await hashPassword(password, { iterations })),
        logo,
        failedAttempts: 0,
        lockedUntil: 0,
        createdAt: new Date(now()).toISOString(),
      };
      write(record);
      unlock(record);
      return { ok: true };
    },

    async login(username, password) {
      const record = read();
      if (!record) return { ok: false, error: 'Belum ada akun admin di perangkat ini.' };
      const waitMs = (record.lockedUntil || 0) - now();
      if (waitMs > 0) return { ok: false, error: 'Terlalu banyak percobaan. Tunggu sebentar.', retryAfterMs: waitMs };

      const sameUser = String(username ?? '').trim().toLowerCase() === record.username.toLowerCase();
      // Hash tetap dihitung walau ID salah, supaya waktu respons tidak membedakan keduanya.
      const passwordOk = await verifyPassword(password, record);
      if (sameUser && passwordOk) {
        write({ ...record, failedAttempts: 0, lockedUntil: 0 });
        unlock(record);
        return { ok: true };
      }

      const failedAttempts = (record.failedAttempts || 0) + 1;
      let lockedUntil = 0;
      if (failedAttempts >= LOCK_POLICY.maxAttempts) {
        // 30 dtk, 60 dtk, 2 mnt, … maks 15 mnt untuk tiap 5 kegagalan berikutnya.
        const round = Math.floor(failedAttempts / LOCK_POLICY.maxAttempts) - 1;
        lockedUntil = now() + Math.min(LOCK_POLICY.baseLockMs * 2 ** round, LOCK_POLICY.maxLockMs);
      }
      write({ ...record, failedAttempts, lockedUntil });
      return lockedUntil
        ? { ok: false, error: 'Terlalu banyak percobaan. Tunggu sebentar.', retryAfterMs: lockedUntil - now() }
        : { ok: false, error: GENERIC_LOGIN_ERROR, attemptsLeft: LOCK_POLICY.maxAttempts - (failedAttempts % LOCK_POLICY.maxAttempts) };
    },

    logout() {
      session.removeItem(LOCK_POLICY.sessionKey);
    },

    async changePassword({ current, password, confirm }) {
      const record = read();
      if (!record) return { ok: false, errors: { current: 'Belum ada akun admin.' } };
      if (!(await verifyPassword(current, record))) return { ok: false, errors: { current: 'Password lama salah.' } };
      const errors = {};
      validatePassword(password, confirm, errors);
      if (Object.keys(errors).length) return { ok: false, errors };
      write({ ...record, ...(await hashPassword(password, { iterations })), failedAttempts: 0, lockedUntil: 0 });
      return { ok: true };
    },

    setLogo(logo) {
      const record = read();
      if (record) write({ ...record, logo: logo || null });
    },

    /** Lupa password: kunci dihapus. Pemanggil wajib menghapus data juga (lihat resetDevice). */
    removeLock() {
      local.removeItem(LOCK_POLICY.storageKey);
      session.removeItem(LOCK_POLICY.sessionKey);
    },
  };
}
