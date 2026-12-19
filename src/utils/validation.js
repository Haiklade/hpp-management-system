/**
 * Validasi & sanitasi input. Semua fungsi validator mengembalikan
 * pesan error (string) atau null bila valid.
 */
import { areUnitsCompatible, getUnit } from './unitConversion.js';

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Sanitasi teks: hapus karakter kontrol & tanda kurung sudut, trim, batasi panjang.
 * React sudah meng-escape output; sanitasi ini menjaga data tetap bersih saat diekspor/di-backup.
 */
export function sanitizeText(value, { maxLength = 120, multiline = false } = {}) {
  if (value === null || value === undefined) return '';
  let text = String(value).replace(CONTROL_CHARS, '').replace(/[<>]/g, '');
  text = multiline ? text.replace(/\r\n/g, '\n') : text.replace(/\s+/g, ' ');
  return text.trim().slice(0, maxLength);
}

export function isValidNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

export function validateRequired(value, label) {
  return String(value ?? '').trim() === '' ? `${label} wajib diisi.` : null;
}

export function validateNonNegative(value, label) {
  if (!isValidNumber(value)) return `${label} harus berupa angka yang valid.`;
  if (value < 0) return `${label} tidak boleh negatif.`;
  return null;
}

export function validatePositive(value, label) {
  if (!isValidNumber(value)) return `${label} harus berupa angka yang valid.`;
  if (value <= 0) return `${label} harus lebih dari 0.`;
  return null;
}

/**
 * Validasi persentase.
 * @param {{max?: number, inclusiveMax?: boolean}} options
 */
export function validatePercent(value, label, { max = 100, inclusiveMax = true } = {}) {
  const base = validateNonNegative(value, label);
  if (base) return base;
  if (inclusiveMax ? value > max : value >= max) {
    return inclusiveMax ? `${label} tidak boleh lebih dari ${max}%.` : `${label} harus kurang dari ${max}%.`;
  }
  return null;
}

/** Validasi satu baris bahan/kemasan. */
export function validateLineItem(line) {
  const errors = {};
  const nameError = validateRequired(line.name, 'Nama');
  if (nameError) errors.name = nameError;
  const priceError = validateNonNegative(line.purchasePrice, 'Harga beli');
  if (priceError) errors.purchasePrice = priceError;
  const sizeError = validatePositive(line.packageSize, 'Isi kemasan');
  if (sizeError) errors.packageSize = sizeError;
  const usageError = validateNonNegative(line.usageQty, 'Jumlah pemakaian');
  if (usageError) errors.usageQty = usageError;
  if (!getUnit(line.purchaseUnit)) errors.purchaseUnit = 'Satuan pembelian tidak dikenal.';
  if (!getUnit(line.usageUnit)) errors.usageUnit = 'Satuan pemakaian tidak dikenal.';
  if (!errors.purchaseUnit && !errors.usageUnit && !areUnitsCompatible(line.usageUnit, line.purchaseUnit)) {
    errors.usageUnit = 'Satuan pemakaian tidak kompatibel dengan satuan pembelian.';
  }
  return errors;
}

/**
 * Validasi produk sebelum disimpan.
 * includeOverhead = false → baris overhead tidak divalidasi (bagiannya disembunyikan dan tidak dihitung),
 * agar kesalahan di kolom yang tidak terlihat tidak menghalangi penyimpanan.
 * @returns {{isValid: boolean, errors: Record<string, string>}}
 */
export function validateProduct(product, { existingProducts = [], includeOverhead = true } = {}) {
  const errors = {};
  const add = (key, message) => {
    if (message) errors[key] = message;
  };

  add('name', validateRequired(product.name, 'Nama produk'));
  add('batchYield', validatePositive(product.batchYield, 'Jumlah hasil produksi'));
  add('monthlyTargetUnits', validateNonNegative(product.monthlyTargetUnits ?? 0, 'Target penjualan bulanan'));

  const sku = String(product.sku ?? '').trim();
  if (sku) {
    const duplicate = existingProducts.some(
      (item) => item.id !== product.id && String(item.sku ?? '').trim().toLowerCase() === sku.toLowerCase(),
    );
    if (duplicate) errors.sku = `SKU "${sku}" sudah dipakai produk lain.`;
  }

  ['materials', 'packaging'].forEach((group) => {
    (product[group] || []).forEach((line) => {
      const lineErrors = validateLineItem(line);
      const first = Object.values(lineErrors)[0];
      if (first) errors[`${group}.${line.id}`] = `${line.name || 'Baris tanpa nama'}: ${first}`;
    });
  });

  const labor = product.labor || {};
  if (labor.method === 'unit') add('labor', validateNonNegative(labor.ratePerUnit, 'Biaya tenaga kerja per unit'));
  else if (labor.method === 'hourly') {
    add('labor', validateNonNegative(labor.hours, 'Jam kerja') || validateNonNegative(labor.hourlyRate, 'Upah per jam') || validateNonNegative(labor.workers, 'Jumlah pekerja'));
  } else add('labor', validateNonNegative(labor.amountPerBatch, 'Biaya tenaga kerja per batch'));

  (includeOverhead ? product.overhead || [] : []).forEach((item) => {
    const message =
      item.method === 'percent'
        ? validatePercent(item.value, `Overhead "${item.name || 'tanpa nama'}"`, { max: 1000 })
        : validateNonNegative(item.value, `Overhead "${item.name || 'tanpa nama'}"`);
    add(`overhead.${item.id}`, message);
  });

  const pricing = product.pricing || {};
  if (pricing.method === 'markup') add('pricing.markupPct', validateNonNegative(pricing.markupPct, 'Markup'));
  else add('pricing.targetMarginPct', validatePercent(pricing.targetMarginPct, 'Target margin', { max: 100, inclusiveMax: false }));
  if (pricing.priceMode === 'manual') add('pricing.manualPrice', validatePositive(pricing.manualPrice, 'Harga jual manual'));

  const marketplace = product.marketplace || {};
  add('marketplace.discountPct', validatePercent(marketplace.discountPct ?? 0, 'Diskon promo'));
  if (marketplace.enabled) {
    add('marketplace.adminFeePct', validatePercent(marketplace.adminFeePct, 'Biaya admin'));
    add('marketplace.paymentFeePct', validatePercent(marketplace.paymentFeePct, 'Biaya pembayaran'));
    add('marketplace.otherFeePct', validatePercent(marketplace.otherFeePct, 'Biaya layanan lain'));
    add('marketplace.fixedFeePerTransaction', validateNonNegative(marketplace.fixedFeePerTransaction, 'Biaya tetap per transaksi'));
    add('marketplace.unitsPerTransaction', validatePositive(marketplace.unitsPerTransaction, 'Unit per transaksi'));
    const totalFee = (marketplace.adminFeePct || 0) + (marketplace.paymentFeePct || 0) + (marketplace.otherFeePct || 0);
    if (totalFee >= 100) errors['marketplace.total'] = 'Total persentase potongan marketplace harus kurang dari 100%.';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateIngredient(ingredient) {
  const errors = {};
  const nameError = validateRequired(ingredient.name, 'Nama bahan');
  if (nameError) errors.name = nameError;
  const priceError = validateNonNegative(ingredient.purchasePrice, 'Harga beli');
  if (priceError) errors.purchasePrice = priceError;
  const sizeError = validatePositive(ingredient.packageSize, 'Isi kemasan');
  if (sizeError) errors.packageSize = sizeError;
  if (!getUnit(ingredient.unit)) errors.unit = 'Pilih satuan yang valid.';
  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateFixedCost(cost) {
  const errors = {};
  const nameError = validateRequired(cost.name, 'Nama biaya');
  if (nameError) errors.name = nameError;
  const amountError = validateNonNegative(cost.amount, 'Nominal');
  if (amountError) errors.amount = amountError;
  if (!['daily', 'weekly', 'monthly', 'yearly'].includes(cost.period)) errors.period = 'Pilih periode biaya.';
  if (!cost.date) errors.date = 'Tanggal wajib diisi.';
  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateTransaction(transaction) {
  const errors = {};
  if (!transaction.productId) errors.productId = 'Pilih produk.';
  if (!transaction.date) errors.date = 'Tanggal wajib diisi.';
  const quantityError = validatePositive(transaction.quantity, 'Jumlah terjual');
  if (quantityError) errors.quantity = quantityError;
  const priceError = validateNonNegative(transaction.unitPrice, 'Harga jual per unit');
  if (priceError) errors.unitPrice = priceError;
  const discountError = validatePercent(transaction.discountPct ?? 0, 'Diskon');
  if (discountError) errors.discountPct = discountError;
  const feeError = validatePercent(transaction.feePct ?? 0, 'Potongan platform', { max: 100, inclusiveMax: false });
  if (feeError) errors.feePct = feeError;
  const fixedFeeError = validateNonNegative(transaction.fixedFee ?? 0, 'Biaya tetap transaksi');
  if (fixedFeeError) errors.fixedFee = fixedFeeError;
  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateCashEntry(entry) {
  const errors = {};
  if (!['income', 'expense'].includes(entry.type)) errors.type = 'Pilih jenis: pemasukan atau pengeluaran.';
  if (!entry.date) errors.date = 'Tanggal wajib diisi.';
  const descriptionError = validateRequired(entry.description, 'Keterangan');
  if (descriptionError) errors.description = descriptionError;
  const amountError = validatePositive(entry.amount, 'Nominal');
  if (amountError) errors.amount = amountError;
  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateSettings(settings) {
  const errors = {};
  const nameError = validateRequired(settings.appName, 'Nama aplikasi');
  if (nameError) errors.appName = nameError;
  const marginError = validatePercent(settings.defaultTargetMarginPct, 'Default target margin', { max: 100, inclusiveMax: false });
  if (marginError) errors.defaultTargetMarginPct = marginError;
  const markupError = validateNonNegative(settings.defaultMarkupPct, 'Default markup');
  if (markupError) errors.defaultMarkupPct = markupError;
  const thresholdError = validatePercent(settings.lowMarginThreshold, 'Ambang margin tipis', { max: 100, inclusiveMax: false });
  if (thresholdError) errors.lowMarginThreshold = thresholdError;
  const marketplace = settings.defaultMarketplace || {};
  ['adminFeePct', 'paymentFeePct', 'otherFeePct', 'discountPct'].forEach((key) => {
    const message = validatePercent(marketplace[key] ?? 0, 'Persentase marketplace');
    if (message) errors[`defaultMarketplace.${key}`] = message;
  });
  const fixedError = validateNonNegative(marketplace.fixedFeePerTransaction ?? 0, 'Biaya tetap per transaksi');
  if (fixedError) errors['defaultMarketplace.fixedFeePerTransaction'] = fixedError;
  const unitsError = validatePositive(marketplace.unitsPerTransaction ?? 1, 'Unit per transaksi');
  if (unitsError) errors['defaultMarketplace.unitsPerTransaction'] = unitsError;
  return { isValid: Object.keys(errors).length === 0, errors };
}
