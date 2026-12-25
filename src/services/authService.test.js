import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from './storageService.js';
import { createLockStore, hashPassword, LOCK_POLICY, resetDevice, validateAccount, verifyPassword } from './authService.js';

/** Iterasi kecil agar test cepat; aplikasi memakai LOCK_POLICY.iterations. */
const FAST = { iterations: 1000 };
const ADMIN = { username: 'Eda', password: 'rahasia123', confirm: 'rahasia123' };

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
  await context.store.addUser({ username: 'Biyu', password: '12345', confirm: '12345' });
  return context;
}

describe('validateAccount', () => {
  it('admin: ID wajar + password ≥ 8; pengguna: password ≥ 5', () => {
    expect(validateAccount({ username: 'a b', password: '1234567', confirm: 'x' }, 'admin').errors).toMatchObject({
      username: expect.any(String),
      password: expect.any(String),
      confirm: expect.any(String),
    });
    expect(validateAccount({ username: 'Biyu', password: '12345', confirm: '12345' }, 'user').isValid).toBe(true);
    expect(validateAccount({ username: 'Biyu', password: '1234', confirm: '1234' }, 'user').errors.password).toBeTruthy();
    expect(validateAccount({ username: 'Biyu', password: '12345', confirm: '12345' }, 'admin').isValid).toBe(false);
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
    expect(store.current()).toMatchObject({ username: 'Eda', role: 'admin' });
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
    expect(await store.login('biyu', 'salah')).toMatchObject({ ok: false, error: 'ID atau password salah.' });
    expect((await store.login('BIYU', '12345')).ok).toBe(true);
    expect(store.current()).toMatchObject({ username: 'Biyu', role: 'user' });
    expect(store.current().hash).toBeUndefined();
  });

  it('ID pengguna harus unik', async () => {
    const { store } = await withUser();
    const duplicate = await store.addUser({ username: 'biyu', password: '99999', confirm: '99999' });
    expect(duplicate.ok).toBe(false);
    expect(duplicate.errors.username).toBeTruthy();
  });

  it('pengguna tidak bisa memakai aksi admin', async () => {
    const { store } = await withUser();
    store.logout();
    await store.login('Biyu', '12345');
    const biyu = store.current();
    expect((await store.addUser({ username: 'lain', password: '12345', confirm: '12345' })).ok).toBe(false);
    expect((await store.resetUserPassword(biyu.id, { password: '00000', confirm: '00000' })).ok).toBe(false);
    expect(store.removeUser(biyu.id).ok).toBe(false);
    expect(store.setLogo('data:image/webp;base64,AAA').ok).toBe(false);
  });

  it('admin reset password & hapus pengguna; akun admin tidak bisa dihapus', async () => {
    const { store } = await withUser();
    const biyu = store.listAccounts().find((account) => account.role === 'user');
    expect((await store.resetUserPassword(biyu.id, { password: '54321', confirm: '54321' })).ok).toBe(true);
    const admin = store.current();
    expect(store.removeUser(admin.id).ok).toBe(false);
    store.logout();
    expect((await store.login('Biyu', '54321')).ok).toBe(true);
    store.logout();
    await store.login('Eda', 'rahasia123');
    expect(store.removeUser(biyu.id).ok).toBe(true);
    expect(store.listAccounts()).toHaveLength(1);
  });

  it('sesi pengguna yang dihapus otomatis tidak berlaku', async () => {
    const { store, session } = await withUser();
    const biyu = store.listAccounts().find((account) => account.role === 'user');
    store.removeUser(biyu.id);
    session.setItem(LOCK_POLICY.sessionKey, biyu.id);
    expect(store.isUnlocked()).toBe(false);
  });

  it('ganti password sendiri butuh password lama; batas panjang mengikuti peran', async () => {
    const { store } = await withUser();
    store.logout();
    await store.login('Biyu', '12345');
    expect((await store.changePassword({ current: 'salah', password: '67890', confirm: '67890' })).ok).toBe(false);
    expect((await store.changePassword({ current: '12345', password: '67890', confirm: '67890' })).ok).toBe(true);
    store.logout();
    expect((await store.login('Biyu', '67890')).ok).toBe(true);
  });

  it('5× salah → dikunci sementara; setelah jeda bisa login lagi', async () => {
    const { store, advance } = await withUser();
    store.logout();
    for (let i = 0; i < LOCK_POLICY.maxAttempts; i += 1) await store.login('Biyu', 'salah');
    const blocked = await store.login('Biyu', '12345');
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
    advance(blocked.retryAfterMs + 1);
    expect((await store.login('Biyu', '12345')).ok).toBe(true);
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
