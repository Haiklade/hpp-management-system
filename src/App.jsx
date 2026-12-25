import { lazy } from 'react';
import { createHashRouter, RouterProvider } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext.jsx';
import { ConfirmProvider } from './context/ConfirmContext.jsx';
import { AppDataProvider } from './context/AppDataContext.jsx';
import { AppLayout } from './components/layout/AppLayout.jsx';
import { LockProvider } from './context/LockContext.jsx';
import { AppLockGate } from './components/auth/AppLock.jsx';

// Halaman dimuat secara lazy (code splitting) agar pemuatan awal tetap ringan.
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Calculator = lazy(() => import('./pages/Calculator.jsx'));
const PriceSimulator = lazy(() => import('./pages/PriceSimulator.jsx'));
const Products = lazy(() => import('./pages/Products.jsx'));
const Ingredients = lazy(() => import('./pages/Ingredients.jsx'));
const OperationalCosts = lazy(() => import('./pages/OperationalCosts.jsx'));
const CashFlow = lazy(() => import('./pages/CashFlow.jsx'));
const Analytics = lazy(() => import('./pages/Analytics.jsx'));
const Reports = lazy(() => import('./pages/Reports.jsx'));
const BackupRestore = lazy(() => import('./pages/BackupRestore.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

/**
 * Hash router (#/produk) dipilih agar aplikasi bisa di-hosting di hosting statis
 * mana pun (GitHub Pages, Netlify, Vercel, Cloudflare Pages) tanpa konfigurasi rewrite server.
 */
const router = createHashRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'kalkulator', element: <Calculator /> },
      { path: 'kalkulator/:productId', element: <Calculator /> },
      { path: 'simulasi', element: <PriceSimulator /> },
      { path: 'produk', element: <Products /> },
      { path: 'bahan-baku', element: <Ingredients /> },
      { path: 'biaya-operasional', element: <OperationalCosts /> },
      { path: 'kas', element: <CashFlow /> },
      { path: 'analisis', element: <Analytics /> },
      { path: 'laporan', element: <Reports /> },
      { path: 'backup', element: <BackupRestore /> },
      { path: 'pengaturan', element: <Settings /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export default function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AppDataProvider>
          <LockProvider>
            <AppLockGate>
              <RouterProvider router={router} />
            </AppLockGate>
          </LockProvider>
        </AppDataProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}
