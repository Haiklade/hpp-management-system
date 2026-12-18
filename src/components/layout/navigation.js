import {
  Calculator,
  ChartLine,
  DatabaseBackup,
  FileText,
  LayoutDashboard,
  Package,
  Receipt,
  Scale,
  Settings,
  Wallet,
  Wheat,
} from 'lucide-react';

/** Menu navigasi utama (urutan sesuai spesifikasi). */
export const NAV_GROUPS = [
  {
    label: 'Utama',
    items: [
      { path: '/', label: 'Dashboard', short: 'Beranda', icon: LayoutDashboard, end: true },
      { path: '/kalkulator', label: 'Kalkulator HPP', short: 'Kalkulator', icon: Calculator },
      { path: '/simulasi', label: 'Simulasi Harga Jual', short: 'Simulasi', icon: Scale },
    ],
  },
  {
    label: 'Data',
    items: [
      { path: '/produk', label: 'Data Produk', short: 'Produk', icon: Package },
      { path: '/bahan-baku', label: 'Master Bahan Baku', short: 'Bahan', icon: Wheat },
      { path: '/biaya-operasional', label: 'Biaya Operasional', short: 'Biaya', icon: Receipt },
      { path: '/kas', label: 'Pemasukan & Pengeluaran', short: 'Kas', icon: Wallet },
    ],
  },
  {
    label: 'Analitik',
    items: [
      { path: '/analisis', label: 'Analisis Keuntungan', short: 'Analisis', icon: ChartLine },
      { path: '/laporan', label: 'Laporan', short: 'Laporan', icon: FileText },
    ],
  },
  {
    label: 'Sistem',
    items: [
      { path: '/backup', label: 'Backup & Restore', short: 'Backup', icon: DatabaseBackup },
      { path: '/pengaturan', label: 'Pengaturan', short: 'Pengaturan', icon: Settings },
    ],
  },
];

export const NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

/** Item yang tampil di bottom navigation mobile (sisanya di menu "Lainnya"). */
export const MOBILE_PRIMARY_PATHS = ['/', '/kalkulator', '/kas', '/produk'];
