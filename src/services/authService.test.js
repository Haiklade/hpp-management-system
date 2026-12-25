import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from './storageService.js';
import { createLockStore, hashPassword, LOCK_POLICY, resetDevice, validateSetup, verifyPassword } from './authService.js';

/** Iterasi kecil agar test cepat; aplikasi memakai LOCK_POLICY.iterations. */
const FAST = { iterations: 1000 };

function makeStore(startMs = Date.UTC(2026, 11, 25, 10)) {
  let now = startMs;
  const local = createMemoryStorage();
  const session = createMemoryStorage();
  const store = createLockStore({ local, session, now: () => now, ...FAST });
  return { store, local, session, advance: (ms) => (now += ms) };
}

describe('validateSetup', () => {
  it('menolak ID pendek/berkarakter aneh, password < 8, dan konfirmasi berbeda', () => {
    const { errors } = validateSetup({ username: 'a b', password: '1234', confirm: '12345' });
    expect(errors.username).toBeTruthy();
    expect(errors.password).toBeTruthy();
    expect(errors.confirm).toBeTruthy();
  });

  it('menerima ID & password yang wajar', () => {
    expect(validateSetup({ username: 'eda.admin', password: 'rahasia123', confirm: 'rahasia123' })).toEqual({ isValid: true, errors: {} });
  });
});

describe('hash password (PBKDF2)', () => {
  it('hash tidak memuat password asli, salt acak, dan bisa diverifikasi', async () => {
    const a = await hashPassword('rahasia123', FAST);
    const b = await hashPassword('rahasia123', FAST);
    expect(a.hash).not.toContain('rahasia123');
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
    expect(await verifyPassword('rahasia123', a)).toBe(true);
    expect(await verifyPassword('rahasia124', a)).toBe(false);
  });

  it('iterasi bawaan sesuai rekomendasi OWASP untuk PBKDF2-SHA256', () => {
    expect(LOCK_POLICY.iterations).toBeGreaterThanOrEqual(600000);
  });
});

describe('createLockStore', () => {
  it('belum ada akun → perlu setup; setelah setup langsung terbuka', async () => {
    const { store, local } = makeStore();
    expect(store.read()).toBeNull();
    const result = await store.setup({ username: 'Eda', password: 'rahasia123', confirm: 'rahasia123' });
    expect(result.ok).toBe(true);
    expect(store.isUnlocked()).toBe(true);
    expect(local.getItem(LOCK_POLICY.storageKey)).not.toContain('rahasia123');
  });

  it('login benar membuka kunci (ID tidak peka huruf besar), salah ditolak dengan pesan umum', async () => {
    const { store } = makeStore();
    await store.setup({ username: 'Eda', password: 'rahasia123', confirm: 'rahasia123' });
    store.logout();
    expect(store.isUnlocked()).toBe(false);
    const wrong = await store.login('eda', 'salah1234');
    expect(wrong).toMatchObject({ ok: false, error: 'ID atau password salah.' });
    expect((await store.login('EDA', 'rahasia123')).ok).toBe(true);
    expect(store.isUnlocked()).toBe(true);
  });

  it('5× salah → dikunci sementara, lalu bisa dicoba lagi; sukses mereset hitungan', async () => {
    const { store, advance } = makeStore();
    await store.setup({ username: 'eda', password: 'rahasia123', confirm: 'rahasia123' });
    store.logout();
    for (let i = 0; i < LOCK_POLICY.maxAttempts; i += 1) await store.login('eda', 'salah1234');
    const blocked = await store.login('eda', 'rahasia123');
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
    advance(blocked.retryAfterMs + 1);
    expect((await store.login('eda', 'rahasia123')).ok).toBe(true);
    expect(store.read().failedAttempts).toBe(0);
  });

  it('ganti password butuh password lama yang benar', async () => {
    const { store } = makeStore();
    await store.setup({ username: 'eda', password: 'rahasia123', confirm: 'rahasia123' });
    expect((await store.changePassword({ current: 'salah1234', password: 'baru12345', confirm: 'baru12345' })).ok).toBe(false);
    expect((await store.changePassword({ current: 'rahasia123', password: 'baru12345', confirm: 'baru12345' })).ok).toBe(true);
    store.logout();
    expect((await store.login('eda', 'baru12345')).ok).toBe(true);
  });

  it('logo bisa disimpan & dihapus; data rusak di storage dianggap belum ada akun', async () => {
    const { store, local } = makeStore();
    await store.setup({ username: 'eda', password: 'rahasia123', confirm: 'rahasia123', logo: 'data:image/webp;base64,AAA' });
    expect(store.read().logo).toBe('data:image/webp;base64,AAA');
    store.setLogo(null);
    expect(store.read().logo).toBeNull();
    local.setItem(LOCK_POLICY.storageKey, '{rusak');
    expect(store.read()).toBeNull();
  });

  it('reset perangkat menghapus data hpp + kunci, tapi tidak menyentuh data situs lain', async () => {
    const { store, local, session } = makeStore();
    await store.setup({ username: 'eda', password: 'rahasia123', confirm: 'rahasia123' });
    local.setItem('hpp:products', '[]');
    local.setItem('hpp:calculator-draft', '{}');
    local.setItem('lain:pengaturan', 'x');
    expect(resetDevice(local, session)).toBe(3);
    expect(store.read()).toBeNull();
    expect(store.isUnlocked()).toBe(false);
    expect(local.getItem('lain:pengaturan')).toBe('x');
  });

  it('setup kedua ditolak bila akun sudah ada (tidak bisa menimpa admin)', async () => {
    const { store } = makeStore();
    await store.setup({ username: 'eda', password: 'rahasia123', confirm: 'rahasia123' });
    const again = await store.setup({ username: 'penyusup', password: 'rahasia123', confirm: 'rahasia123' });
    expect(again.ok).toBe(false);
    expect(store.read().username).toBe('eda');
  });
});
