import { describe, expect, it } from 'vitest';
import { createSeedData } from '../data/seedData.js';
import { computeProductMetrics } from './calculationService.js';
import { applyRestore, createBackup, mergeById, validateBackup } from './backupService.js';
import { createLocalStorageAdapter, createMemoryStorage, createRepository } from './storageService.js';
import { initializeAppData } from './dataService.js';
import { migrateData, normalizeAllData } from './migrations.js';
import { duplicateProduct, prepareProductForSave } from './productService.js';
import { buildReport, REPORT_TYPES } from './reportService.js';
import { formatCsvCell, toCsv } from './exportService.js';
import {
  buildCashflowTrend,
  buildProfitTrend,
  enrichProducts,
  summarizeActuals,
  summarizeCashflow,
  summarizeEstimates,
} from './analyticsService.js';
import { getPeriodRange } from '../utils/date.js';
import { validateProduct } from '../utils/validation.js';
import { createSteamWashTemplate } from '../data/templates/steamWashTemplate.js';
import { normalizeSettings } from './entityService.js';

const NOW = new Date(2026, 11, 19, 10, 0, 0);
const seed = () => normalizeAllData(createSeedData(NOW));

describe('data contoh', () => {
  it('berisi minimal 5 produk, ditandai isSample, dengan HPP > 0', () => {
    const data = seed();
    expect(data.products.length).toBeGreaterThanOrEqual(5);
    data.products.forEach((product) => {
      expect(product.isSample).toBe(true);
      const metrics = computeProductMetrics(product, data.settings);
      expect(metrics.hppPerUnit).toBeGreaterThan(0);
      expect(metrics.production.isValid).toBe(true);
    });
  });
  it('memuat kategori wajib dan bahan contoh', () => {
    const data = seed();
    const productCategories = data.categories.filter((category) => category.type === 'product').map((category) => category.name);
    expect(productCategories).toEqual(expect.arrayContaining(['Makanan', 'Minuman', 'Snack', 'Bakery']));
    const names = data.ingredients.map((item) => item.name).join(' ');
    ['Tepung', 'Gula', 'Telur', 'Minyak', 'Susu', 'Cokelat', 'Plastik', 'Stiker'].forEach((name) => expect(names).toContain(name));
  });
  it('setidaknya satu produk contoh rugi (untuk demo peringatan)', () => {
    const data = seed();
    const statuses = data.products.map((product) => computeProductMetrics(product, data.settings).status);
    expect(statuses).toContain('loss');
  });
});

describe('storage & bootstrap', () => {
  it('mengisi data contoh hanya sekali (tidak muncul lagi setelah refresh)', async () => {
    const storage = createMemoryStorage();
    const repository = createRepository(createLocalStorageAdapter(storage));
    const first = await initializeAppData(repository, { now: NOW });
    expect(first.seeded).toBe(true);
    await repository.save('products', []);
    const second = await initializeAppData(repository, { now: NOW });
    expect(second.seeded).toBe(false);
    expect(second.data.products).toHaveLength(0);
  });

  it('menangani JSON rusak tanpa crash dan menyimpan salinannya', async () => {
    const storage = createMemoryStorage();
    const repository = createRepository(createLocalStorageAdapter(storage));
    await initializeAppData(repository, { now: NOW });
    storage.setItem('hpp:products', '{rusak');
    const result = await initializeAppData(repository, { now: NOW });
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(Array.isArray(result.data.products)).toBe(true);
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
    expect(keys.some((key) => key.startsWith('hpp:corrupt:products'))).toBe(true);
  });

  it('migrasi dari data tanpa versi (v0) ke versi terbaru', () => {
    const { data, version, migrated } = migrateData({ products: null, categories: [{ id: 'c', name: 'X' }] }, 0);
    expect(version).toBe(1);
    expect(migrated).toBe(true);
    expect(data.products).toEqual([]);
    expect(data.categories[0].type).toBe('product');
  });

  it('menolak data dari versi skema lebih baru', () => {
    expect(() => migrateData({}, 99)).toThrow(/lebih baru/);
  });
});

describe('backup & restore', () => {
  it('backup lolos validasi dan restore replace mengembalikan data yang sama', () => {
    const data = seed();
    const backup = JSON.parse(JSON.stringify(createBackup(data, NOW)));
    const validation = validateBackup(backup);
    expect(validation.valid).toBe(true);
    expect(validation.counts.products).toBe(data.products.length);
    const restored = applyRestore({}, validation.data, 'replace', NOW);
    expect(restored.products.map((item) => item.id)).toEqual(data.products.map((item) => item.id));
  });

  it('menolak file yang bukan backup aplikasi atau strukturnya rusak', () => {
    expect(validateBackup(null).valid).toBe(false);
    expect(validateBackup({ app: 'lain', data: {} }).valid).toBe(false);
    const broken = validateBackup({ app: 'hpp-management-system', schemaVersion: 1, data: { products: [{ name: 'Tanpa ID' }] } });
    expect(broken.valid).toBe(false);
    expect(broken.errors.join(' ')).toMatch(/ID/);
  });

  it('merge memakai data dengan updatedAt terbaru', () => {
    const merged = mergeById(
      [{ id: 'a', name: 'lama', updatedAt: '2026-01-01T00:00:00Z' }, { id: 'b', name: 'tetap', updatedAt: '2026-01-01T00:00:00Z' }],
      [{ id: 'a', name: 'baru', updatedAt: '2026-06-01T00:00:00Z' }, { id: 'c', name: 'tambahan', updatedAt: '2026-06-01T00:00:00Z' }],
    );
    expect(merged.find((item) => item.id === 'a').name).toBe('baru');
    expect(merged).toHaveLength(3);
  });
});

describe('produk: simpan, riwayat, duplikasi', () => {
  it('riwayat harga bertambah hanya jika HPP/harga berubah; produk contoh yang diedit menjadi milik pengguna', () => {
    const data = seed();
    const original = data.products[0];
    const unchanged = prepareProductForSave(original, { existing: original, settings: data.settings });
    expect(unchanged.product.priceHistory).toHaveLength(original.priceHistory.length);
    expect(unchanged.product.isSample).toBe(false);

    const edited = prepareProductForSave(
      { ...original, pricing: { ...original.pricing, priceMode: 'manual', manualPrice: 99999 } },
      { existing: original, settings: data.settings },
    );
    expect(edited.product.priceHistory).toHaveLength(original.priceHistory.length + 1);
    expect(edited.product.priceHistory.at(-1).sellingPrice).toBe(99999);
  });

  it('duplikasi membuat ID & SKU baru yang tidak bentrok', () => {
    const data = seed();
    const source = data.products[0];
    const copy = duplicateProduct(source, data.products, { settings: data.settings });
    expect(copy.id).not.toBe(source.id);
    expect(copy.sku).toBe(`${source.sku}-COPY`);
    expect(copy.materials[0].id).not.toBe(source.materials[0].id);
    const second = duplicateProduct(source, [...data.products, copy], { settings: data.settings });
    expect(second.sku).toBe(`${source.sku}-COPY-2`);
    expect(computeProductMetrics(copy, data.settings).hppPerUnit).toBeCloseTo(computeProductMetrics(source, data.settings).hppPerUnit, 6);
  });
});

describe('laporan & ekspor', () => {
  it('semua jenis laporan dapat dibangun dan memiliki baris', () => {
    const data = seed();
    REPORT_TYPES.forEach((type) => {
      const report = buildReport(type.id, data);
      expect(report.columns.length).toBeGreaterThan(0);
      expect(report.rows.length).toBeGreaterThan(0);
    });
  });

  it('filter kategori laporan bekerja', () => {
    const data = seed();
    const report = buildReport('hpp', data, { categoryId: 'cat-prd-bakery' });
    expect(report.rows.every((row) => row.category === 'Bakery')).toBe(true);
  });

  it('CSV memakai titik koma + koma desimal untuk Excel Indonesia dan aman dari CSV injection', () => {
    const csv = toCsv(
      [
        { key: 'name', label: 'Nama', type: 'text' },
        { key: 'price', label: 'Harga', type: 'currency' },
      ],
      [{ name: '=SUM(A1)', price: 1250.5 }, { name: 'Kue; "spesial"', price: 10 }],
      { delimiter: ';' },
    );
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('Nama;Harga (Rp)');
    expect(lines[1]).toBe("'=SUM(A1);1250,5");
    expect(lines[2]).toBe('"Kue; ""spesial""";10');
    expect(formatCsvCell(12.5, 'percent', { decimalSeparator: '.' })).toBe('12.5');
  });
});

describe('analitik: estimasi vs aktual', () => {
  it('estimasi diprorata sesuai jumlah hari periode', () => {
    const data = seed();
    const enriched = enrichProducts(data.products, data.settings);
    const monthly = summarizeEstimates(enriched, null);
    const week = summarizeEstimates(enriched, getPeriodRange('week', {}, NOW));
    expect(week.totals.netProfit).toBeCloseTo((monthly.totals.netProfit * 7) / 30, 4);
  });
  it('aktual hanya dari transaksi dalam periode', () => {
    const data = seed();
    const today = summarizeActuals(data.transactions, getPeriodRange('today', {}, NOW));
    expect(today.transactions.every((transaction) => transaction.date === '2026-12-19')).toBe(true);
    const all = summarizeActuals(data.transactions, null);
    expect(all.transactions.length).toBe(data.transactions.length);
  });
  it('tren 6 bulan memakai riwayat harga yang berlaku', () => {
    const data = seed();
    const trend = buildProfitTrend(data.products, data.transactions, { months: 6, now: NOW });
    expect(trend).toHaveLength(6);
    expect(trend.at(-1).estimated).not.toBeNull();
  });
});

describe('produk chemical & arus kas', () => {
  it('data contoh memuat produk chemical (sabun, semir ban) dengan HPP valid', () => {
    const data = seed();
    const chemical = data.products.filter((product) => product.categoryId === 'cat-prd-chemical');
    expect(chemical.map((product) => product.name).join(' ')).toMatch(/Sabun Cuci Mobil.*Semir Ban/);
    chemical.forEach((product) => {
      const metrics = computeProductMetrics(product, data.settings);
      expect(metrics.production.isValid).toBe(true);
      expect(metrics.hppPerUnit).toBeGreaterThan(0);
    });
  });

  it('HPP sabun cuci mobil sesuai rumus manual (bahan/batch + kemasan + TK, overhead hanya bila diaktifkan)', () => {
    const data = seed();
    const product = data.products.find((item) => item.sku === 'CHE-001');
    // SLES 2,4 kg × 32.000 + garam 0,6 kg × 6.000 + pewangi 0,1 l × 180.000 + pewarna 0,01 kg × 120.000 + air 17 l × 7.000/19
    const materials = 2.4 * 32000 + 0.6 * 6000 + 0.1 * 180000 + 0.01 * 120000 + (17 * 7000) / 19;
    const packaging = 20 * (175000 / 50 + 25000 / 100);
    const withoutOverhead = (materials + packaging + 30000) / 20;
    expect(data.settings.includeOverhead).toBe(false);
    expect(computeProductMetrics(product, data.settings).hppPerUnit).toBeCloseTo(withoutOverhead, 6);
    // Overhead contoh: listrik Rp 3.000 + penyusutan Rp 2.000 per batch.
    expect(computeProductMetrics(product, { ...data.settings, includeOverhead: true }).hppPerUnit).toBeCloseTo(withoutOverhead + 5000 / 20, 6);
  });

  it('contoh arus kas berisi gaji, listrik, wifi & pemasukan, tidak ada tanggal di masa depan', () => {
    const data = seed();
    const categories = new Set(data.cashEntries.map((entry) => entry.categoryId));
    ['cat-out-gaji', 'cat-out-listrik', 'cat-out-wifi', 'cat-in-grosir'].forEach((id) => expect(categories.has(id)).toBe(true));
    expect(data.cashEntries.every((entry) => entry.isSample && entry.date <= '2026-12-19')).toBe(true);
  });

  it('ringkasan kas: pemasukan manual + penjualan bersih − pengeluaran', () => {
    const range = getPeriodRange('month', {}, NOW);
    const cashEntries = [
      { id: '1', type: 'income', date: '2026-12-02', categoryId: 'a', amount: 1000000 },
      { id: '2', type: 'expense', date: '2026-12-03', categoryId: 'gaji', amount: 2500000 },
      { id: '3', type: 'expense', date: '2026-12-05', categoryId: 'listrik', amount: 500000 },
      { id: '4', type: 'expense', date: '2026-11-30', categoryId: 'gaji', amount: 999999 },
    ];
    const transactions = [{ date: '2026-12-10', result: { netRevenue: 4000000 } }, { date: '2026-11-10', result: { netRevenue: 7 } }];
    const withSales = summarizeCashflow(cashEntries, transactions, range);
    expect(withSales.income).toBe(5000000);
    expect(withSales.expense).toBe(3000000);
    expect(withSales.balance).toBe(2000000);
    expect(withSales.expenseByCategory[0]).toMatchObject({ categoryId: 'gaji', amount: 2500000 });
    const withoutSales = summarizeCashflow(cashEntries, transactions, range, { includeSales: false });
    expect(withoutSales.balance).toBe(-2000000);
    const trend = buildCashflowTrend(cashEntries, transactions, { months: 2, now: NOW, includeSales: false });
    expect(trend.map((month) => month.expense)).toEqual([999999, 3000000]);
  });

  it('laporan arus kas menghitung saldo periode', () => {
    const data = seed();
    const report = buildReport('cashflow', data, { range: getPeriodRange('month', {}, NOW) });
    expect(report.rows.length).toBeGreaterThan(0);
    expect(report.rows.every((row) => row.date.startsWith('2026-12'))).toBe(true);
  });
});

describe('template cuci steam motor (sesuai catatan pemilik)', () => {
  const template = createSteamWashTemplate(NOW);
  const bySku = (sku) => template.products.find((product) => product.sku === sku);
  const metricsOf = (sku) => computeProductMetrics(bySku(sku));

  it('berisi 11 paket, 6 chemical, bukan data contoh, dan semua valid', () => {
    expect(template.products).toHaveLength(11);
    expect(template.ingredients).toHaveLength(6);
    const categoryIds = new Set(template.categories.map((category) => category.id));
    template.products.forEach((product) => {
      expect(product.isSample).toBe(false);
      expect(categoryIds.has(product.categoryId)).toBe(true);
      expect(validateProduct(product, { existingProducts: template.products })).toEqual({ isValid: true, errors: {} });
      expect(computeProductMetrics(product).production.isValid).toBe(true);
    });
  });

  it('coating 1 set Rp 401.000 ÷ 100 motor = Rp 4.010 (1×) dan Rp 8.020 (2×)', () => {
    const coatingCost = (sku) => metricsOf(sku).production.materials.total - 1475;
    expect(coatingCost('PR1-S')).toBeCloseTo(4010, 6);
    expect(coatingCost('PR2-S')).toBeCloseTo(8020, 6);
  });

  it('dengan overhead (biaya tetap 13.058/motor): reguler 14.533, premium 1× 23.543, premium 2× 27.553', () => {
    ['REG-S', 'REG-M', 'REG-L'].forEach((sku) => expect(metricsOf(sku).hppPerUnit).toBeCloseTo(14533, 6));
    ['PR1-S', 'PR1-M', 'PR1-L45', 'PR1-L50'].forEach((sku) => expect(metricsOf(sku).hppPerUnit).toBeCloseTo(23543, 6));
    ['PR2-S', 'PR2-M', 'PR2-L45', 'PR2-L50'].forEach((sku) => expect(metricsOf(sku).hppPerUnit).toBeCloseTo(27553, 6));
  });

  it('untung bersih per motor = harga jual − HPP (Reguler-M 10.467, bukan 10.647)', () => {
    const expected = {
      'REG-S': 5467, 'REG-M': 10467, 'REG-L': 15467,
      'PR1-S': 11457, 'PR1-M': 16457, 'PR1-L45': 21457, 'PR1-L50': 26457,
      'PR2-S': 7447, 'PR2-M': 12447, 'PR2-L45': 17447, 'PR2-L50': 22447,
    };
    Object.entries(expected).forEach(([sku, profit]) => expect(metricsOf(sku).netProfitPerUnit).toBeCloseTo(profit, 6));
  });

  it('tanpa overhead (pengaturan bawaan): HPP = sabun + coating + komisi', () => {
    const settings = normalizeSettings({});
    const hppOf = (sku) => computeProductMetrics(bySku(sku), settings).hppPerUnit;
    expect(hppOf('REG-M')).toBeCloseTo(1475, 6);
    expect(hppOf('PR1-M')).toBeCloseTo(1475 + 4010 + 5000, 6);
    expect(hppOf('PR2-M')).toBeCloseTo(1475 + 8020 + 5000, 6);
  });

  it('riwayat harga awal template mengikuti pengaturan overhead', () => {
    const historyHpp = (settings) => createSteamWashTemplate(NOW, settings).products[0].priceHistory[0].hppPerUnit;
    expect(historyHpp(normalizeSettings({}))).toBeCloseTo(1475, 6);
    expect(historyHpp(normalizeSettings({ includeOverhead: true }))).toBeCloseTo(14533, 6);
  });
});

describe('pengaturan overhead', () => {
  it('bawaan nonaktif, nilai boolean tersimpan, nilai aneh kembali ke bawaan', () => {
    expect(normalizeSettings({}).includeOverhead).toBe(false);
    expect(normalizeSettings({ includeOverhead: true }).includeOverhead).toBe(true);
    expect(normalizeSettings({ includeOverhead: 'ya' }).includeOverhead).toBe(false);
  });

  it('validasi produk mengabaikan overhead yang disembunyikan', () => {
    const product = { ...createSteamWashTemplate(NOW).products[0], overhead: [{ id: 'x', name: 'Rusak', method: 'batch', value: -1 }] };
    expect(validateProduct(product).errors['overhead.x']).toBeTruthy();
    expect(validateProduct(product, { includeOverhead: false }).isValid).toBe(true);
  });
});
