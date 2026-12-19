/**
 * CALCULATION ENGINE — satu-satunya sumber rumus finansial aplikasi.
 * Semua halaman (kalkulator, simulasi, produk, dashboard, analitik, laporan)
 * memanggil fungsi di file ini agar angka selalu konsisten.
 *
 * Konvensi:
 * - Semua parameter/hasil persentase dalam satuan PERSEN (40 = 40%).
 * - Fungsi murni (tanpa efek samping) sehingga mudah diuji dan dipindah ke backend.
 */
import { convertQuantity } from '../utils/unitConversion.js';
import { COST_PERIODS, PROFIT_STATUS } from '../config/constants.js';

const EPSILON = 1e-9;

/** Konversi aman ke angka; nilai tidak valid → fallback. */
export function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function percentToRatio(percent) {
  return toNumber(percent) / 100;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** Pembagian aman: pembagi 0 → fallback (default 0). */
export function safeDivide(numerator, denominator, fallback = 0) {
  const divisor = toNumber(denominator);
  if (Math.abs(divisor) < EPSILON) return fallback;
  return toNumber(numerator) / divisor;
}

/** Ceil yang kebal galat floating point (100.0000000001 → 100). */
function ceilSafe(value) {
  return Math.ceil(value - EPSILON);
}

/* ------------------------------------------------------------------ */
/* 1. BIAYA BAHAN & KEMASAN                                            */
/* ------------------------------------------------------------------ */

/** Harga per satuan pembelian = harga beli kemasan / isi bersih kemasan. */
export function calculateUnitPrice(purchasePrice, packageSize) {
  return toNumber(packageSize) > 0 ? toNumber(purchasePrice) / toNumber(packageSize) : 0;
}

/**
 * Biaya satu baris bahan/kemasan.
 * Biaya = (harga beli / isi kemasan) × pemakaian (dikonversi ke satuan pembelian) × pengali.
 * Pengali = jumlah hasil produksi bila basis "unit" (pemakaian per unit produk), selain itu 1.
 */
export function calculateLineCost(line = {}, batchYield = 1) {
  const purchasePrice = toNumber(line.purchasePrice);
  const packageSize = toNumber(line.packageSize);
  const usageQty = toNumber(line.usageQty);
  const multiplier = line.basis === 'unit' ? Math.max(0, toNumber(batchYield)) : 1;
  const base = {
    ok: false,
    error: null,
    multiplier,
    pricePerPurchaseUnit: 0,
    pricePerUsageUnit: 0,
    totalUsage: 0,
    totalUsageInPurchaseUnit: 0,
    cost: 0,
  };

  if (purchasePrice < 0 || usageQty < 0) return { ...base, error: 'Harga dan jumlah pemakaian tidak boleh negatif.' };
  if (packageSize <= 0) return { ...base, error: 'Isi kemasan harus lebih dari 0.' };

  const usageInPurchaseUnit = convertQuantity(usageQty, line.usageUnit, line.purchaseUnit);
  if (usageInPurchaseUnit === null) {
    return { ...base, error: `Satuan "${line.usageUnit}" tidak dapat dikonversi ke "${line.purchaseUnit}".` };
  }

  const pricePerPurchaseUnit = purchasePrice / packageSize;
  const pricePerUsageUnit = pricePerPurchaseUnit * convertQuantity(1, line.usageUnit, line.purchaseUnit);
  const totalUsageInPurchaseUnit = usageInPurchaseUnit * multiplier;

  return {
    ...base,
    ok: true,
    pricePerPurchaseUnit,
    pricePerUsageUnit,
    totalUsage: usageQty * multiplier,
    totalUsageInPurchaseUnit,
    cost: pricePerPurchaseUnit * totalUsageInPurchaseUnit,
  };
}

/** Total biaya sekumpulan baris + daftar baris yang bermasalah. */
export function sumLineCosts(lines = [], batchYield = 1) {
  const items = (Array.isArray(lines) ? lines : []).map((line) => ({
    id: line.id,
    name: line.name,
    ...calculateLineCost(line, batchYield),
  }));
  return {
    items,
    total: items.reduce((sum, item) => sum + item.cost, 0),
    errors: items.filter((item) => !item.ok).map((item) => ({ id: item.id, name: item.name, error: item.error })),
  };
}

/* ------------------------------------------------------------------ */
/* 2. TENAGA KERJA & OVERHEAD                                          */
/* ------------------------------------------------------------------ */

/** Biaya tenaga kerja per batch sesuai metode (per batch / per unit / jam kerja). */
export function calculateLaborCost(labor = {}, batchYield = 1) {
  switch (labor.method) {
    case 'unit':
      return toNumber(labor.ratePerUnit) * Math.max(0, toNumber(batchYield));
    case 'hourly':
      return toNumber(labor.hours) * toNumber(labor.hourlyRate) * toNumber(labor.workers, 1);
    case 'batch':
    default:
      return toNumber(labor.amountPerBatch);
  }
}

/**
 * Overhead per batch. Setiap item punya metode alokasi sendiri:
 * - batch   : nilai langsung per batch
 * - unit    : nilai × jumlah hasil produksi
 * - percent : persentase dari biaya langsung (bahan + kemasan + tenaga kerja)
 */
export function calculateOverheadCost(items = [], batchYield = 1, directCost = 0) {
  const breakdown = (Array.isArray(items) ? items : []).map((item) => {
    const value = toNumber(item.value);
    let cost = value;
    if (item.method === 'unit') cost = value * Math.max(0, toNumber(batchYield));
    if (item.method === 'percent') cost = (toNumber(directCost) * value) / 100;
    return { id: item.id, name: item.name, method: item.method || 'batch', value, cost };
  });
  return { items: breakdown, total: breakdown.reduce((sum, item) => sum + item.cost, 0) };
}

/* ------------------------------------------------------------------ */
/* 3. TOTAL BIAYA PRODUKSI & HPP                                       */
/* ------------------------------------------------------------------ */

/**
 * Total Biaya Produksi = Bahan + Kemasan + Tenaga Kerja + Overhead.
 * HPP per Unit = Total Biaya Produksi / Jumlah Hasil Produksi (0 bila hasil ≤ 0).
 * includeOverhead = false → overhead dianggap 0. Data overhead di produk tidak diubah,
 * sehingga bisa dipakai lagi bila pengaturan diaktifkan kembali.
 */
export function calculateProductionCost(product = {}, { includeOverhead = true } = {}) {
  const batchYield = toNumber(product.batchYield);
  const materials = sumLineCosts(product.materials, batchYield);
  const packaging = sumLineCosts(product.packaging, batchYield);
  const laborCost = calculateLaborCost(product.labor, batchYield);
  const directCost = materials.total + packaging.total + laborCost;
  const overhead = includeOverhead ? calculateOverheadCost(product.overhead, batchYield, directCost) : { items: [], total: 0 };
  const totalBatchCost = directCost + overhead.total;
  const hasYield = batchYield > 0;

  const composition = {
    materials: materials.total,
    packaging: packaging.total,
    labor: laborCost,
    overhead: overhead.total,
  };
  const compositionPerUnit = Object.fromEntries(
    Object.entries(composition).map(([key, value]) => [key, hasYield ? value / batchYield : 0]),
  );

  const issues = [];
  if (!hasYield) issues.push('Jumlah hasil produksi harus lebih dari 0 agar HPP per unit dapat dihitung.');
  [...materials.errors, ...packaging.errors].forEach((error) => issues.push(`${error.name || 'Baris tanpa nama'}: ${error.error}`));

  return {
    batchYield,
    materials,
    packaging,
    laborCost,
    directCost,
    includeOverhead,
    overhead,
    totalBatchCost,
    hppPerUnit: hasYield ? totalBatchCost / batchYield : 0,
    composition,
    compositionPerUnit,
    issues,
    isValid: issues.length === 0,
  };
}

/* ------------------------------------------------------------------ */
/* 4. HARGA JUAL: MARGIN vs MARKUP                                     */
/* ------------------------------------------------------------------ */

/** Metode A — Target Margin: Harga = HPP / (1 − margin). Null bila margin ≥ 100% atau < 0. */
export function priceFromMargin(hppPerUnit, targetMarginPct) {
  const ratio = percentToRatio(targetMarginPct);
  if (ratio >= 1 || ratio < 0) return null;
  return toNumber(hppPerUnit) / (1 - ratio);
}

/** Metode B — Markup: Harga = HPP × (1 + markup). */
export function priceFromMarkup(hppPerUnit, markupPct) {
  const ratio = percentToRatio(markupPct);
  if (ratio < 0) return null;
  return toNumber(hppPerUnit) * (1 + ratio);
}

/** Margin (%) = (harga − biaya) / harga. Null bila harga ≤ 0. */
export function marginFromPrice(price, cost) {
  const sellingPrice = toNumber(price);
  if (sellingPrice <= 0) return null;
  return ((sellingPrice - toNumber(cost)) / sellingPrice) * 100;
}

/** Markup (%) = (harga − biaya) / biaya. Null bila biaya ≤ 0. */
export function markupFromPrice(price, cost) {
  const unitCost = toNumber(cost);
  if (unitCost <= 0) return null;
  return ((toNumber(price) - unitCost) / unitCost) * 100;
}

/** Pembulatan harga ke kelipatan `step` (up / nearest / down). step ≤ 0 → tanpa pembulatan. */
export function roundPrice(price, step = 0, mode = 'up') {
  const value = toNumber(price);
  const multiple = toNumber(step);
  if (multiple <= 0) return value;
  let quotient = value / multiple;
  const nearestInteger = Math.round(quotient);
  if (Math.abs(quotient - nearestInteger) < 1e-7) quotient = nearestInteger;
  if (mode === 'down') return Math.floor(quotient) * multiple;
  if (mode === 'nearest') return Math.round(quotient) * multiple;
  return Math.ceil(quotient) * multiple;
}

/**
 * Simulasi harga jual sebelum biaya tambahan marketplace.
 * @returns harga rekomendasi, harga dibulatkan, harga final, laba kotor, margin, markup, laba per batch.
 */
export function calculatePricing({
  hppPerUnit = 0,
  method = 'margin',
  targetMarginPct = 0,
  markupPct = 0,
  roundingStep = 0,
  roundingMode = 'up',
  priceMode = 'auto',
  manualPrice = 0,
  batchYield = 0,
} = {}) {
  const hpp = toNumber(hppPerUnit);
  const recommendedPrice = method === 'markup' ? priceFromMarkup(hpp, markupPct) : priceFromMargin(hpp, targetMarginPct);
  const roundedPrice = recommendedPrice === null ? null : roundPrice(recommendedPrice, roundingStep, roundingMode);
  const sellingPrice = priceMode === 'manual' ? toNumber(manualPrice) : (roundedPrice ?? 0);
  const grossProfitPerUnit = sellingPrice - hpp;

  return {
    method,
    priceMode,
    recommendedPrice,
    roundedPrice,
    sellingPrice,
    grossProfitPerUnit,
    grossMarginPct: marginFromPrice(sellingPrice, hpp),
    grossMarkupPct: markupFromPrice(sellingPrice, hpp),
    grossProfitPerBatch: grossProfitPerUnit * Math.max(0, toNumber(batchYield)),
    isValid: priceMode === 'manual' ? sellingPrice > 0 : recommendedPrice !== null,
  };
}

/* ------------------------------------------------------------------ */
/* 5. MARKETPLACE: DISKON & POTONGAN PLATFORM                          */
/* ------------------------------------------------------------------ */

/**
 * Basis perhitungan (konsisten di seluruh aplikasi):
 * 1. Harga setelah diskon = harga normal × (1 − diskon)
 * 2. Potongan % (admin, pembayaran, layanan lain) dihitung dari harga setelah diskon
 * 3. Biaya tetap per unit = biaya tetap per transaksi ÷ rata-rata unit per transaksi
 * 4. Pendapatan bersih = harga setelah diskon − seluruh potongan
 * 5. Profit bersih = pendapatan bersih − HPP
 * 6. Margin bersih = profit bersih ÷ harga setelah diskon
 */
export function calculateMarketplace({
  price = 0,
  hppPerUnit = 0,
  enabled = true,
  adminFeePct = 0,
  paymentFeePct = 0,
  otherFeePct = 0,
  fixedFeePerTransaction = 0,
  unitsPerTransaction = 1,
  discountPct = 0,
} = {}) {
  const normalPrice = toNumber(price);
  const discountRatio = clamp(percentToRatio(discountPct), 0, 1);
  const discountedPrice = normalPrice * (1 - discountRatio);
  const active = Boolean(enabled);
  const adminFee = active ? discountedPrice * percentToRatio(adminFeePct) : 0;
  const paymentFee = active ? discountedPrice * percentToRatio(paymentFeePct) : 0;
  const otherFee = active ? discountedPrice * percentToRatio(otherFeePct) : 0;
  const units = Math.max(1, toNumber(unitsPerTransaction, 1));
  const fixedFeePerUnit = active ? toNumber(fixedFeePerTransaction) / units : 0;
  const platformFees = adminFee + paymentFee + otherFee + fixedFeePerUnit;
  const netRevenue = discountedPrice - platformFees;
  const hpp = toNumber(hppPerUnit);
  const netProfit = netRevenue - hpp;

  return {
    enabled: active,
    normalPrice,
    discountPct: discountRatio * 100,
    discountAmount: normalPrice - discountedPrice,
    discountedPrice,
    adminFee,
    paymentFee,
    otherFee,
    percentageFeePct: active ? toNumber(adminFeePct) + toNumber(paymentFeePct) + toNumber(otherFeePct) : 0,
    fixedFeePerUnit,
    platformFees,
    netRevenue,
    hppPerUnit: hpp,
    netProfit,
    netMarginPct: discountedPrice > 0 ? (netProfit / discountedPrice) * 100 : null,
  };
}

/**
 * Harga normal minimum agar margin bersih (setelah diskon & potongan) = target.
 * Pd = (HPP + biaya tetap per unit) / (1 − potongan% − margin);  Harga = Pd / (1 − diskon)
 * @returns {number|null} null bila tidak mungkin tercapai.
 */
export function priceForTargetNetMargin({
  hppPerUnit = 0,
  targetMarginPct = 0,
  enabled = true,
  adminFeePct = 0,
  paymentFeePct = 0,
  otherFeePct = 0,
  fixedFeePerTransaction = 0,
  unitsPerTransaction = 1,
  discountPct = 0,
} = {}) {
  const feeRatio = enabled ? percentToRatio(adminFeePct) + percentToRatio(paymentFeePct) + percentToRatio(otherFeePct) : 0;
  const fixedPerUnit = enabled ? toNumber(fixedFeePerTransaction) / Math.max(1, toNumber(unitsPerTransaction, 1)) : 0;
  const denominator = 1 - feeRatio - percentToRatio(targetMarginPct);
  const discountRatio = percentToRatio(discountPct);
  if (denominator <= EPSILON || discountRatio >= 1) return null;
  const discountedPrice = (toNumber(hppPerUnit) + fixedPerUnit) / denominator;
  return discountedPrice / (1 - discountRatio);
}

/* ------------------------------------------------------------------ */
/* 6. BREAK-EVEN POINT                                                 */
/* ------------------------------------------------------------------ */

/**
 * BEP Unit = Biaya Tetap / (Harga Jual − Biaya Variabel per Unit) → dibulatkan ke atas.
 * BEP Rupiah = BEP Unit × Harga Jual.
 */
export function calculateBep({ fixedCost = 0, pricePerUnit = 0, variableCostPerUnit = 0 } = {}) {
  const fixed = Math.max(0, toNumber(fixedCost));
  const price = toNumber(pricePerUnit);
  const variable = toNumber(variableCostPerUnit);
  const contributionMargin = price - variable;
  const contributionMarginRatioPct = price > 0 ? (contributionMargin / price) * 100 : null;

  if (price <= 0 || contributionMargin <= 0) {
    return {
      achievable: false,
      reason:
        price <= 0
          ? 'Harga jual harus lebih dari 0.'
          : 'Harga jual tidak lebih besar dari biaya variabel per unit, sehingga BEP tidak dapat dicapai dengan struktur harga tersebut.',
      fixedCost: fixed,
      pricePerUnit: price,
      variableCostPerUnit: variable,
      contributionMargin,
      contributionMarginRatioPct,
      exactUnits: null,
      units: null,
      revenue: null,
    };
  }

  const exactUnits = fixed / contributionMargin;
  const units = ceilSafe(exactUnits);
  return {
    achievable: true,
    reason: null,
    fixedCost: fixed,
    pricePerUnit: price,
    variableCostPerUnit: variable,
    contributionMargin,
    contributionMarginRatioPct,
    exactUnits,
    units,
    revenue: units * price,
  };
}

/** Estimasi waktu mencapai BEP bulanan berdasarkan target penjualan per bulan. */
export function estimateBepTime({ bepUnits, monthlySalesTarget = 0, daysPerMonth = 30 } = {}) {
  if (bepUnits === null || bepUnits === undefined) return null;
  const target = Math.max(0, toNumber(monthlySalesTarget));
  if (target <= 0) {
    return { dailySales: 0, daysToBep: null, withinMonth: false, shortfallUnits: bepUnits, surplusUnits: 0 };
  }
  const dailySales = target / daysPerMonth;
  const daysToBep = bepUnits === 0 ? 0 : ceilSafe(bepUnits / dailySales);
  return {
    dailySales,
    daysToBep,
    withinMonth: daysToBep <= daysPerMonth,
    shortfallUnits: Math.max(0, bepUnits - target),
    surplusUnits: Math.max(0, target - bepUnits),
  };
}

/** Proyeksi laba bulanan = unit terjual × margin kontribusi − biaya tetap. */
export function projectMonthlyProfit({ units = 0, contributionMargin = 0, fixedCost = 0 } = {}) {
  return toNumber(units) * toNumber(contributionMargin) - toNumber(fixedCost);
}

/**
 * Simulasi perubahan BEP saat harga berubah.
 * Biaya variabel ikut berubah sebesar potongan persentase (variableFeePct) atas selisih harga.
 */
export function bepSensitivity({
  fixedCost = 0,
  basePrice = 0,
  baseVariableCost = 0,
  variableFeePct = 0,
  changes = [-20, -10, -5, 0, 5, 10, 20, 30],
} = {}) {
  const price0 = toNumber(basePrice);
  return changes.map((changePct) => {
    const price = price0 * (1 + changePct / 100);
    const variableCost = toNumber(baseVariableCost) + (price - price0) * percentToRatio(variableFeePct);
    return { changePct, price, variableCost, ...calculateBep({ fixedCost, pricePerUnit: price, variableCostPerUnit: variableCost }) };
  });
}

/* ------------------------------------------------------------------ */
/* 7. SKENARIO, TRANSAKSI, BIAYA TETAP                                 */
/* ------------------------------------------------------------------ */

/** Hitung satu skenario harga (memakai aturan marketplace yang sama). */
export function calculateScenario({ hppPerUnit = 0, price = 0, discountPct = 0, monthlyUnits = 0, marketplace = {} } = {}) {
  const result = calculateMarketplace({ ...marketplace, price, hppPerUnit, discountPct });
  const units = Math.max(0, toNumber(monthlyUnits));
  return {
    ...result,
    monthlyUnits: units,
    monthlyGrossSales: result.discountedPrice * units,
    monthlyNetRevenue: result.netRevenue * units,
    monthlyNetProfit: result.netProfit * units,
  };
}

/**
 * Transaksi penjualan aktual.
 * fixedFee = total biaya tetap platform untuk transaksi ini (Rp).
 */
export function calculateTransaction({ quantity = 0, unitPrice = 0, discountPct = 0, feePct = 0, fixedFee = 0, hppPerUnit = 0 } = {}) {
  const qty = Math.max(0, toNumber(quantity));
  const grossSales = qty * toNumber(unitPrice);
  const discountAmount = grossSales * clamp(percentToRatio(discountPct), 0, 1);
  const revenue = grossSales - discountAmount;
  const platformFees = revenue * percentToRatio(feePct) + toNumber(fixedFee);
  const netRevenue = revenue - platformFees;
  const cogs = qty * toNumber(hppPerUnit);
  const netProfit = netRevenue - cogs;
  return {
    quantity: qty,
    grossSales,
    discountAmount,
    revenue,
    platformFees,
    netRevenue,
    cogs,
    grossProfit: revenue - cogs,
    netProfit,
    netMarginPct: revenue > 0 ? (netProfit / revenue) * 100 : null,
  };
}

/** Nilai bulanan dari biaya dengan periode tertentu. */
export function toMonthlyAmount(amount, period = 'monthly') {
  const factor = COST_PERIODS.find((item) => item.value === period)?.monthlyFactor ?? 1;
  return toNumber(amount) * factor;
}

/** Ringkasan biaya tetap aktif. */
export function summarizeFixedCosts(costs = []) {
  const active = (Array.isArray(costs) ? costs : []).filter((cost) => cost.isActive !== false);
  const byCategory = {};
  let totalMonthly = 0;
  active.forEach((cost) => {
    const monthly = toMonthlyAmount(cost.amount, cost.period);
    totalMonthly += monthly;
    const key = cost.categoryId || 'uncategorized';
    byCategory[key] = (byCategory[key] || 0) + monthly;
  });
  return { totalMonthly, totalYearly: totalMonthly * 12, count: active.length, byCategory };
}

/* ------------------------------------------------------------------ */
/* 8. METRIK PRODUK (AGREGAT)                                          */
/* ------------------------------------------------------------------ */

export function getProfitabilityStatus({ sellingPrice, netProfit, netMarginPct }, lowMarginThreshold = 15) {
  if (!(toNumber(sellingPrice) > 0)) return PROFIT_STATUS.UNKNOWN;
  if (toNumber(netProfit) < 0) return PROFIT_STATUS.LOSS;
  if (netMarginPct === null || netMarginPct === undefined || netMarginPct < toNumber(lowMarginThreshold)) return PROFIT_STATUS.THIN;
  return PROFIT_STATUS.HEALTHY;
}

/**
 * Seluruh metrik produk dari data inputnya — dipakai oleh SEMUA halaman.
 * @param {object} product
 * @param {{lowMarginThreshold?: number, includeOverhead?: boolean}} options biasanya objek pengaturan aplikasi
 */
export function computeProductMetrics(product = {}, { lowMarginThreshold = 15, includeOverhead = true } = {}) {
  const production = calculateProductionCost(product, { includeOverhead });
  const pricing = calculatePricing({
    ...(product.pricing || {}),
    hppPerUnit: production.hppPerUnit,
    batchYield: production.batchYield,
  });
  const marketplace = calculateMarketplace({
    ...(product.marketplace || {}),
    price: pricing.sellingPrice,
    hppPerUnit: production.hppPerUnit,
  });
  const monthlyUnits = Math.max(0, toNumber(product.monthlyTargetUnits));
  const estimates = {
    monthlyUnits,
    monthlyGrossSales: marketplace.discountedPrice * monthlyUnits,
    monthlyProductionCost: production.hppPerUnit * monthlyUnits,
    monthlyGrossProfit: (marketplace.discountedPrice - production.hppPerUnit) * monthlyUnits,
    monthlyPlatformFees: marketplace.platformFees * monthlyUnits,
    monthlyNetRevenue: marketplace.netRevenue * monthlyUnits,
    monthlyNetProfit: marketplace.netProfit * monthlyUnits,
  };

  return {
    production,
    pricing,
    marketplace,
    estimates,
    hppPerUnit: production.hppPerUnit,
    sellingPrice: pricing.sellingPrice,
    grossMarginPct: pricing.grossMarginPct,
    netProfitPerUnit: marketplace.netProfit,
    netMarginPct: marketplace.netMarginPct,
    status: getProfitabilityStatus(
      { sellingPrice: pricing.sellingPrice, netProfit: marketplace.netProfit, netMarginPct: marketplace.netMarginPct },
      lowMarginThreshold,
    ),
  };
}
