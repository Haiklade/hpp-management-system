import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { createLockStore } from '../services/authService.js';

const LockContext = createContext(null);

/**
 * Status kunci aplikasi: "setup" (belum ada admin), "locked", atau "unlocked".
 * Store dibuat sekali; setiap aksi memanggil refresh() agar UI membaca ulang localStorage.
 */
export function LockProvider({ children }) {
  const store = useMemo(() => createLockStore(), []);
  const snapshot = useCallback(() => ({ record: store.read(), unlocked: store.isUnlocked() }), [store]);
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
      status: !state.record ? 'setup' : state.unlocked ? 'unlocked' : 'locked',
      username: state.record?.username ?? '',
      logo: state.record?.logo ?? null,
      setup: withRefresh(store.setup),
      login: withRefresh(store.login),
      changePassword: withRefresh(store.changePassword),
      setLogo: (logo) => {
        store.setLogo(logo);
        refresh();
      },
      lock: () => {
        store.logout();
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
