import { Suspense } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { DatabaseBackup, LockKeyhole, Moon, Monitor, ShieldCheck, Sun, Users } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext.jsx';
import { useLock } from '../../context/LockContext.jsx';
import { BrandMark } from './Sidebar.jsx';
import { Badge } from '../common/Badge.jsx';
import { ErrorState, PageSkeleton } from '../common/Feedback.jsx';
import { ErrorBoundary } from '../common/ErrorBoundary.jsx';

const ADMIN_NAV = [
  { path: '/', label: 'Akun & keamanan', icon: Users, end: true },
  { path: '/backup', label: 'Backup & data', icon: DatabaseBackup },
];
const THEME_CYCLE = { light: 'dark', dark: 'system', system: 'light' };
const THEME_ICON = { light: Sun, dark: Moon, system: Monitor };
const ICON_BUTTON =
  'inline-flex size-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50';

/**
 * Kerangka khusus admin. Admin sengaja tidak melihat halaman usaha (HPP, produk, kas):
 * admin hanya mengelola akun, logo, dan backup/pemulihan data.
 */
export function AdminLayout() {
  const { settings, actions, status, error, reload } = useAppData();
  const { lock } = useLock();
  const location = useLocation();
  const ThemeIcon = THEME_ICON[settings.theme] || Monitor;

  return (
    <div className="min-h-dvh">
      <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/80">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <BrandMark appName={settings.appName} businessName={settings.businessName} />
          </div>
          <Badge tone="blue" icon={ShieldCheck} className="max-sm:hidden">
            Panel Admin
          </Badge>
          <button type="button" onClick={() => actions.setTheme(THEME_CYCLE[settings.theme] || 'light')} className={ICON_BUTTON} aria-label="Ganti tema" title="Ganti tema">
            <ThemeIcon className="size-5" aria-hidden="true" />
          </button>
          <button type="button" onClick={lock} className={ICON_BUTTON} aria-label="Kunci aplikasi (keluar)" title="Kunci aplikasi">
            <LockKeyhole className="size-5" aria-hidden="true" />
          </button>
        </div>
        <nav aria-label="Menu admin" className="mx-auto flex max-w-5xl gap-1 px-4 pb-2 sm:px-6">
          {ADMIN_NAV.map(({ path, label, icon: Icon, end }) => (
            <NavLink
              key={path}
              to={path}
              end={end}
              className={({ isActive }) =>
                `inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors sm:flex-none ${
                  isActive
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50'
                }`
              }
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-5xl px-4 pt-6 pb-12 outline-none sm:px-6">
        {status === 'loading' && <PageSkeleton />}
        {status === 'error' && <ErrorState title="Data tidak dapat dimuat" description={`${error} Data di browser tidak diubah.`} onRetry={reload} />}
        {status === 'ready' && (
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<PageSkeleton />}>
              <div key={location.pathname} className="animate-enter">
                <Outlet />
              </div>
            </Suspense>
          </ErrorBoundary>
        )}
      </main>
    </div>
  );
}
