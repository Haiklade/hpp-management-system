/**
 * Konstanta global aplikasi.
 * Semua nilai persentase di aplikasi ini disimpan dalam satuan PERSEN (0–100),
 * bukan pecahan (0–1). Contoh: margin 40% disimpan sebagai 40.
 */

export const APP_ID = 'hpp-management-system';
export const APP_VERSION = '1.0.0';

/** Versi skema data. Naikkan angka ini dan tambahkan migrasi saat struktur data berubah. */
export const SCHEMA_VERSION = 1;

export const STORAGE_PREFIX = 'hpp:';
export const DRAFT_STORAGE_KEY = 'hpp:calculatorDraft';

/** Koleksi yang disimpan terpisah di localStorage. */
export const COLLECTIONS = [
  'products',
  'ingredients',
  'fixedCosts',
  'categories',
  'transactions',
  'cashEntries',
  'settings',
  'activityLogs',
  'appMetadata',
];

/** Koleksi berbentuk array (sisanya berbentuk objek). */
export const ARRAY_COLLECTIONS = ['products', 'ingredients', 'fixedCosts', 'categories', 'transactions', 'cashEntries', 'activityLogs'];

export const COLLECTION_LABELS = {
  products: 'Produk',
  ingredients: 'Bahan baku',
  fixedCosts: 'Biaya operasional',
  categories: 'Kategori',
  transactions: 'Transaksi penjualan',
  cashEntries: 'Pemasukan & pengeluaran',
  activityLogs: 'Log aktivitas',
};

/** Perkiraan kapasitas localStorage per origin (umumnya 5 MB di browser modern). */
export const STORAGE_LIMIT_BYTES = 5 * 1024 * 1024;
export const STORAGE_WARNING_RATIO = 0.8;

export const MAX_ACTIVITY_LOGS = 300;
export const MAX_PRICE_HISTORY = 60;
export const MAX_BACKUP_FILE_BYTES = 25 * 1024 * 1024;

/** Jumlah hari per bulan yang dipakai untuk konversi estimasi periode. */
export const DAYS_PER_MONTH = 30;

export const CATEGORY_TYPES = {
  PRODUCT: 'product',
  INGREDIENT: 'ingredient',
  COST: 'cost',
  INCOME: 'income',
  EXPENSE: 'expense',
};

export const CATEGORY_TYPE_LABELS = {
  product: 'Kategori Produk',
  ingredient: 'Kategori Bahan',
  cost: 'Kategori Biaya Operasional',
  income: 'Kategori Pemasukan',
  expense: 'Kategori Pengeluaran',
};

export const CASH_TYPES = [
  { value: 'income', label: 'Pemasukan' },
  { value: 'expense', label: 'Pengeluaran' },
];

export const PAYMENT_METHODS = [
  { value: 'cash', label: 'Tunai' },
  { value: 'transfer', label: 'Transfer bank' },
  { value: 'qris', label: 'QRIS / e-wallet' },
  { value: 'other', label: 'Lainnya' },
];

export const LABOR_METHODS = [
  { value: 'batch', label: 'Per batch' },
  { value: 'unit', label: 'Per unit' },
  { value: 'hourly', label: 'Jam kerja' },
];

export const OVERHEAD_METHODS = [
  { value: 'batch', label: 'Per batch' },
  { value: 'unit', label: 'Per unit' },
  { value: 'percent', label: '% biaya produksi' },
];

export const LINE_BASIS_OPTIONS = [
  { value: 'unit', label: 'Per unit produk' },
  { value: 'batch', label: 'Per batch' },
];

export const PRICING_METHODS = [
  { value: 'margin', label: 'Target Margin' },
  { value: 'markup', label: 'Markup' },
];

export const PRICE_MODES = [
  { value: 'auto', label: 'Rekomendasi (dibulatkan)' },
  { value: 'manual', label: 'Harga manual' },
];

export const ROUNDING_STEPS = [
  { value: 0, label: 'Tanpa pembulatan' },
  { value: 100, label: 'Kelipatan Rp 100' },
  { value: 500, label: 'Kelipatan Rp 500' },
  { value: 1000, label: 'Kelipatan Rp 1.000' },
  { value: 5000, label: 'Kelipatan Rp 5.000' },
];

export const ROUNDING_MODES = [
  { value: 'up', label: 'Ke atas' },
  { value: 'nearest', label: 'Terdekat' },
  { value: 'down', label: 'Ke bawah' },
];

/** Faktor konversi periode biaya ke nilai bulanan. */
export const COST_PERIODS = [
  { value: 'daily', label: 'Harian', monthlyFactor: 365 / 12 },
  { value: 'weekly', label: 'Mingguan', monthlyFactor: 52 / 12 },
  { value: 'monthly', label: 'Bulanan', monthlyFactor: 1 },
  { value: 'yearly', label: 'Tahunan', monthlyFactor: 1 / 12 },
];

export const DATE_FORMATS = [
  { value: 'short', label: '19/12/2026' },
  { value: 'medium', label: '19 Des 2026' },
  { value: 'long', label: '19 Desember 2026' },
];

export const THEME_OPTIONS = [
  { value: 'light', label: 'Terang' },
  { value: 'dark', label: 'Gelap' },
  { value: 'system', label: 'Ikuti sistem' },
];

export const YIELD_UNITS = ['pcs', 'motor', 'mobil', 'unit', 'botol', 'jerigen', 'pouch', 'liter', 'kg', 'porsi', 'box', 'cup', 'pack', 'toples', 'loyang'];

export const PROFIT_STATUS = {
  LOSS: 'loss',
  THIN: 'thin',
  HEALTHY: 'healthy',
  UNKNOWN: 'unknown',
};

export const PROFIT_STATUS_LABELS = {
  loss: 'Rugi',
  thin: 'Margin tipis',
  healthy: 'Sehat',
  unknown: 'Belum dihitung',
};

export const MARGIN_FILTERS = [
  { value: 'all', label: 'Semua margin' },
  { value: 'loss', label: 'Rugi (< 0%)' },
  { value: 'thin', label: 'Tipis (di bawah ambang)' },
  { value: 'healthy', label: 'Sehat (≥ ambang)' },
];

export const PERIOD_PRESETS = [
  { value: 'today', label: 'Hari ini' },
  { value: 'week', label: 'Minggu ini' },
  { value: 'month', label: 'Bulan ini' },
  { value: 'lastMonth', label: 'Bulan lalu' },
  { value: 'year', label: 'Tahun ini' },
  { value: 'custom', label: 'Rentang khusus' },
];

export const SCENARIO_PRESETS = [
  { key: 'economy', name: 'Harga Ekonomis', marginPct: 20, discountPct: 0, volumeFactor: 1.3 },
  { key: 'normal', name: 'Harga Normal', marginPct: null, discountPct: 0, volumeFactor: 1 },
  { key: 'premium', name: 'Harga Premium', marginPct: 55, discountPct: 0, volumeFactor: 0.7 },
  { key: 'competitive', name: 'Harga Kompetitif', marginPct: null, discountPct: 0, volumeFactor: 1.15 },
  { key: 'promo', name: 'Harga Khusus Promo', marginPct: null, discountPct: 15, volumeFactor: 1.5 },
];

export const DEFAULT_MARKETPLACE = {
  enabled: false,
  adminFeePct: 6.5,
  paymentFeePct: 1.5,
  otherFeePct: 0,
  fixedFeePerTransaction: 1250,
  unitsPerTransaction: 1,
  discountPct: 0,
};

export const DEFAULT_SETTINGS = {
  appName: 'HPP Management System',
  businessName: 'Usaha Saya',
  currency: 'IDR',
  dateFormat: 'medium',
  theme: 'system',
  defaultPricingMethod: 'margin',
  defaultTargetMarginPct: 40,
  defaultMarkupPct: 60,
  roundingStep: 500,
  roundingMode: 'up',
  defaultMarketplace: DEFAULT_MARKETPLACE,
  defaultYieldUnit: 'pcs',
  defaultPurchaseUnit: 'kg',
  defaultUsageUnit: 'g',
  lowMarginThreshold: 15,
  /** Overhead (listrik, gas, penyusutan… per batch) ikut dihitung ke HPP. Nonaktif: biaya tetap dicatat di Biaya Operasional saja. */
  includeOverhead: false,
};

export const DEFAULT_OVERHEAD_NAMES = [
  'Listrik',
  'Gas',
  'Air',
  'Penyusutan peralatan',
  'Transportasi produksi',
  'Operasional lainnya',
];

export const ACTIVITY_CATEGORIES = {
  PRODUCT: 'PRODUK',
  INGREDIENT: 'BAHAN',
  COST: 'BIAYA',
  TRANSACTION: 'TRANSAKSI',
  CASH: 'KAS',
  CATEGORY: 'KATEGORI',
  SETTINGS: 'PENGATURAN',
  DATA: 'DATA',
};
