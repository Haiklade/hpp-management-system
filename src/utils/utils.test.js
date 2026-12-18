import { describe, expect, it } from 'vitest';
import { formatPercent, formatRupiah, parseLocaleNumber, formatInputNumber } from './currency.js';
import { areUnitsCompatible, convertQuantity, getCompatibleUnits } from './unitConversion.js';
import { generateDuplicateSku, generateSku } from './sku.js';
import { sanitizeText, validateProduct, validateLineItem } from './validation.js';
import { daysInRange, getPeriodRange, isWithinRange } from './date.js';

const normalizeSpaces = (text) => text.replace(/\s/g, ' ');

describe('format Rupiah (Intl id-ID)', () => {
  it('memformat "Rp 1.250.000"', () => {
    expect(normalizeSpaces(formatRupiah(1250000))).toBe('Rp 1.250.000');
  });
  it('tidak menampilkan "-Rp 0" untuk nilai mendekati nol', () => {
    expect(normalizeSpaces(formatRupiah(-0.2))).toBe('Rp 0');
  });
  it('mode presisi menampilkan desimal', () => {
    expect(normalizeSpaces(formatRupiah(13.5, { precise: true }))).toBe('Rp 13,5');
  });
  it('nilai tidak valid memakai fallback', () => {
    expect(formatRupiah(null)).toBe('—');
    expect(formatRupiah(Number.NaN)).toBe('—');
  });
  it('format persen memakai koma desimal', () => {
    expect(formatPercent(35.55, { digits: 1 })).toBe('35,6%');
  });
});

describe('parseLocaleNumber', () => {
  it.each([
    ['1.250.000', 1250000],
    ['12,5', 12.5],
    ['1.250,75', 1250.75],
    ['12.5', 12.5],
    ['0.75', 0.75],
    ['1,250.50', 1250.5],
    ['Rp 15.000', 15000],
    ['40%', 40],
    ['-5', -5],
  ])('"%s" → %s', (input, expected) => {
    expect(parseLocaleNumber(input)).toBeCloseTo(expected, 6);
  });
  it('kosong → null, tidak valid → NaN', () => {
    expect(parseLocaleNumber('')).toBeNull();
    expect(Number.isNaN(parseLocaleNumber('abc'))).toBe(true);
    expect(Number.isNaN(parseLocaleNumber('1,2,3'))).toBe(true);
  });
  it('format input bisa di-parse ulang tanpa perubahan nilai', () => {
    [1250000, 12.5, 0.75, 1000, 3875.42].forEach((value) => {
      expect(parseLocaleNumber(formatInputNumber(value))).toBeCloseTo(value, 6);
    });
  });
});

describe('konversi satuan', () => {
  it('1 kg = 1.000 gram, 1 liter = 1.000 ml, 1 lusin = 12 pcs', () => {
    expect(convertQuantity(1, 'kg', 'g')).toBe(1000);
    expect(convertQuantity(1, 'l', 'ml')).toBe(1000);
    expect(convertQuantity(1, 'lusin', 'pcs')).toBe(12);
  });
  it('tidak mengonversi satuan yang tidak kompatibel', () => {
    expect(convertQuantity(1, 'kg', 'ml')).toBeNull();
    expect(areUnitsCompatible('pack', 'pcs')).toBe(false);
    expect(areUnitsCompatible('box', 'box')).toBe(true);
  });
  it('mengenali alias satuan', () => {
    expect(convertQuantity(2, 'liter', 'ml')).toBe(2000);
    expect(convertQuantity(500, 'gram', 'kg')).toBe(0.5);
  });
  it('daftar satuan kompatibel hanya dari grup yang sama', () => {
    expect(getCompatibleUnits('kg')).toEqual(expect.arrayContaining(['g', 'kg', 'mg', 'ons']));
    expect(getCompatibleUnits('kg')).not.toContain('ml');
  });
});

describe('SKU', () => {
  it('membuat SKU berurutan per kategori', () => {
    expect(generateSku('Bakery', ['BAK-001', 'BAK-004', 'MIN-001'])).toBe('BAK-005');
    expect(generateSku('', [])).toBe('PRD-001');
  });
  it('SKU duplikasi tidak bentrok', () => {
    expect(generateDuplicateSku('BAK-001', ['BAK-001'])).toBe('BAK-001-COPY');
    expect(generateDuplicateSku('BAK-001', ['BAK-001', 'BAK-001-COPY'])).toBe('BAK-001-COPY-2');
    expect(generateDuplicateSku('BAK-001-COPY', ['BAK-001', 'BAK-001-COPY'])).toBe('BAK-001-COPY-2');
  });
});

describe('validasi', () => {
  it('sanitasi teks menghapus karakter kontrol dan tag', () => {
    expect(sanitizeText('  <b>Brownies</b>\u0007  ')).toBe('bBrownies/b');
  });

  const baseProduct = {
    id: 'p1',
    name: 'Produk',
    batchYield: 10,
    monthlyTargetUnits: 0,
    materials: [],
    packaging: [],
    labor: { method: 'batch', amountPerBatch: 0 },
    overhead: [],
    pricing: { method: 'margin', targetMarginPct: 40, priceMode: 'auto' },
    marketplace: { enabled: false, discountPct: 0 },
  };

  it('produk valid lolos validasi', () => {
    expect(validateProduct(baseProduct).isValid).toBe(true);
  });
  it('nama wajib, hasil produksi > 0, margin < 100%, diskon ≤ 100%', () => {
    const { errors } = validateProduct({
      ...baseProduct,
      name: ' ',
      batchYield: 0,
      pricing: { method: 'margin', targetMarginPct: 100 },
      marketplace: { enabled: false, discountPct: 120 },
    });
    expect(errors.name).toBeDefined();
    expect(errors.batchYield).toBeDefined();
    expect(errors['pricing.targetMarginPct']).toBeDefined();
    expect(errors['marketplace.discountPct']).toBeDefined();
  });
  it('SKU tidak boleh sama dengan produk lain', () => {
    const { errors } = validateProduct({ ...baseProduct, sku: 'bak-001' }, { existingProducts: [{ id: 'p2', sku: 'BAK-001' }] });
    expect(errors.sku).toMatch(/sudah dipakai/);
  });
  it('baris bahan dengan angka negatif / isi nol / satuan salah ditolak', () => {
    const errors = validateLineItem({ name: 'X', purchasePrice: -1, packageSize: 0, usageQty: 1, purchaseUnit: 'kg', usageUnit: 'ml' });
    expect(errors.purchasePrice).toBeDefined();
    expect(errors.packageSize).toBeDefined();
    expect(errors.usageUnit).toMatch(/tidak kompatibel/);
  });
});

describe('rentang periode', () => {
  const now = new Date(2026, 11, 19, 10, 0, 0); // Sabtu, 19 Des 2026
  it('minggu dimulai Senin', () => {
    const range = getPeriodRange('week', {}, now);
    expect(range.start.getDate()).toBe(14);
    expect(daysInRange(range)).toBe(7);
  });
  it('bulan ini berisi 31 hari di Desember', () => {
    expect(daysInRange(getPeriodRange('month', {}, now))).toBe(31);
  });
  it('rentang khusus inklusif', () => {
    const range = getPeriodRange('custom', { start: '2026-12-01', end: '2026-12-10' }, now);
    expect(isWithinRange('2026-12-10', range)).toBe(true);
    expect(isWithinRange('2026-12-11', range)).toBe(false);
    expect(getPeriodRange('custom', { start: '2026-12-10', end: '2026-12-01' }, now)).toBeNull();
  });
});
