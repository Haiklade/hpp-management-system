import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { createLockStore, ROLES } from '../services/authService.js';

const LockContext = createContext(null);

/**
 * Status kunci aplikasi: "setup" (belum ada admin), "locked", atau "unlocked".
 * Store dibuat sekali; setiap aksi memanggil refresh() agar UI membaca ulang localStorage.
 */
export function LockProvider({ children }) {
  const store = useMemo(() => createLockStore(), []);
  const snapshot = useCallback(() => ({ record: store.read(), account: store.current(), accounts: store.listAccounts() }), [store]);
  const [state, setState] = useState(snapshot);
  const refresh = useCallback(() => setState(snapshot()), [snapshot]);

  const value = useMemo(() => {
    const withRefresh =
      (action) =>
      async (...args) => {
        const result = await action(...args);
        refresh();
        return result;
      };
    return {
      status: !state.record ? 'setup' : state.account ? 'unlocked' : 'locked',
      account: state.account,
      isAdmin: state.account?.role === ROLES.ADMIN,
      accounts: state.accounts,
      logo: state.record?.logo ?? null,
      setup: withRefresh(store.setup),
      login: withRefresh(store.login),
      changePassword: withRefresh(store.changePassword),
      addUser: withRefresh(store.addUser),
      resetUserPassword: withRefresh(store.resetUserPassword),
      removeUser: withRefresh(store.removeUser),
      setLogo: withRefresh(store.setLogo),
      lock: () => {
        store.logout();
        // Setelah dikunci perangkat kembali ke login pengguna, supaya HP yang
        // disiapkan admin lalu diserahkan ke pengguna tidak menampilkan form admin.
        if (window.location.search) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.hash);
        refresh();
      },
    };
  }, [state, store, refresh]);

  return <LockContext.Provider value={value}>{children}</LockContext.Provider>;
}

export function useLock() {
  const context = useContext(LockContext);
  if (!context) throw new Error('useLock harus dipakai di dalam LockProvider.');
  return context;
}

/** Bungkus bagian yang hanya boleh dilihat admin. Pengguna biasa tidak melihat apa pun. */
export function AdminOnly({ children }) {
  return useLock().isAdmin ? children : null;
}
