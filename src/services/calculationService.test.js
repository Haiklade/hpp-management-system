import { describe, expect, it } from 'vitest';
import {
  bepSensitivity,
  calculateBep,
  calculateLaborCost,
  calculateLineCost,
  calculateMarketplace,
  calculateOverheadCost,
  calculatePricing,
  calculateProductionCost,
  calculateScenario,
  calculateTransaction,
  computeProductMetrics,
  estimateBepTime,
  getProfitabilityStatus,
  marginFromPrice,
  markupFromPrice,
  priceForTargetNetMargin,
  priceFromMargin,
  priceFromMarkup,
  projectMonthlyProfit,
  roundPrice,
  safeDivide,
  summarizeFixedCosts,
  toMonthlyAmount,
} from './calculationService.js';

/** Produk contoh "Brownies" — angka dihitung manual di komentar. */
const brownies = {
  batchYield: 20,
  materials: [
    { id: 'm1', name: 'Tepung', purchasePrice: 13500, packageSize: 1, purchaseUnit: 'kg', usageQty: 150, usageUnit: 'g' }, // 2.025
    { id: 'm2', name: 'Gula', purchasePrice: 18000, packageSize: 1, purchaseUnit: 'kg', usageQty: 250, usageUnit: 'g' }, // 4.500
    { id: 'm3', name: 'Telur', purchasePrice: 58000, packageSize: 30, purchaseUnit: 'butir', usageQty: 4, usageUnit: 'butir' }, // 7.733,33
    { id: 'm4', name: 'Margarin', purchasePrice: 32000, packageSize: 1, purchaseUnit: 'kg', usageQty: 200, usageUnit: 'g' }, // 6.400
    { id: 'm5', name: 'Cokelat', purchasePrice: 72000, packageSize: 1, purchaseUnit: 'kg', usageQty: 200, usageUnit: 'g' }, // 14.400
    { id: 'm6', name: 'Minyak', purchasePrice: 38000, packageSize: 2, purchaseUnit: 'l', usageQty: 50, usageUnit: 'ml' }, // 950
  ],
  packaging: [
    { id: 'p1', name: 'Plastik', purchasePrice: 15000, packageSize: 100, purchaseUnit: 'pcs', usageQty: 1, usageUnit: 'pcs', basis: 'unit' }, // 3.000
    { id: 'p2', name: 'Stiker', purchasePrice: 25000, packageSize: 100, purchaseUnit: 'pcs', usageQty: 1, usageUnit: 'pcs', basis: 'unit' }, // 5.000
  ],
  labor: { method: 'batch', amountPerBatch: 25000 },
  overhead: [
    { id: 'o1', name: 'Gas', method: 'batch', value: 5000 },
    { id: 'o2', name: 'Listrik', method: 'batch', value: 2000 },
    { id: 'o3', name: 'Penyusutan', method: 'batch', value: 1500 },
  ],
  pricing: { method: 'margin', targetMarginPct: 45, roundingStep: 500, roundingMode: 'up', priceMode: 'auto' },
  marketplace: { enabled: false, discountPct: 0 },
  monthlyTargetUnits: 400,
};

describe('safeDivide', () => {
  it('mengembalikan fallback saat pembagi nol', () => {
    expect(safeDivide(10, 0)).toBe(0);
    expect(safeDivide(10, 0, null)).toBeNull();
    expect(safeDivide(10, 4)).toBe(2.5);
  });
});

describe('calculateLineCost — biaya bahan & konversi satuan', () => {
  it('menghitung harga per satuan pemakaian dan biaya bahan (kg → gram)', () => {
    const result = calculateLineCost({ purchasePrice: 13500, packageSize: 1, purchaseUnit: 'kg', usageQty: 150, usageUnit: 'g' });
    expect(result.ok).toBe(true);
    expect(result.pricePerUsageUnit).toBeCloseTo(13.5, 6);
    expect(result.cost).toBeCloseTo(2025, 6);
  });

  it('mengonversi liter → ml', () => {
    const result = calculateLineCost({ purchasePrice: 38000, packageSize: 2, purchaseUnit: 'l', usageQty: 50, usageUnit: 'ml' });
    expect(result.cost).toBeCloseTo(950, 6);
    expect(result.pricePerUsageUnit).toBeCloseTo(19, 6);
  });

  it('mengonversi lusin → pcs', () => {
    const result = calculateLineCost({ purchasePrice: 24000, packageSize: 1, purchaseUnit: 'lusin', usageQty: 3, usageUnit: 'pcs' });
    expect(result.cost).toBeCloseTo(6000, 6);
  });

  it('menolak satuan yang tidak kompatibel tanpa konversi otomatis', () => {
    const result = calculateLineCost({ purchasePrice: 10000, packageSize: 1, purchaseUnit: 'kg', usageQty: 100, usageUnit: 'ml' });
    expect(result.ok).toBe(false);
    expect(result.cost).toBe(0);
    expect(result.error).toMatch(/tidak dapat dikonversi/);
  });

  it('menolak isi kemasan nol (mencegah pembagian dengan nol)', () => {
    const result = calculateLineCost({ purchasePrice: 10000, packageSize: 0, purchaseUnit: 'kg', usageQty: 1, usageUnit: 'kg' });
    expect(result.ok).toBe(false);
    expect(result.cost).toBe(0);
  });

  it('menolak angka negatif', () => {
    const result = calculateLineCost({ purchasePrice: -1, packageSize: 1, purchaseUnit: 'kg', usageQty: 1, usageUnit: 'kg' });
    expect(result.ok).toBe(false);
  });

  it('mengalikan pemakaian per unit dengan jumlah hasil produksi', () => {
    const result = calculateLineCost(
      { purchasePrice: 15000, packageSize: 100, purchaseUnit: 'pcs', usageQty: 1, usageUnit: 'pcs', basis: 'unit' },
      20,
    );
    expect(result.cost).toBeCloseTo(3000, 6);
    expect(result.totalUsage).toBe(20);
  });
});

describe('calculateLaborCost', () => {
  it('per batch', () => {
    expect(calculateLaborCost({ method: 'batch', amountPerBatch: 25000 }, 20)).toBe(25000);
  });
  it('per unit dikali hasil produksi', () => {
    expect(calculateLaborCost({ method: 'unit', ratePerUnit: 1000 }, 12)).toBe(12000);
  });
  it('berdasarkan jam kerja × upah × jumlah pekerja', () => {
    expect(calculateLaborCost({ method: 'hourly', hours: 3, hourlyRate: 15000, workers: 2 }, 10)).toBe(90000);
  });
});

describe('calculateOverheadCost', () => {
  it('menggabungkan metode per batch, per unit, dan persentase biaya langsung', () => {
    const result = calculateOverheadCost(
      [
        { id: 'a', method: 'batch', value: 5000 },
        { id: 'b', method: 'unit', value: 100 },
        { id: 'c', method: 'percent', value: 3 },
      ],
      20,
      100000,
    );
    expect(result.items.map((item) => item.cost)).toEqual([5000, 2000, 3000]);
    expect(result.total).toBe(10000);
  });
});

describe('calculateProductionCost — total biaya & HPP per unit', () => {
  it('menghitung HPP brownies sesuai perhitungan manual', () => {
    const result = calculateProductionCost(brownies);
    expect(result.materials.total).toBeCloseTo(36008.3333, 3);
    expect(result.packaging.total).toBeCloseTo(8000, 6);
    expect(result.laborCost).toBe(25000);
    expect(result.overhead.total).toBe(8500);
    expect(result.totalBatchCost).toBeCloseTo(77508.3333, 3);
    expect(result.hppPerUnit).toBeCloseTo(3875.4167, 3);
    expect(result.isValid).toBe(true);
  });

  it('includeOverhead: false → overhead diabaikan (data overhead tetap ada di produk)', () => {
    const result = calculateProductionCost(brownies, { includeOverhead: false });
    expect(result.includeOverhead).toBe(false);
    expect(result.overhead).toEqual({ items: [], total: 0 });
    expect(result.composition.overhead).toBe(0);
    expect(result.totalBatchCost).toBeCloseTo(77508.3333 - 8500, 3);
    expect(result.hppPerUnit).toBeCloseTo((77508.3333 - 8500) / 20, 3);
    expect(brownies.overhead).toHaveLength(3);
    expect(calculateProductionCost(brownies).includeOverhead).toBe(true);
  });

  it('computeProductMetrics meneruskan includeOverhead dari pengaturan', () => {
    const withOverhead = computeProductMetrics(brownies, { includeOverhead: true });
    const withoutOverhead = computeProductMetrics(brownies, { includeOverhead: false });
    expect(withOverhead.hppPerUnit - withoutOverhead.hppPerUnit).toBeCloseTo(8500 / 20, 6);
  });

  it('tidak membagi dengan nol saat jumlah hasil produksi = 0', () => {
    const result = calculateProductionCost({ ...brownies, batchYield: 0 });
    expect(result.hppPerUnit).toBe(0);
    expect(Number.isFinite(result.hppPerUnit)).toBe(true);
    expect(result.isValid).toBe(false);
    expect(result.issues.join(' ')).toMatch(/hasil produksi/);
  });

  it('komposisi per unit berjumlah sama dengan HPP per unit', () => {
    const result = calculateProductionCost(brownies);
    const sum = Object.values(result.compositionPerUnit).reduce((total, value) => total + value, 0);
    expect(sum).toBeCloseTo(result.hppPerUnit, 6);
  });
});

describe('harga jual: margin vs markup', () => {
  it('Metode A — target margin: HPP / (1 − margin)', () => {
    expect(priceFromMargin(6000, 40)).toBeCloseTo(10000, 6);
  });
  it('margin ≥ 100% tidak valid', () => {
    expect(priceFromMargin(6000, 100)).toBeNull();
    expect(priceFromMargin(6000, 120)).toBeNull();
  });
  it('Metode B — markup: HPP × (1 + markup)', () => {
    expect(priceFromMarkup(6000, 40)).toBeCloseTo(8400, 6);
  });
  it('margin dan markup dihitung dengan basis berbeda', () => {
    expect(marginFromPrice(10000, 6000)).toBeCloseTo(40, 6);
    expect(markupFromPrice(10000, 6000)).toBeCloseTo(66.6667, 3);
    expect(marginFromPrice(0, 6000)).toBeNull();
    expect(markupFromPrice(10000, 0)).toBeNull();
  });
});

describe('roundPrice', () => {
  it('membulatkan ke atas, terdekat, dan ke bawah', () => {
    expect(roundPrice(7046.2, 500, 'up')).toBe(7500);
    expect(roundPrice(7046.2, 500, 'nearest')).toBe(7000);
    expect(roundPrice(7046.2, 500, 'down')).toBe(7000);
  });
  it('tidak menaikkan harga yang sudah tepat kelipatan (galat floating point)', () => {
    expect(roundPrice(3900 / 0.6, 500, 'up')).toBe(6500);
  });
  it('tanpa pembulatan mengembalikan harga apa adanya', () => {
    expect(roundPrice(7046.2, 0, 'up')).toBe(7046.2);
  });
});

describe('calculatePricing', () => {
  it('menghasilkan harga rekomendasi, dibulatkan, laba, margin, markup, dan laba per batch', () => {
    const result = calculatePricing({ hppPerUnit: 6000, method: 'margin', targetMarginPct: 40, roundingStep: 500, roundingMode: 'up', batchYield: 10 });
    expect(result.recommendedPrice).toBeCloseTo(10000, 6);
    expect(result.roundedPrice).toBe(10000);
    expect(result.sellingPrice).toBe(10000);
    expect(result.grossProfitPerUnit).toBeCloseTo(4000, 6);
    expect(result.grossMarginPct).toBeCloseTo(40, 6);
    expect(result.grossMarkupPct).toBeCloseTo(66.6667, 3);
    expect(result.grossProfitPerBatch).toBeCloseTo(40000, 6);
  });
  it('mode harga manual memakai harga yang diinput', () => {
    const result = calculatePricing({ hppPerUnit: 6000, method: 'margin', targetMarginPct: 40, priceMode: 'manual', manualPrice: 9000 });
    expect(result.sellingPrice).toBe(9000);
    expect(result.grossMarginPct).toBeCloseTo(33.3333, 3);
  });
});

describe('calculateMarketplace — diskon & potongan platform', () => {
  it('menghitung harga setelah diskon, potongan, pendapatan bersih, profit, dan margin bersih', () => {
    const result = calculateMarketplace({
      price: 20000,
      hppPerUnit: 9500,
      enabled: true,
      adminFeePct: 20,
      paymentFeePct: 0,
      otherFeePct: 0,
      fixedFeePerTransaction: 0,
      unitsPerTransaction: 1,
      discountPct: 10,
    });
    expect(result.discountedPrice).toBeCloseTo(18000, 6);
    expect(result.discountAmount).toBeCloseTo(2000, 6);
    expect(result.platformFees).toBeCloseTo(3600, 6);
    expect(result.netRevenue).toBeCloseTo(14400, 6);
    expect(result.netProfit).toBeCloseTo(4900, 6);
    expect(result.netMarginPct).toBeCloseTo(27.2222, 3);
  });

  it('membagi biaya tetap per transaksi dengan jumlah unit per transaksi', () => {
    const result = calculateMarketplace({
      price: 10000,
      hppPerUnit: 5000,
      enabled: true,
      adminFeePct: 5,
      paymentFeePct: 2,
      otherFeePct: 1,
      fixedFeePerTransaction: 1250,
      unitsPerTransaction: 2,
    });
    expect(result.adminFee).toBeCloseTo(500, 6);
    expect(result.paymentFee).toBeCloseTo(200, 6);
    expect(result.otherFee).toBeCloseTo(100, 6);
    expect(result.fixedFeePerUnit).toBeCloseTo(625, 6);
    expect(result.platformFees).toBeCloseTo(1425, 6);
    expect(result.netProfit).toBeCloseTo(3575, 6);
  });

  it('saat marketplace nonaktif hanya diskon yang berlaku', () => {
    const result = calculateMarketplace({ price: 10000, hppPerUnit: 5000, enabled: false, adminFeePct: 10, discountPct: 10 });
    expect(result.platformFees).toBe(0);
    expect(result.netRevenue).toBeCloseTo(9000, 6);
  });

  it('margin bersih null saat harga 0 (tidak membagi nol)', () => {
    expect(calculateMarketplace({ price: 0, hppPerUnit: 100 }).netMarginPct).toBeNull();
  });
});

describe('priceForTargetNetMargin', () => {
  it('mencari harga agar margin bersih setelah potongan sesuai target', () => {
    const config = { enabled: true, adminFeePct: 8, paymentFeePct: 2, otherFeePct: 0, fixedFeePerTransaction: 1000, unitsPerTransaction: 1, discountPct: 10 };
    const price = priceForTargetNetMargin({ hppPerUnit: 6000, targetMarginPct: 30, ...config });
    const check = calculateMarketplace({ price, hppPerUnit: 6000, ...config });
    expect(check.netMarginPct).toBeCloseTo(30, 6);
  });
  it('null bila target + potongan ≥ 100%', () => {
    expect(priceForTargetNetMargin({ hppPerUnit: 6000, targetMarginPct: 80, enabled: true, adminFeePct: 25 })).toBeNull();
  });
});

describe('BEP', () => {
  it('BEP unit dibulatkan ke atas dan BEP rupiah = unit × harga', () => {
    const result = calculateBep({ fixedCost: 5249000, pricePerUnit: 7500, variableCostPerUnit: 3875.42 });
    expect(result.achievable).toBe(true);
    expect(result.contributionMargin).toBeCloseTo(3624.58, 6);
    expect(result.units).toBe(1449);
    expect(result.revenue).toBe(1449 * 7500);
  });
  it('tidak menambah 1 unit saat pembagian tepat', () => {
    expect(calculateBep({ fixedCost: 1000, pricePerUnit: 30, variableCostPerUnit: 20 }).units).toBe(100);
  });
  it('memberi peringatan saat harga ≤ biaya variabel', () => {
    const result = calculateBep({ fixedCost: 1000, pricePerUnit: 5000, variableCostPerUnit: 5000 });
    expect(result.achievable).toBe(false);
    expect(result.units).toBeNull();
    expect(result.reason).toMatch(/tidak dapat dicapai/);
  });
  it('estimasi waktu mencapai BEP dari target penjualan bulanan', () => {
    const time = estimateBepTime({ bepUnits: 1449, monthlySalesTarget: 1500 });
    expect(time.dailySales).toBe(50);
    expect(time.daysToBep).toBe(29);
    expect(time.withinMonth).toBe(true);
    expect(estimateBepTime({ bepUnits: 100, monthlySalesTarget: 0 }).daysToBep).toBeNull();
  });
  it('proyeksi laba bulanan = unit × margin kontribusi − biaya tetap', () => {
    expect(projectMonthlyProfit({ units: 200, contributionMargin: 10, fixedCost: 1000 })).toBe(1000);
  });
  it('simulasi BEP saat harga berubah memperhitungkan potongan persentase', () => {
    const rows = bepSensitivity({ fixedCost: 1000, basePrice: 100, baseVariableCost: 60, variableFeePct: 10, changes: [-50, 0, 20] });
    expect(rows[1].units).toBe(25);
    expect(rows[0].achievable).toBe(false);
    expect(rows[2].price).toBeCloseTo(120, 6);
    expect(rows[2].variableCost).toBeCloseTo(62, 6);
    expect(rows[2].units).toBe(18);
  });
});

describe('skenario & transaksi', () => {
  it('skenario menghitung profit bulanan dari unit per bulan', () => {
    const result = calculateScenario({ hppPerUnit: 6000, price: 10000, discountPct: 10, monthlyUnits: 100, marketplace: { enabled: false } });
    expect(result.netProfit).toBeCloseTo(3000, 6);
    expect(result.monthlyNetProfit).toBeCloseTo(300000, 6);
    expect(result.monthlyNetRevenue).toBeCloseTo(900000, 6);
  });
  it('transaksi aktual menghitung pendapatan, potongan, HPP, dan laba', () => {
    const result = calculateTransaction({ quantity: 10, unitPrice: 20000, discountPct: 10, feePct: 20, fixedFee: 0, hppPerUnit: 9550 });
    expect(result.revenue).toBeCloseTo(180000, 6);
    expect(result.platformFees).toBeCloseTo(36000, 6);
    expect(result.netRevenue).toBeCloseTo(144000, 6);
    expect(result.cogs).toBeCloseTo(95500, 6);
    expect(result.netProfit).toBeCloseTo(48500, 6);
  });
});

describe('biaya tetap', () => {
  it('mengonversi periode ke nilai bulanan', () => {
    expect(toMonthlyAmount(6000000, 'yearly')).toBeCloseTo(500000, 6);
    expect(toMonthlyAmount(100000, 'weekly')).toBeCloseTo(433333.3333, 3);
    expect(toMonthlyAmount(10000, 'daily')).toBeCloseTo(304166.6667, 3);
    expect(toMonthlyAmount(1500000, 'monthly')).toBe(1500000);
  });
  it('mengabaikan biaya nonaktif dalam ringkasan', () => {
    const summary = summarizeFixedCosts([
      { amount: 1000000, period: 'monthly', isActive: true, categoryId: 'a' },
      { amount: 1200000, period: 'yearly', isActive: true, categoryId: 'b' },
      { amount: 999999, period: 'monthly', isActive: false, categoryId: 'a' },
    ]);
    expect(summary.totalMonthly).toBeCloseTo(1100000, 6);
    expect(summary.count).toBe(2);
    expect(summary.byCategory.a).toBeCloseTo(1000000, 6);
  });
});

describe('status profitabilitas & metrik produk', () => {
  it('mengklasifikasikan rugi, tipis, sehat', () => {
    expect(getProfitabilityStatus({ sellingPrice: 100, netProfit: -1, netMarginPct: -1 }, 15)).toBe('loss');
    expect(getProfitabilityStatus({ sellingPrice: 100, netProfit: 10, netMarginPct: 10 }, 15)).toBe('thin');
    expect(getProfitabilityStatus({ sellingPrice: 100, netProfit: 30, netMarginPct: 30 }, 15)).toBe('healthy');
    expect(getProfitabilityStatus({ sellingPrice: 0, netProfit: 0, netMarginPct: null }, 15)).toBe('unknown');
  });

  it('computeProductMetrics konsisten dengan fungsi penyusunnya', () => {
    const metrics = computeProductMetrics(brownies, { lowMarginThreshold: 15 });
    expect(metrics.hppPerUnit).toBeCloseTo(3875.4167, 3);
    expect(metrics.pricing.recommendedPrice).toBeCloseTo(7046.21, 2);
    expect(metrics.sellingPrice).toBe(7500);
    expect(metrics.netProfitPerUnit).toBeCloseTo(7500 - 3875.4167, 3);
    expect(metrics.estimates.monthlyNetProfit).toBeCloseTo((7500 - 3875.4167) * 400, 1);
    expect(metrics.status).toBe('healthy');
  });
});
