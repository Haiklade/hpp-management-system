import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { generateId } from '../utils/id.js';

const ToastContext = createContext(null);

const TONES = {
  success: {
    icon: CircleCheck,
    className: 'border-emerald-200 dark:border-emerald-900',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    title: 'Berhasil',
  },
  error: {
    icon: CircleAlert,
    className: 'border-red-200 dark:border-red-900',
    iconClass: 'text-red-600 dark:text-red-400',
    title: 'Terjadi kesalahan',
  },
  warning: {
    icon: TriangleAlert,
    className: 'border-amber-200 dark:border-amber-900',
    iconClass: 'text-amber-600 dark:text-amber-400',
    title: 'Perhatian',
  },
  info: {
    icon: Info,
    className: 'border-blue-200 dark:border-blue-900',
    iconClass: 'text-blue-600 dark:text-blue-400',
    title: 'Info',
  },
};

/** Penyedia notifikasi toast. Maksimal 5 toast tampil bersamaan. */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  }, []);

  const show = useCallback(
    (type, message, { title, duration = 4000 } = {}) => {
      const id = generateId('toast');
      setToasts((current) => [...current.slice(-4), { id, type, message, title }]);
      if (duration > 0) timers.current.set(id, setTimeout(() => dismiss(id), duration));
      return id;
    },
    [dismiss],
  );

  const api = useMemo(
    () => ({
      success: (message, options) => show('success', message, options),
      error: (message, options) => show('error', message, { duration: 7000, ...options }),
      warning: (message, options) => show('warning', message, { duration: 6000, ...options }),
      info: (message, options) => show('info', message, options),
      dismiss,
    }),
    [show, dismiss],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="no-print pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 sm:items-end lg:bottom-6 lg:right-6 lg:left-auto"
        aria-live="polite"
        aria-relevant="additions"
      >
        {toasts.map((toast) => {
          const tone = TONES[toast.type] || TONES.info;
          const Icon = tone.icon;
          return (
            <div
              key={toast.id}
              role={toast.type === 'error' ? 'alert' : 'status'}
              className={`animate-toast pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border bg-white p-3.5 shadow-lg shadow-slate-900/10 dark:bg-slate-900 ${tone.className}`}
            >
              <Icon className={`mt-0.5 size-5 shrink-0 ${tone.iconClass}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{toast.title || tone.title}</p>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{toast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="-m-1 rounded-md p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Tutup notifikasi"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast harus dipakai di dalam ToastProvider.');
  return context;
}
