import { useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { Ellipsis, X } from 'lucide-react';
import { MOBILE_PRIMARY_PATHS, NAV_ITEMS } from './navigation.js';
import { SidebarContent } from './Sidebar.jsx';

/** Bottom navigation untuk layar kecil. */
export function MobileNav({ onOpenMenu }) {
  const items = NAV_ITEMS.filter((item) => MOBILE_PRIMARY_PATHS.includes(item.path));
  return (
    <nav
      aria-label="Navigasi bawah"
      className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-950/95"
    >
      <ul className="grid grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.path}>
              <NavLink
                to={item.path}
                end={item.end}
                className={({ isActive }) =>
                  `flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                    isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`
                }
              >
                <Icon className="size-5" aria-hidden="true" />
                {item.short}
              </NavLink>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={onOpenMenu}
            className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <Ellipsis className="size-5" aria-hidden="true" />
            Lainnya
          </button>
        </li>
      </ul>
    </nav>
  );
}

/** Drawer menu lengkap (mobile) berbasis <dialog> agar fokus terkunci & Esc menutup. */
export function MobileDrawer({ open, onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    return undefined;
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-label="Menu navigasi"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="m-0 h-dvh max-h-dvh w-72 max-w-[85vw] border-r border-slate-200 bg-white p-0 text-slate-900 backdrop:bg-slate-950/50 lg:hidden dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
    >
      <div className="relative h-full">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-3 z-10 rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Tutup menu"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
        {open && <SidebarContent onNavigate={onClose} />}
      </div>
    </dialog>
  );
}
