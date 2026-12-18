/**
 * Agregasi data untuk Dashboard & Analisis Keuntungan.
 * Membedakan dengan tegas:
 * - ESTIMASI : dari target penjualan bulanan produk (diprorata sesuai jumlah hari periode)
 * - AKTUAL   : dari transaksi penjualan yang dicatat pengguna
 */
import { DAYS_PER_MONTH } from '../config/constants.js';
import { computeProductMetrics, toNumber } from './calculationService.js';
import { daysInRange, getLastMonths, isWithinRange, monthKey, toDate } from '../utils/date.js';

/** Hitung metrik setiap produk sekali, untuk dipakai ulang di banyak komponen. */
export function enrichProducts(products = [], settings = {}) {
  return products.map((product) => ({ product, metrics: computeProductMetrics(product, settings) }));
}

const average = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);

/**
 * Estimasi untuk suatu periode.
 * Faktor periode = jumlah hari ÷ 30 (range null = 1 bulan).
 */
export function summarizeEstimates(enriched = [], range = null) {
  const factor = range ? daysInRange(range) / DAYS_PER_MONTH : 1;
  const rows = enriched.map(({ product, metrics }) => {
    const units = metrics.estimates.monthlyUnits * factor;
    return {
      productId: product.id,
      name: product.name,
      categoryId: product.categoryId,
      units,
      productionValue: metrics.hppPerUnit * units,
      sales: metrics.marketplace.discountedPrice * units,
      grossProfit: (metrics.marketplace.discountedPrice - metrics.hppPerUnit) * units,
      platformFees: metrics.marketplace.platformFees * units,
      netRevenue: metrics.marketplace.netRevenue * units,
      netProfit: metrics.netProfitPerUnit * units,
      netMarginPct: metrics.netMarginPct,
      status: metrics.status,
    };
  });
  return buildSummary(rows, factor);
}

/** Ringkasan transaksi aktual dalam periode. */
export function summarizeActuals(transactions = [], range = null) {
  const filtered = transactions.filter((transaction) => isWithinRange(transaction.date, range));
  const byProduct = new Map();
  filtered.forEach((transaction) => {
    const result = transaction.result;
    const current = byProduct.get(transaction.productId) || {
      productId: transaction.productId,
      name: transaction.productName,
      categoryId: transaction.categoryId,
      units: 0,
      productionValue: 0,
      sales: 0,
      grossProfit: 0,
      platformFees: 0,
      netRevenue: 0,
      netProfit: 0,
      transactionCount: 0,
    };
    current.units += result.quantity;
    current.productionValue += result.cogs;
    current.sales += result.revenue;
    current.grossProfit += result.grossProfit;
    current.platformFees += result.platformFees;
    current.netRevenue += result.netRevenue;
    current.netProfit += result.netProfit;
    current.transactionCount += 1;
    byProduct.set(transaction.productId, current);
  });
  const rows = Array.from(byProduct.values()).map((row) => ({
    ...row,
    netMarginPct: row.sales > 0 ? (row.netProfit / row.sales) * 100 : null,
  }));
  return { ...buildSummary(rows, 1), transactions: filtered };
}

function buildSummary(rows, factor) {
  const sum = (key) => rows.reduce((total, row) => total + toNumber(row[key]), 0);
  const totals = {
    units: sum('units'),
    productionValue: sum('productionValue'),
    sales: sum('sales'),
    grossProfit: sum('grossProfit'),
    platformFees: sum('platformFees'),
    netRevenue: sum('netRevenue'),
    netProfit: sum('netProfit'),
  };
  totals.averageMarginPct = average(rows.map((row) => row.netMarginPct).filter((value) => value !== null && Number.isFinite(value)));
  totals.weightedMarginPct = totals.sales > 0 ? (totals.netProfit / totals.sales) * 100 : null;
  const ranked = [...rows].sort((a, b) => b.netProfit - a.netProfit);
  return {
    factor,
    rows: ranked,
    totals,
    mostProfitable: ranked[0] || null,
    leastProfitable: ranked.length > 1 ? ranked[ranked.length - 1] : null,
  };
}

/** Laba bersih aktual per hari dalam rentang (untuk grafik). */
export function dailyActualSeries(transactions = [], range) {
  if (!range) return [];
  const map = new Map();
  transactions.forEach((transaction) => {
    if (!isWithinRange(transaction.date, range)) return;
    map.set(transaction.date, (map.get(transaction.date) || 0) + transaction.result.netProfit);
  });
  const series = [];
  const cursor = new Date(range.start);
  let guard = 0;
  while (cursor <= range.end && guard < 400) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    series.push({ date: key, label: `${cursor.getDate()}/${cursor.getMonth() + 1}`, netProfit: map.get(key) || 0 });
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return series;
}

/**
 * Tren 6 bulan: estimasi laba bersih bulanan (dari riwayat harga produk yang berlaku di akhir bulan)
 * dibandingkan laba bersih aktual dari transaksi.
 */
export function buildProfitTrend(products = [], transactions = [], { months = 6, now = new Date() } = {}) {
  const periods = getLastMonths(months, now);
  const actualByMonth = new Map();
  transactions.forEach((transaction) => {
    const key = monthKey(transaction.date);
    actualByMonth.set(key, (actualByMonth.get(key) || 0) + transaction.result.netProfit);
  });

  return periods.map((period) => {
    const cutoff = period.end > now ? now : period.end;
    let estimated = 0;
    let hasEstimate = false;
    products.forEach((product) => {
      const history = product.priceHistory || [];
      let applicable = null;
      for (let index = history.length - 1; index >= 0; index -= 1) {
        const date = toDate(history[index].date);
        if (date && date <= cutoff) {
          applicable = history[index];
          break;
        }
      }
      if (applicable) {
        hasEstimate = true;
        estimated += toNumber(applicable.netProfitPerUnit) * toNumber(applicable.monthlyTargetUnits ?? product.monthlyTargetUnits);
      }
    });
    return {
      key: period.key,
      label: period.label,
      estimated: hasEstimate ? estimated : null,
      actual: actualByMonth.get(period.key) ?? 0,
    };
  });
}

/** Statistik ringkas untuk kartu dashboard. */
export function buildDashboardStats(enriched = [], categories = [], transactions = [], now = new Date()) {
  const priced = enriched.filter(({ metrics }) => metrics.sellingPrice > 0);
  const productCategories = categories.filter((category) => category.type === 'product');
  const usedCategories = new Set(enriched.map(({ product }) => product.categoryId).filter(Boolean));
  const byHpp = [...enriched].sort((a, b) => b.metrics.hppPerUnit - a.metrics.hppPerUnit);
  const byProfit = [...priced].sort((a, b) => b.metrics.netProfitPerUnit - a.metrics.netProfitPerUnit);
  const monthlyRevenueTarget = enriched.reduce((sum, { metrics }) => sum + metrics.estimates.monthlyGrossSales, 0);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthRange = { start: monthStart, end: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999) };
  const actualRevenueThisMonth = transactions
    .filter((transaction) => isWithinRange(transaction.date, monthRange))
    .reduce((sum, transaction) => sum + transaction.result.revenue, 0);

  return {
    productCount: enriched.length,
    categoryCount: productCategories.length,
    usedCategoryCount: usedCategories.size,
    averageHpp: average(enriched.map(({ metrics }) => metrics.hppPerUnit)),
    averageMarginPct: average(priced.map(({ metrics }) => metrics.netMarginPct).filter((value) => value !== null)),
    highestHpp: byHpp[0] || null,
    mostProfitable: byProfit[0] || null,
    totalMonthlyNetProfit: enriched.reduce((sum, { metrics }) => sum + metrics.estimates.monthlyNetProfit, 0),
    monthlyRevenueTarget,
    actualRevenueThisMonth,
    revenueProgressPct: monthlyRevenueTarget > 0 ? (actualRevenueThisMonth / monthlyRevenueTarget) * 100 : null,
  };
}

/* ------------------------- Pemasukan & pengeluaran ------------------------- */

/** Kelompokkan nominal per kategori, urut terbesar. */
function groupByCategory(entries) {
  const map = new Map();
  entries.forEach((entry) => {
    const key = entry.categoryId || 'uncategorized';
    map.set(key, (map.get(key) || 0) + toNumber(entry.amount));
  });
  const total = Array.from(map.values()).reduce((sum, value) => sum + value, 0);
  return Array.from(map.entries())
    .map(([categoryId, amount]) => ({ categoryId, amount, sharePct: total > 0 ? (amount / total) * 100 : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Ringkasan arus kas dalam periode.
 * - Pemasukan  = entri pemasukan manual + (opsional) pendapatan bersih transaksi penjualan
 *                (setelah diskon & potongan marketplace).
 * - Pengeluaran = entri pengeluaran manual (gaji, listrik, wifi, belanja bahan, dll).
 * HPP transaksi TIDAK dikurangkan lagi karena pembelian bahan sudah dicatat sebagai pengeluaran
 * (menghindari biaya terhitung dua kali).
 */
export function summarizeCashflow(cashEntries = [], transactions = [], range = null, { includeSales = true } = {}) {
  const entries = cashEntries.filter((entry) => isWithinRange(entry.date, range));
  const incomeEntries = entries.filter((entry) => entry.type === 'income');
  const expenseEntries = entries.filter((entry) => entry.type === 'expense');
  const sumAmount = (list) => list.reduce((total, entry) => total + toNumber(entry.amount), 0);
  const sales = includeSales ? transactions.filter((transaction) => isWithinRange(transaction.date, range)) : [];
  const salesIncome = sales.reduce((total, transaction) => total + toNumber(transaction.result?.netRevenue), 0);
  const manualIncome = sumAmount(incomeEntries);
  const income = manualIncome + salesIncome;
  const expense = sumAmount(expenseEntries);
  return {
    entries,
    manualIncome,
    salesIncome,
    salesCount: sales.length,
    income,
    expense,
    balance: income - expense,
    incomeByCategory: groupByCategory(incomeEntries),
    expenseByCategory: groupByCategory(expenseEntries),
    expenseRatioPct: income > 0 ? (expense / income) * 100 : null,
  };
}

/** Pemasukan vs pengeluaran per bulan (n bulan terakhir). */
export function buildCashflowTrend(cashEntries = [], transactions = [], { months = 6, now = new Date(), includeSales = true } = {}) {
  return getLastMonths(months, now).map((period) => {
    const summary = summarizeCashflow(cashEntries, transactions, { start: period.start, end: period.end }, { includeSales });
    return { key: period.key, label: period.label, income: summary.income, expense: summary.expense, balance: summary.balance };
  });
}

/** Komposisi biaya per unit dijumlahkan dari semua produk (bobot sama per produk). */
export function buildCostComposition(enriched = []) {
  const totals = { materials: 0, packaging: 0, labor: 0, overhead: 0 };
  enriched.forEach(({ metrics }) => {
    Object.keys(totals).forEach((key) => {
      totals[key] += metrics.production.compositionPerUnit[key];
    });
  });
  const grandTotal = Object.values(totals).reduce((sum, value) => sum + value, 0);
  return Object.entries(totals).map(([key, value]) => ({
    key,
    value,
    sharePct: grandTotal > 0 ? (value / grandTotal) * 100 : 0,
  }));
}
