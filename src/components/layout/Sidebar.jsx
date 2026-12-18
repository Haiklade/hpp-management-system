import { NavLink } from 'react-router-dom';
import { HardDrive } from 'lucide-react';
import { NAV_GROUPS } from './navigation.js';
import { useAppData } from '../../context/AppDataContext.jsx';
import { formatNumber } from '../../utils/currency.js';

export function BrandMark({ appName, businessName }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm dark:bg-blue-500">
        <svg viewBox="0 0 32 32" className="size-6" fill="none" aria-hidden="true">
          <path d="M9 22V10m0 6h7m0-6v12" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20.5 22v-5.5M24.5 22V12" stroke="#6ee7b7" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">{appName}</p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{businessName}</p>
      </div>
    </div>
  );
}

function StorageMeter() {
  const { storageUsage, isPersistent } = useAppData();
  const percent = Math.min(100, storageUsage.ratio * 100);
  const barTone = percent >= 80 ? 'bg-red-500' : percent >= 60 ? 'bg-amber-500' : 'bg-blue-600 dark:bg-blue-500';
  return (
    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
        <HardDrive className="size-3.5" aria-hidden="true" />
        Penyimpanan lokal
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        aria-label="Pemakaian penyimpanan browser"
      >
        <div className={`h-full rounded-full ${barTone}`} style={{ width: `${Math.max(2, percent)}%` }} />
      </div>
      <p className="num mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        {isPersistent
          ? `${formatNumber(storageUsage.bytes / 1024, { maximumFractionDigits: 0 })} KB dari ±5 MB (${formatNumber(percent, { maximumFractionDigits: 1 })}%)`
          : 'Tidak tersimpan permanen'}
      </p>
    </div>
  );
}

/** Isi sidebar (dipakai di desktop dan drawer mobile). */
export function SidebarContent({ onNavigate }) {
  const { settings } = useAppData();
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pt-5 pb-4">
        <BrandMark appName={settings.appName} businessName={settings.businessName} />
      </div>
      <nav aria-label="Navigasi utama" className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-2 pb-1.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-500">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      end={item.end}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        `group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-150 ${
                          isActive
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={`size-4 shrink-0 ${isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'}`}
                            aria-hidden="true"
                          />
                          {item.label}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        <StorageMeter />
      </div>
    </div>
  );
}
