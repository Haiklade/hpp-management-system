/**
 * Data contoh (dummy) untuk pertama kali aplikasi dijalankan.
 * Semua data contoh ditandai `isSample: true` sehingga bisa dihapus lewat tombol
 * "Hapus Semua Data Contoh" tanpa menyentuh data milik pengguna.
 * Kategori default bukan data contoh (tetap dipertahankan).
 */
import { CATEGORY_TYPES, DEFAULT_SETTINGS, SCHEMA_VERSION } from '../config/constants.js';
import { addDays, addMonths, toDateInputValue } from '../utils/date.js';
import { calculateMarketplace, computeProductMetrics, roundPrice } from '../services/calculationService.js';
import { buildHistoryEntry, lineItemFromIngredient, normalizeProduct } from '../services/productService.js';
import {
  createActivityLog,
  normalizeCashEntry,
  normalizeFixedCost,
  normalizeIngredient,
  normalizeSettings,
  normalizeTransaction,
} from '../services/entityService.js';

export function createDefaultCategories(now = new Date()) {
  const createdAt = now.toISOString();
  const make = (id, name, type) => ({ id, name, type, createdAt });
  return [
    make('cat-prd-makanan', 'Makanan', CATEGORY_TYPES.PRODUCT),
    make('cat-prd-minuman', 'Minuman', CATEGORY_TYPES.PRODUCT),
    make('cat-prd-snack', 'Snack', CATEGORY_TYPES.PRODUCT),
    make('cat-prd-bakery', 'Bakery', CATEGORY_TYPES.PRODUCT),
    make('cat-prd-chemical', 'Chemical & Perawatan', CATEGORY_TYPES.PRODUCT),
    make('cat-prd-lainnya', 'Produk Lainnya', CATEGORY_TYPES.PRODUCT),
    make('cat-ing-bahan', 'Bahan Baku', CATEGORY_TYPES.INGREDIENT),
    make('cat-ing-kimia', 'Bahan Kimia', CATEGORY_TYPES.INGREDIENT),
    make('cat-ing-kemasan', 'Kemasan', CATEGORY_TYPES.INGREDIENT),
    make('cat-ing-pelengkap', 'Pelengkap', CATEGORY_TYPES.INGREDIENT),
    make('cat-ing-lainnya', 'Lainnya', CATEGORY_TYPES.INGREDIENT),
    make('cat-cost-sewa', 'Sewa', CATEGORY_TYPES.COST),
    make('cat-cost-utilitas', 'Utilitas', CATEGORY_TYPES.COST),
    make('cat-cost-gaji', 'Gaji', CATEGORY_TYPES.COST),
    make('cat-cost-penyusutan', 'Penyusutan', CATEGORY_TYPES.COST),
    make('cat-cost-admin', 'Administrasi', CATEGORY_TYPES.COST),
    make('cat-cost-lainnya', 'Lainnya', CATEGORY_TYPES.COST),
    make('cat-in-penjualan', 'Penjualan langsung', CATEGORY_TYPES.INCOME),
    make('cat-in-grosir', 'Penjualan grosir / reseller', CATEGORY_TYPES.INCOME),
    make('cat-in-jasa', 'Jasa / servis', CATEGORY_TYPES.INCOME),
    make('cat-in-lainnya', 'Pemasukan lain', CATEGORY_TYPES.INCOME),
    make('cat-out-bahan', 'Pembelian bahan baku', CATEGORY_TYPES.EXPENSE),
    make('cat-out-kemasan', 'Pembelian kemasan', CATEGORY_TYPES.EXPENSE),
    make('cat-out-gaji', 'Gaji karyawan', CATEGORY_TYPES.EXPENSE),
    make('cat-out-listrik', 'Listrik', CATEGORY_TYPES.EXPENSE),
    make('cat-out-wifi', 'Wifi / internet', CATEGORY_TYPES.EXPENSE),
    make('cat-out-sewa', 'Sewa tempat', CATEGORY_TYPES.EXPENSE),
    make('cat-out-transport', 'Transportasi & ongkir', CATEGORY_TYPES.EXPENSE),
    make('cat-out-alat', 'Peralatan & perawatan', CATEGORY_TYPES.EXPENSE),
    make('cat-out-lainnya', 'Pengeluaran lain', CATEGORY_TYPES.EXPENSE),
  ];
}

/** [id, nama, kategori, supplier, harga, isi, satuan] */
const INGREDIENT_ROWS = [
  ['tepung', 'Tepung Terigu Protein Sedang', 'cat-ing-bahan', 'Toko Sumber Rezeki', 13500, 1, 'kg'],
  ['gula', 'Gula Pasir', 'cat-ing-bahan', 'Toko Sumber Rezeki', 18000, 1, 'kg'],
  ['telur', 'Telur Ayam', 'cat-ing-bahan', 'Peternak Lokal', 58000, 30, 'butir'],
  ['minyak', 'Minyak Goreng', 'cat-ing-bahan', 'Toko Sumber Rezeki', 38000, 2, 'l'],
  ['susu', 'Susu UHT Full Cream', 'cat-ing-bahan', 'Distributor Susu', 21000, 1, 'l'],
  ['cokelat', 'Cokelat Compound Dark', 'cat-ing-bahan', 'Toko Bahan Kue Mawar', 72000, 1, 'kg'],
  ['margarin', 'Margarin', 'cat-ing-bahan', 'Toko Bahan Kue Mawar', 32000, 1, 'kg'],
  ['ragi', 'Ragi Instan', 'cat-ing-bahan', 'Toko Bahan Kue Mawar', 52000, 500, 'g'],
  ['kopi', 'Kopi Bubuk Robusta', 'cat-ing-bahan', 'Roastery Kawan', 120000, 1, 'kg'],
  ['gula-aren', 'Gula Aren Cair', 'cat-ing-bahan', 'Roastery Kawan', 45000, 1, 'l'],
  ['kakao', 'Bubuk Kakao', 'cat-ing-bahan', 'Toko Bahan Kue Mawar', 90000, 1, 'kg'],
  ['beras', 'Beras Premium', 'cat-ing-bahan', 'Toko Beras Makmur', 74000, 5, 'kg'],
  ['cabai', 'Cabai Rawit', 'cat-ing-bahan', 'Pasar Induk', 55000, 1, 'kg'],
  ['es-batu', 'Es Batu Kristal', 'cat-ing-pelengkap', 'Depot Es Segar', 10000, 5, 'kg'],
  ['plastik', 'Kemasan Plastik OPP 10×15', 'cat-ing-kemasan', 'Toko Plastik Jaya', 15000, 100, 'pcs'],
  ['stiker', 'Stiker Label Produk', 'cat-ing-kemasan', 'Percetakan Kilat', 25000, 100, 'pcs'],
  ['box-kue', 'Box Kue Kertas 20×20', 'cat-ing-kemasan', 'Toko Plastik Jaya', 55000, 25, 'pcs'],
  ['cup', 'Cup Plastik 16 oz + Tutup', 'cat-ing-kemasan', 'Toko Plastik Jaya', 38000, 50, 'pcs'],
  ['botol', 'Botol PET 250 ml', 'cat-ing-kemasan', 'Toko Plastik Jaya', 45000, 50, 'pcs'],
  ['box-nasi', 'Box Nasi Kertas', 'cat-ing-kemasan', 'Toko Plastik Jaya', 40000, 50, 'pcs'],
  ['sendok', 'Sendok Plastik', 'cat-ing-pelengkap', 'Toko Plastik Jaya', 12000, 50, 'pcs'],
  ['sles', 'SLES / Texapon N70', 'cat-ing-kimia', 'Toko Kimia Sentosa', 32000, 1, 'kg'],
  ['garam-industri', 'Garam Industri (NaCl)', 'cat-ing-kimia', 'Toko Kimia Sentosa', 6000, 1, 'kg'],
  ['pewangi', 'Pewangi Konsentrat', 'cat-ing-kimia', 'Toko Kimia Sentosa', 180000, 1, 'l'],
  ['pewarna', 'Pewarna Cair', 'cat-ing-kimia', 'Toko Kimia Sentosa', 120000, 1, 'kg'],
  ['silikon', 'Silicone Emulsion', 'cat-ing-kimia', 'Toko Kimia Sentosa', 65000, 1, 'kg'],
  ['gliserin', 'Gliserin', 'cat-ing-kimia', 'Toko Kimia Sentosa', 35000, 1, 'kg'],
  ['air', 'Air Bersih (galon 19 L)', 'cat-ing-kimia', 'Depot Air Isi Ulang', 7000, 19, 'l'],
  ['botol-1l', 'Botol HDPE 1 Liter', 'cat-ing-kemasan', 'Toko Plastik Jaya', 175000, 50, 'pcs'],
  ['botol-spray', 'Botol Spray 500 ml', 'cat-ing-kemasan', 'Toko Plastik Jaya', 225000, 50, 'pcs'],
  ['jerigen', 'Jerigen 5 Liter', 'cat-ing-kemasan', 'Toko Plastik Jaya', 90000, 10, 'pcs'],
];

/** Spesifikasi produk contoh. Bahan: [idBahan, pemakaian, satuan]. Kemasan: per unit produk. */
const PRODUCT_SPECS = [
  {
    key: 'brownies',
    sku: 'BAK-001',
    name: 'Brownies Cokelat Panggang',
    categoryId: 'cat-prd-bakery',
    description: 'Brownies panggang potongan 5×5 cm dengan cokelat compound dark.',
    batchYield: 20,
    yieldUnit: 'pcs',
    monthlyTargetUnits: 400,
    materials: [['tepung', 150, 'g'], ['gula', 250, 'g'], ['telur', 4, 'butir'], ['margarin', 200, 'g'], ['cokelat', 200, 'g'], ['minyak', 50, 'ml']],
    packaging: [['plastik', 1, 'pcs'], ['stiker', 1, 'pcs']],
    labor: { method: 'batch', amountPerBatch: 25000 },
    overhead: { Gas: ['batch', 5000], Listrik: ['batch', 2000], 'Penyusutan peralatan': ['batch', 1500] },
    pricing: { method: 'margin', targetMarginPct: 45, roundingStep: 500, roundingMode: 'up', priceMode: 'auto' },
    marketplace: { enabled: false },
    createdMonthsAgo: 5,
  },
  {
    key: 'roti-sobek',
    sku: 'BAK-002',
    name: 'Roti Sobek Susu',
    categoryId: 'cat-prd-bakery',
    description: 'Roti sobek isi 9 per loyang, dikemas dalam box.',
    batchYield: 3,
    yieldUnit: 'box',
    monthlyTargetUnits: 90,
    materials: [['tepung', 1000, 'g'], ['gula', 160, 'g'], ['telur', 3, 'butir'], ['susu', 500, 'ml'], ['margarin', 120, 'g'], ['ragi', 22, 'g']],
    packaging: [['box-kue', 1, 'pcs'], ['stiker', 1, 'pcs']],
    labor: { method: 'hourly', hours: 2, hourlyRate: 12500, workers: 1 },
    overhead: { Gas: ['batch', 6000], Listrik: ['batch', 3000] },
    pricing: { method: 'margin', targetMarginPct: 35, roundingStep: 500, roundingMode: 'up', priceMode: 'auto' },
    marketplace: { enabled: false },
    createdMonthsAgo: 4,
  },
  {
    key: 'kopi-aren',
    sku: 'MIN-001',
    name: 'Es Kopi Susu Gula Aren',
    categoryId: 'cat-prd-minuman',
    description: 'Kopi susu 16 oz dengan gula aren cair, dijual juga lewat aplikasi pesan-antar.',
    batchYield: 12,
    yieldUnit: 'cup',
    monthlyTargetUnits: 600,
    materials: [['kopi', 216, 'g'], ['susu', 1800, 'ml'], ['gula-aren', 360, 'ml'], ['es-batu', 2400, 'g']],
    packaging: [['cup', 1, 'pcs'], ['stiker', 1, 'pcs']],
    labor: { method: 'unit', ratePerUnit: 1000 },
    overhead: { Listrik: ['batch', 1500], Air: ['batch', 1000], 'Operasional lainnya': ['percent', 3] },
    pricing: { method: 'margin', targetMarginPct: 50, roundingStep: 1000, roundingMode: 'up', priceMode: 'auto' },
    marketplace: { enabled: true, adminFeePct: 20, paymentFeePct: 0, otherFeePct: 0, fixedFeePerTransaction: 0, unitsPerTransaction: 1, discountPct: 10 },
    createdMonthsAgo: 4,
  },
  {
    key: 'susu-cokelat',
    sku: 'MIN-002',
    name: 'Susu Cokelat Botol 250 ml',
    categoryId: 'cat-prd-minuman',
    description: 'Contoh produk dengan harga terlalu rendah untuk dijual di marketplace (rugi).',
    batchYield: 20,
    yieldUnit: 'botol',
    monthlyTargetUnits: 150,
    materials: [['susu', 4000, 'ml'], ['kakao', 200, 'g'], ['gula', 400, 'g']],
    packaging: [['botol', 1, 'pcs'], ['stiker', 1, 'pcs']],
    labor: { method: 'batch', amountPerBatch: 20000 },
    overhead: { Gas: ['batch', 3000], Listrik: ['batch', 1000] },
    pricing: { method: 'margin', targetMarginPct: 30, roundingStep: 500, roundingMode: 'up', priceMode: 'manual', manualPrice: 8500 },
    marketplace: { enabled: true, adminFeePct: 8, paymentFeePct: 2, otherFeePct: 0, fixedFeePerTransaction: 1250, unitsPerTransaction: 1, discountPct: 5 },
    createdMonthsAgo: 3,
  },
  {
    key: 'kue-kering',
    sku: 'SNA-001',
    name: 'Kue Kering Choco Chips',
    categoryId: 'cat-prd-snack',
    description: 'Kue kering 250 gram per box, dijual di marketplace.',
    batchYield: 8,
    yieldUnit: 'box',
    monthlyTargetUnits: 60,
    materials: [['tepung', 500, 'g'], ['margarin', 250, 'g'], ['gula', 200, 'g'], ['telur', 2, 'butir'], ['cokelat', 150, 'g']],
    packaging: [['box-kue', 1, 'pcs'], ['stiker', 1, 'pcs'], ['plastik', 2, 'pcs']],
    labor: { method: 'hourly', hours: 3, hourlyRate: 15000, workers: 1 },
    overhead: { Gas: ['batch', 8000], Listrik: ['batch', 4000] },
    pricing: { method: 'margin', targetMarginPct: 40, roundingStep: 500, roundingMode: 'up', priceMode: 'auto' },
    marketplace: { enabled: true, adminFeePct: 6.5, paymentFeePct: 1.5, otherFeePct: 2, fixedFeePerTransaction: 1250, unitsPerTransaction: 2, discountPct: 0 },
    createdMonthsAgo: 2,
  },
  {
    key: 'nasi-telur',
    sku: 'MAK-001',
    name: 'Nasi Telur Dadar Sambal',
    categoryId: 'cat-prd-makanan',
    description: 'Nasi, telur dadar, dan sambal rawit dalam box kertas.',
    batchYield: 10,
    yieldUnit: 'porsi',
    monthlyTargetUnits: 300,
    materials: [['beras', 1000, 'g'], ['telur', 10, 'butir'], ['minyak', 300, 'ml'], ['cabai', 150, 'g']],
    packaging: [['box-nasi', 1, 'pcs'], ['sendok', 1, 'pcs']],
    labor: { method: 'batch', amountPerBatch: 20000 },
    overhead: { Gas: ['batch', 4000], Air: ['batch', 500], 'Penyusutan peralatan': ['batch', 1000] },
    pricing: { method: 'margin', targetMarginPct: 35, roundingStep: 1000, roundingMode: 'up', priceMode: 'auto' },
    marketplace: { enabled: false },
    createdMonthsAgo: 1,
  },
  {
    key: 'sabun-mobil',
    sku: 'CHE-001',
    name: 'Sabun Cuci Mobil 1 Liter',
    categoryId: 'cat-prd-chemical',
    description: 'Shampo mobil wangi, satu batch 20 liter dikemas botol HDPE 1 liter.',
    batchYield: 20,
    yieldUnit: 'botol',
    monthlyTargetUnits: 300,
    materials: [['sles', 2400, 'g'], ['garam-industri', 600, 'g'], ['pewangi', 100, 'ml'], ['pewarna', 10, 'g'], ['air', 17, 'l']],
    packaging: [['botol-1l', 1, 'pcs'], ['stiker', 1, 'pcs']],
    labor: { method: 'batch', amountPerBatch: 30000 },
    overhead: { Listrik: ['batch', 3000], 'Penyusutan peralatan': ['batch', 2000] },
    pricing: { method: 'margin', targetMarginPct: 45, roundingStep: 500, roundingMode: 'up', priceMode: 'auto' },
    marketplace: { enabled: false },
    createdMonthsAgo: 5,
  },
  {
    key: 'semir-ban',
    sku: 'CHE-002',
    name: 'Semir Ban 500 ml',
    categoryId: 'cat-prd-chemical',
    description: 'Semir ban berbasis silikon dalam botol spray, dijual juga di marketplace.',
    batchYield: 20,
    yieldUnit: 'botol',
    monthlyTargetUnits: 200,
    materials: [['silikon', 3000, 'g'], ['gliserin', 500, 'g'], ['pewangi', 50, 'ml'], ['air', 6.5, 'l']],
    packaging: [['botol-spray', 1, 'pcs'], ['stiker', 1, 'pcs']],
    labor: { method: 'batch', amountPerBatch: 25000 },
    overhead: { Listrik: ['batch', 2000] },
    pricing: { method: 'margin', targetMarginPct: 40, roundingStep: 500, roundingMode: 'up', priceMode: 'auto' },
    marketplace: { enabled: true, adminFeePct: 8, paymentFeePct: 2, otherFeePct: 3, fixedFeePerTransaction: 1250, unitsPerTransaction: 1, discountPct: 0 },
    createdMonthsAgo: 4,
  },
  {
    key: 'sabun-piring',
    sku: 'CHE-003',
    name: 'Sabun Cuci Piring Jerigen 5 L',
    categoryId: 'cat-prd-chemical',
    description: 'Sabun cuci piring curah untuk warung & rumah makan, satu batch 20 liter = 4 jerigen.',
    batchYield: 4,
    yieldUnit: 'jerigen',
    monthlyTargetUnits: 80,
    materials: [['sles', 2000, 'g'], ['garam-industri', 800, 'g'], ['pewangi', 60, 'ml'], ['pewarna', 10, 'g'], ['air', 17, 'l']],
    packaging: [['jerigen', 1, 'pcs'], ['stiker', 1, 'pcs']],
    labor: { method: 'batch', amountPerBatch: 20000 },
    overhead: { Listrik: ['batch', 2000] },
    pricing: { method: 'margin', targetMarginPct: 30, roundingStep: 500, roundingMode: 'up', priceMode: 'auto' },
    marketplace: { enabled: false },
    createdMonthsAgo: 3,
  },
];

/** [id, nama, kategori, nominal, periode, catatan] */
const FIXED_COST_ROWS = [
  ['sewa', 'Sewa tempat produksi', 'cat-cost-sewa', 1500000, 'monthly', 'Dibayar setiap tanggal 5.'],
  ['internet', 'Wifi / internet', 'cat-cost-utilitas', 350000, 'monthly', ''],
  ['listrik', 'Listrik bulanan', 'cat-cost-utilitas', 450000, 'monthly', 'Di luar listrik produksi per batch.'],
  ['gaji', 'Gaji karyawan tetap', 'cat-cost-gaji', 2500000, 'monthly', '1 orang karyawan.'],
  ['penyusutan', 'Penyusutan peralatan dapur', 'cat-cost-penyusutan', 6000000, 'yearly', 'Oven, mixer, kulkas (umur ekonomis 1 tahun untuk perhitungan).'],
  ['admin', 'Biaya administrasi & aplikasi kasir', 'cat-cost-admin', 99000, 'monthly', ''],
];

function buildOverhead(spec, productKey) {
  return Object.entries(spec).map(([name, [method, value]], index) => ({
    id: `seed-ovh-${productKey}-${index}`,
    name,
    method,
    value,
  }));
}

/**
 * Bangun seluruh data contoh.
 * @param {Date} now
 */
export function createSeedData(now = new Date()) {
  const nowIsoString = now.toISOString();
  const settings = normalizeSettings(DEFAULT_SETTINGS);

  const ingredients = INGREDIENT_ROWS.map(([key, name, categoryId, supplier, purchasePrice, packageSize, unit], index) => {
    const createdAt = addMonths(now, -6).toISOString();
    const updatedAt = addDays(now, -(index % 10) - 3).toISOString();
    return normalizeIngredient({
      id: `seed-ing-${key}`,
      name,
      categoryId,
      supplier,
      purchasePrice,
      packageSize,
      unit,
      notes: '',
      isSample: true,
      createdAt,
      updatedAt,
      priceHistory: [
        { id: `seed-ihist-${key}-1`, date: createdAt, purchasePrice: roundPrice(purchasePrice * 0.94, 100, 'nearest'), packageSize, unit, note: 'Harga awal' },
        { id: `seed-ihist-${key}-2`, date: updatedAt, purchasePrice, packageSize, unit, note: 'Penyesuaian harga supplier' },
      ],
    });
  });
  const ingredientMap = new Map(ingredients.map((item) => [item.id.replace('seed-ing-', ''), item]));

  const products = PRODUCT_SPECS.map((spec) => {
    const createdAt = addMonths(now, -spec.createdMonthsAgo);
    const updatedAt = addDays(now, -((spec.createdMonthsAgo * 3) % 9) - 1);
    const toLine = (kind, basis) => ([key, usageQty, usageUnit], index) =>
      lineItemFromIngredient(ingredientMap.get(key), kind, {
        id: `seed-line-${spec.key}-${kind}-${index}`,
        usageQty,
        usageUnit,
        basis,
        priceSnapshotAt: ingredientMap.get(key).updatedAt,
      });

    const product = normalizeProduct({
      id: `seed-prd-${spec.key}`,
      sku: spec.sku,
      name: spec.name,
      categoryId: spec.categoryId,
      description: spec.description,
      batchYield: spec.batchYield,
      yieldUnit: spec.yieldUnit,
      monthlyTargetUnits: spec.monthlyTargetUnits,
      materials: spec.materials.map(toLine('material', 'batch')),
      packaging: spec.packaging.map(toLine('packaging', 'unit')),
      labor: spec.labor,
      overhead: buildOverhead(spec.overhead, spec.key),
      pricing: spec.pricing,
      marketplace: { ...settings.defaultMarketplace, ...spec.marketplace },
      isSample: true,
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
    });

    // Riwayat harga contoh: harga awal lebih rendah, lalu penyesuaian bertahap.
    const metrics = computeProductMetrics(product, settings);
    const history = [];
    const pastEntry = (date, hppFactor, price, note) => {
      const hppPerUnit = metrics.hppPerUnit * hppFactor;
      const result = calculateMarketplace({ ...product.marketplace, price, hppPerUnit });
      history.push({
        id: `seed-hist-${spec.key}-${history.length}`,
        date: date.toISOString(),
        hppPerUnit,
        sellingPrice: price,
        netProfitPerUnit: result.netProfit,
        netMarginPct: result.netMarginPct,
        monthlyTargetUnits: Math.round(spec.monthlyTargetUnits * (0.75 + history.length * 0.1)),
        note,
      });
    };
    pastEntry(createdAt, 0.93, roundPrice(metrics.sellingPrice * 0.92, 500, 'nearest'), 'Produk dibuat');
    if (spec.createdMonthsAgo >= 2) {
      pastEntry(addMonths(createdAt, Math.floor(spec.createdMonthsAgo / 2)), 0.97, metrics.sellingPrice, 'Harga jual disesuaikan');
    }
    history.push({ ...buildHistoryEntry(product, metrics, 'Penyesuaian harga bahan', updatedAt.toISOString()), id: `seed-hist-${spec.key}-now` });
    product.priceHistory = history;
    return { product, metrics, createdAt };
  });

  // Transaksi contoh selama ±8 minggu terakhir (pola deterministik, bukan acak).
  const transactions = [];
  products.forEach(({ product, metrics, createdAt }, productIndex) => {
    for (let daysAgo = 56; daysAgo >= 0; daysAgo -= 1) {
      if ((daysAgo + productIndex * 2) % 5 !== 0) continue;
      const date = addDays(now, -daysAgo);
      if (date < createdAt) continue;
      // ±6 transaksi per bulan (tiap 5 hari) → tiap transaksi ≈ target bulanan ÷ 6, divariasikan 70–123%.
      const variation = 0.7 + ((daysAgo * 7 + productIndex * 3) % 9) / 15;
      const quantity = Math.max(1, Math.round((product.monthlyTargetUnits / 6) * variation));
      const market = product.marketplace;
      const unitsPerTransaction = Math.max(1, market.unitsPerTransaction);
      transactions.push(
        normalizeTransaction({
          id: `seed-trx-${product.id}-${daysAgo}`,
          date: toDateInputValue(date),
          productId: product.id,
          productName: product.name,
          categoryId: product.categoryId,
          channel: market.enabled ? 'marketplace' : 'direct',
          quantity,
          unitPrice: metrics.sellingPrice,
          discountPct: market.discountPct,
          feePct: market.enabled ? market.adminFeePct + market.paymentFeePct + market.otherFeePct : 0,
          fixedFee: market.enabled ? market.fixedFeePerTransaction * Math.ceil(quantity / unitsPerTransaction) : 0,
          hppPerUnit: metrics.hppPerUnit,
          notes: '',
          isSample: true,
          createdAt: date.toISOString(),
        }),
      );
    }
  });

  const fixedCosts = FIXED_COST_ROWS.map(([key, name, categoryId, amount, period, notes]) =>
    normalizeFixedCost({
      id: `seed-cost-${key}`,
      name,
      categoryId,
      amount,
      period,
      notes,
      date: toDateInputValue(addMonths(now, -6)),
      isActive: true,
      isSample: true,
      createdAt: addMonths(now, -6).toISOString(),
    }),
  );

  return {
    products: products.map((item) => item.product),
    ingredients,
    fixedCosts,
    categories: createDefaultCategories(now),
    transactions: transactions.sort((a, b) => b.date.localeCompare(a.date)),
    cashEntries: createSampleCashEntries(now),
    settings,
    activityLogs: [createActivityLog('DATA', 'SEED', 'Data contoh dimuat saat aplikasi pertama kali dijalankan')],
    appMetadata: {
      schemaVersion: SCHEMA_VERSION,
      createdAt: nowIsoString,
      seeded: true,
      seededAt: nowIsoString,
      lastBackupAt: null,
      lastRestoreAt: null,
      lastModifiedAt: nowIsoString,
    },
  };
}

/** [kunci, jenis, kategori, keterangan, hari ke-, nominal, metode, id biaya tetap] — diulang 3 bulan terakhir. */
const CASH_ROWS = [
  ['gaji', 'expense', 'cat-out-gaji', 'Gaji karyawan tetap', 1, 2500000, 'transfer', 'seed-cost-gaji'],
  ['listrik', 'expense', 'cat-out-listrik', 'Token / tagihan listrik', 3, 450000, 'transfer', 'seed-cost-listrik'],
  ['wifi', 'expense', 'cat-out-wifi', 'Tagihan wifi bulanan', 5, 350000, 'transfer', 'seed-cost-internet'],
  ['sewa', 'expense', 'cat-out-sewa', 'Sewa tempat produksi', 5, 1500000, 'transfer', 'seed-cost-sewa'],
  ['kimia', 'expense', 'cat-out-bahan', 'Belanja SLES, garam industri, pewangi', 7, 1150000, 'cash', null],
  ['kemasan', 'expense', 'cat-out-kemasan', 'Belanja botol, jerigen, stiker', 8, 640000, 'cash', null],
  ['bahan-fnb', 'expense', 'cat-out-bahan', 'Belanja bahan kue & minuman', 10, 980000, 'cash', null],
  ['grosir', 'income', 'cat-in-grosir', 'Penjualan grosir sabun ke bengkel cuci', 12, 2250000, 'transfer', null],
  ['lain', 'income', 'cat-in-lainnya', 'Penjualan jerigen & kardus bekas', 20, 150000, 'cash', null],
];

/** Contoh pemasukan & pengeluaran 3 bulan terakhir (hanya tanggal yang sudah lewat). */
function createSampleCashEntries(now) {
  const entries = [];
  for (let monthsAgo = 2; monthsAgo >= 0; monthsAgo -= 1) {
    CASH_ROWS.forEach(([key, type, categoryId, description, day, amount, paymentMethod, sourceFixedCostId]) => {
      const date = new Date(now.getFullYear(), now.getMonth() - monthsAgo, day);
      if (date > now) return;
      entries.push(
        normalizeCashEntry({
          id: `seed-cash-${key}-${monthsAgo}`,
          type,
          date: toDateInputValue(date),
          categoryId,
          description,
          amount: amount + (key === 'listrik' || key === 'kimia' ? monthsAgo * 25000 : 0),
          paymentMethod,
          sourceFixedCostId,
          isSample: true,
          createdAt: date.toISOString(),
        }),
      );
    });
  }
  return entries.sort((a, b) => b.date.localeCompare(a.date));
}

/** Data contoh tanpa kategori/pengaturan — untuk "Muat Data Contoh" setelah reset. */
export function createSampleRecords(now = new Date()) {
  const seed = createSeedData(now);
  return {
    products: seed.products,
    ingredients: seed.ingredients,
    fixedCosts: seed.fixedCosts,
    transactions: seed.transactions,
    cashEntries: seed.cashEntries,
  };
}
