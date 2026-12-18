import { Suspense, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAppData } from '../../context/AppDataContext.jsx';
import { SidebarContent } from './Sidebar.jsx';
import { Header } from './Header.jsx';
import { MobileDrawer, MobileNav } from './MobileNav.jsx';
import { ErrorState, PageSkeleton } from '../common/Feedback.jsx';
import { ErrorBoundary } from '../common/ErrorBoundary.jsx';

/** Kerangka aplikasi: sidebar desktop, header, konten, dan navigasi bawah mobile. */
export function AppLayout() {
  const { status, error, reload } = useAppData();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const skipToContent = () => {
    const main = document.getElementById('main-content');
    main?.focus();
    main?.scrollIntoView({ block: 'start' });
  };

  return (
    <div className="min-h-dvh">
      <button
        type="button"
        onClick={skipToContent}
        className="sr-only z-50 rounded-lg bg-blue-600 px-3 py-2 text-sm text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Lewati ke konten utama
      </button>

      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
        <SidebarContent />
      </aside>
      <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />

      <div className="lg:pl-64">
        <Header onOpenMenu={() => setDrawerOpen(true)} />
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1440px] px-4 pt-6 pb-28 outline-none sm:px-6 lg:px-8 lg:pb-12">
          {status === 'loading' && <PageSkeleton />}
          {status === 'error' && (
            <ErrorState
              title="Data tidak dapat dimuat"
              description={`${error} Data di browser tidak diubah. Coba muat ulang, atau pulihkan dari file backup.`}
              onRetry={reload}
            />
          )}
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

      <MobileNav onOpenMenu={() => setDrawerOpen(true)} />
    </div>
  );
}
