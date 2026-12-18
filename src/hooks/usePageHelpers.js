import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
import { useAppData } from '../context/AppDataContext.jsx';
import { useConfirm } from '../context/ConfirmContext.jsx';

/** Set judul tab browser: "Judul · Nama Aplikasi". */
export function useDocumentTitle(title) {
  const { settings } = useAppData();
  useEffect(() => {
    document.title = title ? `${title} · ${settings.appName}` : settings.appName;
  }, [title, settings.appName]);
}

/**
 * Cegah perpindahan halaman saat ada perubahan yang belum disimpan.
 * @returns {{ allowNavigation: () => void }} panggil sebelum navigate() setelah simpan.
 */
export function useUnsavedChangesGuard(isDirty, message = 'Perubahan yang belum disimpan akan hilang. Tetap tinggalkan halaman ini?') {
  const dirtyRef = useRef(isDirty);
  const bypassRef = useRef(false);
  const confirm = useConfirm();

  useEffect(() => {
    dirtyRef.current = isDirty;
    if (isDirty) bypassRef.current = false;
  }, [isDirty]);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !bypassRef.current && dirtyRef.current && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (blocker.state !== 'blocked') return undefined;
    let active = true;
    confirm({ title: 'Perubahan belum disimpan', message, confirmText: 'Tinggalkan halaman', cancelText: 'Tetap di sini' }).then((ok) => {
      if (!active) return;
      if (ok) blocker.proceed();
      else blocker.reset();
    });
    return () => {
      active = false;
    };
  }, [blocker, confirm, message]);

  useEffect(() => {
    if (!isDirty) return undefined;
    const handler = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  return {
    allowNavigation: () => {
      bypassRef.current = true;
    },
  };
}
