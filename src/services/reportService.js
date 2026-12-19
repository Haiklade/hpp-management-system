/**
 * Penyusun laporan. Setiap laporan = { id, title, sheetName, columns, rows, summary }.
 * Dipakai untuk pratinjau di halaman Laporan dan untuk ekspor CSV/XLSX/JSON.
 */
import { COST_PERIODS, PAYMENT_METHODS, PRICING_METHODS, PROFIT_STATUS_LABELS } from '../config/constants.js';
import {
  calculateBep,
  computeProductMetrics,
  summarizeFixedCosts,
  toMonthlyAmount,
} from './calculationService.js';
import { getIngredientUnitPrice } from './entityService.js';
import { isWithinRange } from '../utils/date.js';
import { getUnitShortLabel } from '../utils/unitConversion.js';

export const REPORT_TYPES = [
  { id: 'hpp', title: 'Laporan HPP per Produk', sheetName: 'HPP Produk', categoryType: 'product', description: 'Rincian biaya bahan, kemasan, tenaga kerja, overhead, dan HPP per unit.' },
  { id: 'ingredients', title: 'Laporan Biaya Bahan Baku', sheetName: 'Bahan Baku', categoryType: 'ingredient', description: 'Daftar harga master bahan baku dan harga per satuan.' },
  { id: 'operational', title: 'Laporan Biaya Operasional', sheetName: 'Biaya Operasional', categoryType: 'cost', description: 'Biaya tetap beserta ekuivalen bulanannya.' },
  { id: 'pricing', title: 'Laporan Simulasi Harga Jual', sheetName: 'Simulasi Harga', categoryType: 'product', description: 'Harga rekomendasi, pembulatan, diskon, potongan platform, dan profit bersih.' },
  { id: 'margin', title: 'Laporan Margin Keuntungan', sheetName: 'Margin', categoryType: 'product', description: 'Laba kotor, margin, markup, profit bersih, dan estimasi laba bulanan.' },
  { id: 'bep', title: 'Laporan BEP', sheetName: 'BEP', categoryType: 'product', description: 'BEP per produk dengan alokasi biaya tetap berdasarkan porsi target omzet.' },
  {
    id: 'cashflow',
    title: 'Laporan Pemasukan & Pengeluaran',
    sheetName: 'Arus Kas',
    categoryType: ['income', 'expense'],
    description: 'Catatan pemasukan & pengeluaran (gaji, listrik, wifi, belanja bahan) beserta saldo periode.',
  },
];

const periodLabel = (value) => COST_PERIODS.find((period) => period.value === value)?.label || value;
const paymentLabel = (value) => PAYMENT_METHODS.find((method) => method.value === value)?.label || value;
const methodLabel = (value) => PRICING_METHODS.find((method) => method.value === value)?.label || value;

function categoryNameResolver(categories) {
  const map = new Map(categories.map((category) => [category.id, category.name]));
  return (id) => map.get(id) || 'Tanpa kategori';
}

function filterByCategory(items, categoryId) {
  return !categoryId || categoryId === 'all' ? items : items.filter((item) => item.categoryId === categoryId);
}

function enrichedProducts(state, filters) {
  return filterByCategory(state.products, filters.categoryId)
    .filter((product) => isWithinRange(product.updatedAt, filters.range))
    .map((product) => ({ product, metrics: computeProductMetrics(product, state.settings) }));
}

const sumBy = (rows, key) => rows.reduce((total, row) => total + (Number.isFinite(row[key]) ? row[key] : 0), 0);

/**
 * @param {string} typeId
 * @param {{products, ingredients, fixedCosts, categories, settings}} state
 * @param {{range?: {start: Date, end: Date}|null, categoryId?: string}} filters
 */
export function buildReport(typeId, state, filters = {}) {
  const type = REPORT_TYPES.find((item) => item.id === typeId) || REPORT_TYPES[0];
  const categoryName = categoryNameResolver(state.categories);
  const normalizedFilters = { range: filters.range || null, categoryId: filters.categoryId || 'all' };
  const base = { id: type.id, title: type.title, sheetName: type.sheetName };

  switch (type.id) {
    case 'ingredients': {
      const rows = filterByCategory(state.ingredients, normalizedFilters.categoryId)
        .filter((item) => isWithinRange(item.updatedAt, normalizedFilters.range))
        .map((item) => ({
          name: item.name,
          category: categoryName(item.categoryId),
          supplier: item.supplier,
          purchasePrice: item.purchasePrice,
          packageSize: item.packageSize,
          unit: getUnitShortLabel(item.unit),
          unitPrice: getIngredientUnitPrice(item),
          updatedAt: item.updatedAt,
          notes: item.notes,
        }));
      return {
        ...base,
        columns: [
          { key: 'name', label: 'Nama Bahan', type: 'text' },
          { key: 'category', label: 'Kategori', type: 'text' },
          { key: 'supplier', label: 'Supplier', type: 'text' },
          { key: 'purchasePrice', label: 'Harga Beli', type: 'currency' },
          { key: 'packageSize', label: 'Isi Kemasan', type: 'number' },
          { key: 'unit', label: 'Satuan', type: 'text' },
          { key: 'unitPrice', label: 'Harga per Satuan', type: 'currencyPrecise' },
          { key: 'updatedAt', label: 'Diperbarui', type: 'datetime' },
          { key: 'notes', label: 'Catatan', type: 'text' },
        ],
        rows,
        summary: [
          { label: 'Jumlah bahan', value: rows.length, type: 'number' },
          { label: 'Total nilai pembelian per kemasan', value: sumBy(rows, 'purchasePrice'), type: 'currency' },
        ],
      };
    }

    case 'operational': {
      const costs = filterByCategory(state.fixedCosts, normalizedFilters.categoryId).filter((item) =>
        isWithinRange(item.date, normalizedFilters.range),
      );
      const rows = costs.map((item) => ({
        name: item.name,
        category: categoryName(item.categoryId),
        amount: item.amount,
        period: periodLabel(item.period),
        monthly: toMonthlyAmount(item.amount, item.period),
        date: item.date,
        status: item.isActive ? 'Aktif' : 'Nonaktif',
        notes: item.notes,
      }));
      const summary = summarizeFixedCosts(costs);
      return {
        ...base,
        columns: [
          { key: 'name', label: 'Nama Biaya', type: 'text' },
          { key: 'category', label: 'Kategori', type: 'text' },
          { key: 'amount', label: 'Nominal', type: 'currency' },
          { key: 'period', label: 'Periode', type: 'text' },
          { key: 'monthly', label: 'Ekuivalen Bulanan', type: 'currency' },
          { key: 'date', label: 'Tanggal', type: 'date' },
          { key: 'status', label: 'Status', type: 'text' },
          { key: 'notes', label: 'Catatan', type: 'text' },
        ],
        rows,
        summary: [
          { label: 'Total biaya tetap aktif / bulan', value: summary.totalMonthly, type: 'currency' },
          { label: 'Total / tahun', value: summary.totalYearly, type: 'currency' },
          { label: 'Jumlah biaya aktif', value: summary.count, type: 'number' },
        ],
      };
    }

    case 'pricing': {
      const rows = enrichedProducts(state, normalizedFilters).map(({ product, metrics }) => ({
        sku: product.sku,
        name: product.name,
        hpp: metrics.hppPerUnit,
        method: methodLabel(product.pricing.method),
        target: product.pricing.method === 'markup' ? product.pricing.markupPct : product.pricing.targetMarginPct,
        recommended: metrics.pricing.recommendedPrice,
        rounded: metrics.pricing.roundedPrice,
        sellingPrice: metrics.sellingPrice,
        discountPct: metrics.marketplace.discountPct,
        discountedPrice: metrics.marketplace.discountedPrice,
        platformFees: metrics.marketplace.platformFees,
        netRevenue: metrics.marketplace.netRevenue,
        netProfit: metrics.netProfitPerUnit,
        netMargin: metrics.netMarginPct,
      }));
      return {
        ...base,
        columns: [
          { key: 'sku', label: 'SKU', type: 'text' },
          { key: 'name', label: 'Produk', type: 'text' },
          { key: 'hpp', label: 'HPP / Unit', type: 'currencyPrecise' },
          { key: 'method', label: 'Metode', type: 'text' },
          { key: 'target', label: 'Target Margin/Markup', type: 'percent' },
          { key: 'recommended', label: 'Harga Rekomendasi', type: 'currencyPrecise' },
          { key: 'rounded', label: 'Harga Dibulatkan', type: 'currency' },
          { key: 'sellingPrice', label: 'Harga Jual Final', type: 'currency' },
          { key: 'discountPct', label: 'Diskon', type: 'percent' },
          { key: 'discountedPrice', label: 'Harga Setelah Diskon', type: 'currency' },
          { key: 'platformFees', label: 'Potongan Platform', type: 'currencyPrecise' },
          { key: 'netRevenue', label: 'Pendapatan Bersih', type: 'currencyPrecise' },
          { key: 'netProfit', label: 'Profit Bersih / Unit', type: 'currencyPrecise' },
          { key: 'netMargin', label: 'Margin Bersih', type: 'percent' },
        ],
        rows,
        summary: [{ label: 'Jumlah produk', value: rows.length, type: 'number' }],
      };
    }

    case 'margin': {
      const rows = enrichedProducts(state, normalizedFilters).map(({ product, metrics }) => ({
        sku: product.sku,
        name: product.name,
        category: categoryName(product.categoryId),
        sellingPrice: metrics.sellingPrice,
        hpp: metrics.hppPerUnit,
        grossProfit: metrics.pricing.grossProfitPerUnit,
        grossMargin: metrics.pricing.grossMarginPct,
        grossMarkup: metrics.pricing.grossMarkupPct,
        netProfit: metrics.netProfitPerUnit,
        netMargin: metrics.netMarginPct,
        status: PROFIT_STATUS_LABELS[metrics.status],
        monthlyUnits: metrics.estimates.monthlyUnits,
        monthlyNetProfit: metrics.estimates.monthlyNetProfit,
      }));
      return {
        ...base,
        columns: [
          { key: 'sku', label: 'SKU', type: 'text' },
          { key: 'name', label: 'Produk', type: 'text' },
          { key: 'category', label: 'Kategori', type: 'text' },
          { key: 'sellingPrice', label: 'Harga Jual', type: 'currency' },
          { key: 'hpp', label: 'HPP / Unit', type: 'currencyPrecise' },
          { key: 'grossProfit', label: 'Laba Kotor / Unit', type: 'currencyPrecise' },
          { key: 'grossMargin', label: 'Margin Kotor', type: 'percent' },
          { key: 'grossMarkup', label: 'Markup', type: 'percent' },
          { key: 'netProfit', label: 'Profit Bersih / Unit', type: 'currencyPrecise' },
          { key: 'netMargin', label: 'Margin Bersih', type: 'percent' },
          { key: 'status', label: 'Status', type: 'text' },
          { key: 'monthlyUnits', label: 'Target Unit / Bulan', type: 'number' },
          { key: 'monthlyNetProfit', label: 'Estimasi Laba Bersih / Bulan', type: 'currency' },
        ],
        rows,
        summary: [
          { label: 'Total estimasi laba bersih / bulan', value: sumBy(rows, 'monthlyNetProfit'), type: 'currency' },
          { label: 'Produk rugi', value: rows.filter((row) => row.status === PROFIT_STATUS_LABELS.loss).length, type: 'number' },
        ],
      };
    }

    case 'bep': {
      const products = enrichedProducts(state, normalizedFilters);
      const totalFixed = summarizeFixedCosts(state.fixedCosts).totalMonthly;
      const totalSales = products.reduce((sum, { metrics }) => sum + metrics.estimates.monthlyGrossSales, 0);
      const rows = products.map(({ product, metrics }) => {
        const share = totalSales > 0 ? metrics.estimates.monthlyGrossSales / totalSales : products.length ? 1 / products.length : 0;
        const allocated = totalFixed * share;
        const bep = calculateBep({
          fixedCost: allocated,
          pricePerUnit: metrics.marketplace.discountedPrice,
          variableCostPerUnit: metrics.hppPerUnit + metrics.marketplace.platformFees,
        });
        const target = metrics.estimates.monthlyUnits;
        let status = 'Tidak dapat dicapai';
        if (bep.achievable) status = target >= bep.units ? 'Target ≥ BEP' : 'Target di bawah BEP';
        return {
          sku: product.sku,
          name: product.name,
          price: metrics.marketplace.discountedPrice,
          variableCost: metrics.hppPerUnit + metrics.marketplace.platformFees,
          contributionMargin: bep.contributionMargin,
          allocationPct: share * 100,
          allocatedFixedCost: allocated,
          bepUnits: bep.units,
          bepRevenue: bep.revenue,
          monthlyTarget: target,
          status,
        };
      });
      return {
        ...base,
        columns: [
          { key: 'sku', label: 'SKU', type: 'text' },
          { key: 'name', label: 'Produk', type: 'text' },
          { key: 'price', label: 'Harga Setelah Diskon', type: 'currency' },
          { key: 'variableCost', label: 'Biaya Variabel / Unit', type: 'currencyPrecise' },
          { key: 'contributionMargin', label: 'Margin Kontribusi', type: 'currencyPrecise' },
          { key: 'allocationPct', label: 'Porsi Biaya Tetap', type: 'percent' },
          { key: 'allocatedFixedCost', label: 'Alokasi Biaya Tetap / Bulan', type: 'currency' },
          { key: 'bepUnits', label: 'BEP (Unit)', type: 'number' },
          { key: 'bepRevenue', label: 'BEP (Rupiah)', type: 'currency' },
          { key: 'monthlyTarget', label: 'Target Unit / Bulan', type: 'number' },
          { key: 'status', label: 'Status', type: 'text' },
        ],
        rows,
        summary: [
          { label: 'Total biaya tetap / bulan', value: totalFixed, type: 'currency' },
          { label: 'Dasar alokasi', value: 'Porsi target omzet bulanan tiap produk', type: 'text' },
        ],
      };
    }

    case 'cashflow': {
      const entries = filterByCategory(state.cashEntries || [], normalizedFilters.categoryId)
        .filter((item) => isWithinRange(item.date, normalizedFilters.range))
        .sort((a, b) => a.date.localeCompare(b.date));
      const rows = entries.map((item) => ({
        date: item.date,
        type: item.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
        category: categoryName(item.categoryId),
        description: item.description,
        paymentMethod: paymentLabel(item.paymentMethod),
        income: item.type === 'income' ? item.amount : 0,
        expense: item.type === 'expense' ? item.amount : 0,
        notes: item.notes,
      }));
      const totalIncome = sumBy(rows, 'income');
      const totalExpense = sumBy(rows, 'expense');
      const salesNetRevenue =
        normalizedFilters.categoryId === 'all'
          ? (state.transactions || [])
              .filter((item) => isWithinRange(item.date, normalizedFilters.range))
              .reduce((total, item) => total + (item.result?.netRevenue || 0), 0)
          : 0;
      return {
        ...base,
        columns: [
          { key: 'date', label: 'Tanggal', type: 'date' },
          { key: 'type', label: 'Jenis', type: 'text' },
          { key: 'category', label: 'Kategori', type: 'text' },
          { key: 'description', label: 'Keterangan', type: 'text' },
          { key: 'paymentMethod', label: 'Metode', type: 'text' },
          { key: 'income', label: 'Pemasukan', type: 'currency' },
          { key: 'expense', label: 'Pengeluaran', type: 'currency' },
          { key: 'notes', label: 'Catatan', type: 'text' },
        ],
        rows,
        summary: [
          { label: 'Total pemasukan (catatan manual)', value: totalIncome, type: 'currency' },
          { label: 'Pendapatan bersih penjualan tercatat', value: salesNetRevenue, type: 'currency' },
          { label: 'Total pengeluaran', value: totalExpense, type: 'currency' },
          { label: 'Saldo (pemasukan + penjualan − pengeluaran)', value: totalIncome + salesNetRevenue - totalExpense, type: 'currency' },
        ],
      };
    }

    case 'hpp':
    default: {
      const rows = enrichedProducts(state, normalizedFilters).map(({ product, metrics }) => ({
        sku: product.sku,
        name: product.name,
        category: categoryName(product.categoryId),
        batchYield: product.batchYield,
        yieldUnit: product.yieldUnit,
        materials: metrics.production.composition.materials,
        packaging: metrics.production.composition.packaging,
        labor: metrics.production.composition.labor,
        overhead: metrics.production.composition.overhead,
        totalBatch: metrics.production.totalBatchCost,
        hppPerUnit: metrics.hppPerUnit,
        updatedAt: product.updatedAt,
      }));
      return {
        ...base,
        columns: [
          { key: 'sku', label: 'SKU', type: 'text' },
          { key: 'name', label: 'Produk', type: 'text' },
          { key: 'category', label: 'Kategori', type: 'text' },
          { key: 'batchYield', label: 'Hasil / Batch', type: 'number' },
          { key: 'yieldUnit', label: 'Satuan', type: 'text' },
          { key: 'materials', label: 'Bahan Baku', type: 'currency' },
          { key: 'packaging', label: 'Kemasan', type: 'currency' },
          { key: 'labor', label: 'Tenaga Kerja', type: 'currency' },
          ...(state.settings?.includeOverhead ? [{ key: 'overhead', label: 'Overhead', type: 'currency' }] : []),
          { key: 'totalBatch', label: 'Total Biaya / Batch', type: 'currency' },
          { key: 'hppPerUnit', label: 'HPP / Unit', type: 'currencyPrecise' },
          { key: 'updatedAt', label: 'Diperbarui', type: 'datetime' },
        ],
        rows,
        summary: [
          { label: 'Jumlah produk', value: rows.length, type: 'number' },
          { label: 'Rata-rata HPP / unit', value: rows.length ? sumBy(rows, 'hppPerUnit') / rows.length : 0, type: 'currency' },
        ],
      };
    }
  }
}
