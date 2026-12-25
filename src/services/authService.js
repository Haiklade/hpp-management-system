/**
 * Kunci aplikasi di perangkat: 1 admin + beberapa pengguna, tanpa server.
 *
 * Batasan yang disengaja: aplikasi ini statis (GitHub Pages) dan datanya ada di localStorage,
 * jadi kunci ini menghalangi orang yang memakai HP/laptop yang sama, BUKAN keamanan tingkat
 * server. Karena itu tidak ada password di kode (repo publik): admin membuat akunnya sendiri
 * saat pertama membuka aplikasi, lalu membuat akun pengguna dari menu. Yang disimpan hanya
 * hash PBKDF2-SHA256 + salt acak.
 *
 * Disimpan di luar prefix "hpp:" agar tidak ikut backup JSON dan tidak terhapus oleh
 * "Reset semua data" (reset data ≠ membuka kunci).
 */

export const LOCK_POLICY = {
  storageKey: 'hpp-lock:v1',
  sessionKey: 'hpp-lock:session',
  /** OWASP Password Storage Cheat Sheet: PBKDF2-HMAC-SHA256 ≥ 600.000 iterasi. */
  iterations: 600000,
  /** Admin memegang semua data → wajib lebih panjang. Pengguna: minimum lebih longgar (5) atas keputusan pemilik. */
  minPasswordLength: { admin: 8, user: 5 },
  maxAttempts: 5,
  baseLockMs: 30 * 1000,
  maxLockMs: 15 * 60 * 1000,
};

export const ROLES = { ADMIN: 'admin', USER: 'user' };

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,32}$/;
const GENERIC_LOGIN_ERROR = 'ID atau password salah.';
const ADMIN_ONLY = { ok: false, error: 'Hanya admin yang bisa melakukan ini.' };

const encoder = new TextEncoder();
const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
const normalizeId = (username) => String(username ?? '').trim().toLowerCase();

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

export async function verifyPassword(password, credential) {
  if (!credential?.salt || !credential?.hash) return false;
  const actual = await deriveHash(String(password ?? ''), fromBase64(credential.salt), credential.iterations);
  return equalBytes(actual, fromBase64(credential.hash));
}

function validatePassword({ password, confirm }, role, errors) {
  const min = LOCK_POLICY.minPasswordLength[role] ?? LOCK_POLICY.minPasswordLength.admin;
  if (String(password ?? '').length < min) errors.password = `Password minimal ${min} karakter.`;
  if (password !== confirm) errors.confirm = 'Konfirmasi password tidak sama.';
}

export function validateAccount({ username, password, confirm }, role = ROLES.ADMIN) {
  const errors = {};
  if (!USERNAME_PATTERN.test(String(username ?? '').trim())) errors.username = 'ID 3–32 karakter: huruf, angka, titik, minus, atau garis bawah (tanpa spasi).';
  validatePassword({ password, confirm }, role, errors);
  return { isValid: Object.keys(errors).length === 0, errors };
}

/** Data akun tanpa hash/salt — yang boleh sampai ke UI. */
const publicAccount = ({ id, username, role, createdAt }) => ({ id, username, role, createdAt });

/**
 * Lupa password: jalur resmi di aplikasi adalah menghapus SEMUA data di perangkat ini
 * (data + kunci + draf), supaya "lupa password" tidak bisa dipakai untuk membuka data orang lain.
 * (Lewat DevTools kunci tetap bisa dihapus — batasan kunci tingkat perangkat, lihat README.)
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
      return record && Array.isArray(record.accounts) && record.accounts.some((account) => account.role === ROLES.ADMIN) ? record : null;
    } catch {
      return null;
    }
  };
  const write = (record) => local.setItem(LOCK_POLICY.storageKey, JSON.stringify(record));
  const findAccount = (record, id) => record?.accounts.find((account) => account.id === id) ?? null;
  const currentFull = () => findAccount(read(), session.getItem(LOCK_POLICY.sessionKey));
  const isAdmin = () => currentFull()?.role === ROLES.ADMIN;
  const newId = () => `acc_${globalThis.crypto.randomUUID()}`;

  async function createAccount({ username, password }, role) {
    return { id: newId(), username: String(username).trim(), role, ...(await hashPassword(password, { iterations })), createdAt: new Date(now()).toISOString() };
  }

  return {
    read,

    /** Akun yang sedang masuk (tanpa hash), atau null. Sesi berakhir saat tab ditutup / dikunci. */
    current() {
      const account = currentFull();
      return account ? publicAccount(account) : null;
    },

    isUnlocked() {
      return Boolean(currentFull());
    },

    listAccounts() {
      return (read()?.accounts ?? []).map(publicAccount);
    },

    async setup({ username, password, confirm, logo = null }) {
      if (read()) return { ok: false, errors: { username: 'Akun admin sudah ada di perangkat ini.' } };
      const validation = validateAccount({ username, password, confirm }, ROLES.ADMIN);
      if (!validation.isValid) return { ok: false, errors: validation.errors };
      const admin = await createAccount({ username, password }, ROLES.ADMIN);
      write({ accounts: [admin], logo, failedAttempts: 0, lockedUntil: 0 });
      session.setItem(LOCK_POLICY.sessionKey, admin.id);
      return { ok: true };
    },

    /** role (opsional): tab yang dipilih di layar login; akun dengan peran lain ditolak. */
    async login(username, password, role) {
      const record = read();
      if (!record) return { ok: false, error: 'Belum ada akun di perangkat ini.' };
      const waitMs = (record.lockedUntil || 0) - now();
      if (waitMs > 0) return { ok: false, error: 'Terlalu banyak percobaan. Tunggu sebentar.', retryAfterMs: waitMs };

      const account = record.accounts.find((item) => normalizeId(item.username) === normalizeId(username));
      // Hash tetap dihitung walau ID tidak ada, supaya waktu respons tidak membedakan keduanya.
      const passwordOk = await verifyPassword(password, account ?? record.accounts[0]);
      // Peran salah dibalas pesan umum yang sama, supaya tab tidak membocorkan ID mana yang admin.
      if (account && passwordOk && (!role || account.role === role)) {
        write({ ...record, failedAttempts: 0, lockedUntil: 0 });
        session.setItem(LOCK_POLICY.sessionKey, account.id);
        return { ok: true };
      }

      // Hitungan gagal berlaku untuk seluruh perangkat, bukan per akun, agar tebakan tidak bisa digilir antar-ID.
      const failedAttempts = (record.failedAttempts || 0) + 1;
      let lockedUntil = 0;
      if (failedAttempts % LOCK_POLICY.maxAttempts === 0) {
        // 30 dtk, 60 dtk, 2 mnt, … maks 15 mnt untuk tiap 5 kegagalan berikutnya.
        const round = failedAttempts / LOCK_POLICY.maxAttempts - 1;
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
      const account = currentFull();
      if (!account) return { ok: false, errors: { current: 'Sesi berakhir. Silakan masuk lagi.' } };
      if (!(await verifyPassword(current, account))) return { ok: false, errors: { current: 'Password lama salah.' } };
      const errors = {};
      validatePassword({ password, confirm }, account.role, errors);
      if (Object.keys(errors).length) return { ok: false, errors };
      const updated = { ...account, ...(await hashPassword(password, { iterations })) };
      write({ ...record, accounts: record.accounts.map((item) => (item.id === account.id ? updated : item)) });
      return { ok: true };
    },

    async addUser({ username, password, confirm }) {
      if (!isAdmin()) return { ...ADMIN_ONLY, errors: { username: ADMIN_ONLY.error } };
      const record = read();
      const validation = validateAccount({ username, password, confirm }, ROLES.USER);
      if (record.accounts.some((item) => normalizeId(item.username) === normalizeId(username))) validation.errors.username = 'ID ini sudah dipakai.';
      if (Object.keys(validation.errors).length) return { ok: false, errors: validation.errors };
      const user = await createAccount({ username, password }, ROLES.USER);
      write({ ...record, accounts: [...record.accounts, user] });
      return { ok: true, account: publicAccount(user) };
    },

    async resetUserPassword(id, { password, confirm }) {
      if (!isAdmin()) return { ...ADMIN_ONLY, errors: { password: ADMIN_ONLY.error } };
      const record = read();
      const target = findAccount(record, id);
      if (!target || target.role !== ROLES.USER) return { ok: false, errors: { password: 'Akun pengguna tidak ditemukan.' } };
      const errors = {};
      validatePassword({ password, confirm }, ROLES.USER, errors);
      if (Object.keys(errors).length) return { ok: false, errors };
      const updated = { ...target, ...(await hashPassword(password, { iterations })) };
      write({ ...record, accounts: record.accounts.map((item) => (item.id === id ? updated : item)) });
      return { ok: true };
    },

    removeUser(id) {
      if (!isAdmin()) return ADMIN_ONLY;
      const record = read();
      const target = findAccount(record, id);
      if (!target || target.role !== ROLES.USER) return { ok: false, error: 'Akun admin tidak bisa dihapus.' };
      write({ ...record, accounts: record.accounts.filter((item) => item.id !== id) });
      return { ok: true };
    },

    setLogo(logo) {
      if (!isAdmin()) return ADMIN_ONLY;
      write({ ...read(), logo: logo || null });
      return { ok: true };
    },
  };
}
