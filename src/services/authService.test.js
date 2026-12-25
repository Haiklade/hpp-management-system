import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from './storageService.js';
import { createLockStore, hashPassword, LOCK_POLICY, resetDevice, validateAccount, verifyPassword } from './authService.js';

/** Iterasi kecil agar test cepat; aplikasi memakai LOCK_POLICY.iterations. */
const FAST = { iterations: 1000 };
const ADMIN = { username: 'admin-uji', password: 'rahasia123', confirm: 'rahasia123' };

function makeStore(startMs = Date.UTC(2026, 11, 25, 10)) {
  let now = startMs;
  const local = createMemoryStorage();
  const session = createMemoryStorage();
  const store = createLockStore({ local, session, now: () => now, ...FAST });
  return { store, local, session, advance: (ms) => (now += ms) };
}

async function withUser() {
  const context = makeStore();
  await context.store.setup(ADMIN);
  await context.store.addUser({ username: 'kasir-uji', password: '24680', confirm: '24680' });
  return context;
}

describe('validateAccount', () => {
  it('admin: ID wajar + password ≥ 8; pengguna: password ≥ 5', () => {
    expect(validateAccount({ username: 'a b', password: '1234567', confirm: 'x' }, 'admin').errors).toMatchObject({
      username: expect.any(String),
      password: expect.any(String),
      confirm: expect.any(String),
    });
    expect(validateAccount({ username: 'kasir-uji', password: '24680', confirm: '24680' }, 'user').isValid).toBe(true);
    expect(validateAccount({ username: 'kasir-uji', password: '1234', confirm: '1234' }, 'user').errors.password).toBeTruthy();
    expect(validateAccount({ username: 'kasir-uji', password: '24680', confirm: '24680' }, 'admin').isValid).toBe(false);
  });
});

describe('hash password (PBKDF2)', () => {
  it('hash tidak memuat password asli, salt acak, dan bisa diverifikasi', async () => {
    const a = await hashPassword('rahasia123', FAST);
    const b = await hashPassword('rahasia123', FAST);
    expect(a.hash).not.toContain('rahasia123');
    expect(a.salt).not.toBe(b.salt);
    expect(await verifyPassword('rahasia123', a)).toBe(true);
    expect(await verifyPassword('rahasia124', a)).toBe(false);
  });

  it('iterasi bawaan sesuai rekomendasi OWASP untuk PBKDF2-SHA256', () => {
    expect(LOCK_POLICY.iterations).toBeGreaterThanOrEqual(600000);
  });
});

describe('akun admin & pengguna', () => {
  it('belum ada akun → perlu setup; setup membuat admin dan langsung masuk', async () => {
    const { store, local } = makeStore();
    expect(store.read()).toBeNull();
    expect((await store.setup(ADMIN)).ok).toBe(true);
    expect(store.current()).toMatchObject({ username: 'admin-uji', role: 'admin' });
    expect(local.getItem(LOCK_POLICY.storageKey)).not.toContain('rahasia123');
  });

  it('setup kedua ditolak (admin tidak bisa ditimpa)', async () => {
    const { store } = makeStore();
    await store.setup(ADMIN);
    expect((await store.setup({ ...ADMIN, username: 'penyusup' })).ok).toBe(false);
    expect(store.listAccounts()).toHaveLength(1);
  });

  it('admin menambah pengguna; pengguna login dengan ID tidak peka huruf besar', async () => {
    const { store } = await withUser();
    store.logout();
    expect(await store.login('kasir-uji', 'salah')).toMatchObject({ ok: false, error: 'ID atau password salah.' });
    expect((await store.login('KASIR-UJI', '24680')).ok).toBe(true);
    expect(store.current()).toMatchObject({ username: 'kasir-uji', role: 'user' });
    expect(store.current().hash).toBeUndefined();
  });

  it('tab peran: pengguna tidak bisa masuk lewat tab Admin, admin tidak lewat tab Pengguna', async () => {
    const { store } = await withUser();
    store.logout();
    expect(await store.login('kasir-uji', '24680', 'admin')).toMatchObject({ ok: false, error: 'ID atau password salah.' });
    expect((await store.login('admin-uji', 'rahasia123', 'user')).ok).toBe(false);
    expect(store.isUnlocked()).toBe(false);
    expect((await store.login('kasir-uji', '24680', 'user')).ok).toBe(true);
    store.logout();
    expect((await store.login('admin-uji', 'rahasia123', 'admin')).ok).toBe(true);
  });

  it('ID pengguna harus unik', async () => {
    const { store } = await withUser();
    const duplicate = await store.addUser({ username: 'kasir-uji', password: '99999', confirm: '99999' });
    expect(duplicate.ok).toBe(false);
    expect(duplicate.errors.username).toBeTruthy();
  });

  it('pengguna tidak bisa memakai aksi admin', async () => {
    const { store } = await withUser();
    store.logout();
    await store.login('kasir-uji', '24680');
    const kasir = store.current();
    expect((await store.addUser({ username: 'lain', password: '24680', confirm: '24680' })).ok).toBe(false);
    expect((await store.resetUserPassword(kasir.id, { password: '00000', confirm: '00000' })).ok).toBe(false);
    expect(store.removeUser(kasir.id).ok).toBe(false);
    expect(store.setLogo('data:image/webp;base64,AAA').ok).toBe(false);
  });

  it('admin reset password & hapus pengguna; akun admin tidak bisa dihapus', async () => {
    const { store } = await withUser();
    const kasir = store.listAccounts().find((account) => account.role === 'user');
    expect((await store.resetUserPassword(kasir.id, { password: '13579', confirm: '13579' })).ok).toBe(true);
    const admin = store.current();
    expect(store.removeUser(admin.id).ok).toBe(false);
    store.logout();
    expect((await store.login('kasir-uji', '13579')).ok).toBe(true);
    store.logout();
    await store.login('admin-uji', 'rahasia123');
    expect(store.removeUser(kasir.id).ok).toBe(true);
    expect(store.listAccounts()).toHaveLength(1);
  });

  it('sesi pengguna yang dihapus otomatis tidak berlaku', async () => {
    const { store, session } = await withUser();
    const kasir = store.listAccounts().find((account) => account.role === 'user');
    store.removeUser(kasir.id);
    session.setItem(LOCK_POLICY.sessionKey, kasir.id);
    expect(store.isUnlocked()).toBe(false);
  });

  it('ganti password sendiri butuh password lama; batas panjang mengikuti peran', async () => {
    const { store } = await withUser();
    store.logout();
    await store.login('kasir-uji', '24680');
    expect((await store.changePassword({ current: 'salah', password: '67890', confirm: '67890' })).ok).toBe(false);
    expect((await store.changePassword({ current: '24680', password: '67890', confirm: '67890' })).ok).toBe(true);
    store.logout();
    expect((await store.login('kasir-uji', '67890')).ok).toBe(true);
  });

  it('5× salah → dikunci sementara; setelah jeda bisa login lagi', async () => {
    const { store, advance } = await withUser();
    store.logout();
    for (let i = 0; i < LOCK_POLICY.maxAttempts; i += 1) await store.login('kasir-uji', 'salah');
    const blocked = await store.login('kasir-uji', '24680');
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
    advance(blocked.retryAfterMs + 1);
    expect((await store.login('kasir-uji', '24680')).ok).toBe(true);
    expect(store.read().failedAttempts).toBe(0);
  });

  it('logo hanya diatur admin; data rusak dianggap belum ada akun', async () => {
    const { store, local } = makeStore();
    await store.setup({ ...ADMIN, logo: 'data:image/webp;base64,AAA' });
    expect(store.read().logo).toBe('data:image/webp;base64,AAA');
    expect(store.setLogo(null).ok).toBe(true);
    expect(store.read().logo).toBeNull();
    local.setItem(LOCK_POLICY.storageKey, '{rusak');
    expect(store.read()).toBeNull();
  });

  it('reset perangkat menghapus data hpp + kunci, tidak menyentuh data situs lain', async () => {
    const { store, local, session } = await withUser();
    local.setItem('hpp:products', '[]');
    local.setItem('lain:pengaturan', 'x');
    expect(resetDevice(local, session)).toBe(2);
    expect(store.read()).toBeNull();
    expect(local.getItem('lain:pengaturan')).toBe('x');
  });
});
