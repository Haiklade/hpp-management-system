/**
 * Normalisasi & persiapan simpan untuk entitas selain produk:
 * bahan baku, biaya tetap, transaksi, kategori, pengaturan, log aktivitas, metadata.
 */
import {
  CATEGORY_TYPES,
  DEFAULT_MARKETPLACE,
  DEFAULT_SETTINGS,
  MAX_ACTIVITY_LOGS,
  MAX_PRICE_HISTORY,
  SCHEMA_VERSION,
} from '../config/constants.js';
import { generateId } from '../utils/id.js';
import { sanitizeText } from '../utils/validation.js';
import { normalizeUnitKey } from '../utils/unitConversion.js';
import { nowIso, toDateInputValue } from '../utils/date.js';
import { calculateTransaction, calculateUnitPrice, toNumber } from './calculationService.js';

/* ----------------------------- Bahan baku ----------------------------- */

export function normalizeIngredient(raw = {}) {
  const now = nowIso();
  return {
    id: raw.id ? String(raw.id) : generateId('ing'),
    name: sanitizeText(raw.name),
    categoryId: raw.categoryId ? String(raw.categoryId) : '',
    supplier: sanitizeText(raw.supplier),
    purchasePrice: toNumber(raw.purchasePrice),
    packageSize: toNumber(raw.packageSize, 1),
    unit: normalizeUnitKey(raw.unit) || 'pcs',
    notes: sanitizeText(raw.notes, { maxLength: 500, multiline: true }),
    priceHistory: (Array.isArray(raw.priceHistory) ? raw.priceHistory : [])
      .map((entry) => ({
        id: entry.id ? String(entry.id) : generateId('ihist'),
        date: entry.date || now,
        purchasePrice: toNumber(entry.purchasePrice),
        packageSize: toNumber(entry.packageSize, 1),
        unit: normalizeUnitKey(entry.unit) || 'pcs',
        note: sanitizeText(entry.note, { maxLength: 160 }),
      }))
      .sort((a, b) => new Date(a.date) - new Date(b.date)),
    isSample: Boolean(raw.isSample),
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || raw.createdAt || now,
  };
}

export function getIngredientUnitPrice(ingredient) {
  return calculateUnitPrice(ingredient.purchasePrice, ingredient.packageSize);
}

/** Simpan bahan; tambah riwayat bila harga/isi/satuan berubah. */
export function prepareIngredientForSave(draft, { existing = null, note, now = nowIso() } = {}) {
  const ingredient = normalizeIngredient({
    ...draft,
    id: draft.id || generateId('ing'),
    priceHistory: existing ? existing.priceHistory : [],
    isSample: false,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  });
  const priceChanged =
    !existing ||
    Math.abs(existing.purchasePrice - ingredient.purchasePrice) > 0.005 ||
    Math.abs(existing.packageSize - ingredient.packageSize) > 1e-9 ||
    existing.unit !== ingredient.unit;
  if (priceChanged) {
    ingredient.priceHistory = [
      ...ingredient.priceHistory,
      {
        id: generateId('ihist'),
        date: now,
        purchasePrice: ingredient.purchasePrice,
        packageSize: ingredient.packageSize,
        unit: ingredient.unit,
        note: note || (existing ? 'Harga diperbarui' : 'Bahan ditambahkan'),
      },
    ].slice(-MAX_PRICE_HISTORY);
  }
  return { ingredient, priceChanged };
}

/* ----------------------------- Biaya tetap ----------------------------- */

export function normalizeFixedCost(raw = {}) {
  const now = nowIso();
  return {
    id: raw.id ? String(raw.id) : generateId('cost'),
    name: sanitizeText(raw.name),
    categoryId: raw.categoryId ? String(raw.categoryId) : '',
    amount: toNumber(raw.amount),
    period: ['daily', 'weekly', 'monthly', 'yearly'].includes(raw.period) ? raw.period : 'monthly',
    date: /^\d{4}-\d{2}-\d{2}$/.test(raw.date || '') ? raw.date : toDateInputValue(raw.createdAt || new Date()),
    notes: sanitizeText(raw.notes, { maxLength: 500, multiline: true }),
    isActive: raw.isActive !== false,
    isSample: Boolean(raw.isSample),
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || raw.createdAt || now,
  };
}

/* ----------------------------- Transaksi ----------------------------- */

export function normalizeTransaction(raw = {}) {
  const now = nowIso();
  const base = {
    id: raw.id ? String(raw.id) : generateId('trx'),
    date: /^\d{4}-\d{2}-\d{2}$/.test(raw.date || '') ? raw.date : toDateInputValue(new Date()),
    productId: raw.productId ? String(raw.productId) : '',
    productName: sanitizeText(raw.productName),
    categoryId: raw.categoryId ? String(raw.categoryId) : '',
    channel: raw.channel === 'marketplace' ? 'marketplace' : 'direct',
    quantity: toNumber(raw.quantity),
    unitPrice: toNumber(raw.unitPrice),
    discountPct: toNumber(raw.discountPct),
    feePct: toNumber(raw.feePct),
    fixedFee: toNumber(raw.fixedFee),
    hppPerUnit: toNumber(raw.hppPerUnit),
    notes: sanitizeText(raw.notes, { maxLength: 300, multiline: true }),
    isSample: Boolean(raw.isSample),
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || raw.createdAt || now,
  };
  return { ...base, result: calculateTransaction(base) };
}

/* ----------------------- Pemasukan & pengeluaran ----------------------- */

export function normalizeCashEntry(raw = {}) {
  const now = nowIso();
  return {
    id: raw.id ? String(raw.id) : generateId('cash'),
    type: raw.type === 'income' ? 'income' : 'expense',
    date: /^\d{4}-\d{2}-\d{2}$/.test(raw.date || '') ? raw.date : toDateInputValue(new Date()),
    categoryId: raw.categoryId ? String(raw.categoryId) : '',
    description: sanitizeText(raw.description),
    amount: Math.max(0, toNumber(raw.amount)),
    paymentMethod: ['cash', 'transfer', 'qris', 'other'].includes(raw.paymentMethod) ? raw.paymentMethod : 'cash',
    notes: sanitizeText(raw.notes, { maxLength: 300, multiline: true }),
    sourceFixedCostId: raw.sourceFixedCostId ? String(raw.sourceFixedCostId) : null,
    isSample: Boolean(raw.isSample),
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || raw.createdAt || now,
  };
}

/* ----------------------------- Kategori ----------------------------- */

export function normalizeCategory(raw = {}) {
  return {
    id: raw.id ? String(raw.id) : generateId('cat'),
    name: sanitizeText(raw.name, { maxLength: 60 }) || 'Tanpa nama',
    type: Object.values(CATEGORY_TYPES).includes(raw.type) ? raw.type : CATEGORY_TYPES.PRODUCT,
    createdAt: raw.createdAt || nowIso(),
  };
}

/* ----------------------------- Pengaturan ----------------------------- */

export function normalizeSettings(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const marketplace = source.defaultMarketplace || {};
  return {
    appName: sanitizeText(source.appName, { maxLength: 60 }) || DEFAULT_SETTINGS.appName,
    businessName: sanitizeText(source.businessName, { maxLength: 80 }) || DEFAULT_SETTINGS.businessName,
    currency: 'IDR',
    dateFormat: ['short', 'medium', 'long'].includes(source.dateFormat) ? source.dateFormat : DEFAULT_SETTINGS.dateFormat,
    theme: ['light', 'dark', 'system'].includes(source.theme) ? source.theme : DEFAULT_SETTINGS.theme,
    defaultPricingMethod: source.defaultPricingMethod === 'markup' ? 'markup' : 'margin',
    defaultTargetMarginPct: toNumber(source.defaultTargetMarginPct, DEFAULT_SETTINGS.defaultTargetMarginPct),
    defaultMarkupPct: toNumber(source.defaultMarkupPct, DEFAULT_SETTINGS.defaultMarkupPct),
    roundingStep: toNumber(source.roundingStep, DEFAULT_SETTINGS.roundingStep),
    roundingMode: ['up', 'nearest', 'down'].includes(source.roundingMode) ? source.roundingMode : DEFAULT_SETTINGS.roundingMode,
    defaultMarketplace: {
      enabled: Boolean(marketplace.enabled),
      adminFeePct: toNumber(marketplace.adminFeePct, DEFAULT_MARKETPLACE.adminFeePct),
      paymentFeePct: toNumber(marketplace.paymentFeePct, DEFAULT_MARKETPLACE.paymentFeePct),
      otherFeePct: toNumber(marketplace.otherFeePct, DEFAULT_MARKETPLACE.otherFeePct),
      fixedFeePerTransaction: toNumber(marketplace.fixedFeePerTransaction, DEFAULT_MARKETPLACE.fixedFeePerTransaction),
      unitsPerTransaction: Math.max(1, toNumber(marketplace.unitsPerTransaction, 1)),
      discountPct: toNumber(marketplace.discountPct, 0),
    },
    defaultYieldUnit: sanitizeText(source.defaultYieldUnit, { maxLength: 20 }) || DEFAULT_SETTINGS.defaultYieldUnit,
    defaultPurchaseUnit: normalizeUnitKey(source.defaultPurchaseUnit) || DEFAULT_SETTINGS.defaultPurchaseUnit,
    defaultUsageUnit: normalizeUnitKey(source.defaultUsageUnit) || DEFAULT_SETTINGS.defaultUsageUnit,
    lowMarginThreshold: toNumber(source.lowMarginThreshold, DEFAULT_SETTINGS.lowMarginThreshold),
    includeOverhead: typeof source.includeOverhead === 'boolean' ? source.includeOverhead : DEFAULT_SETTINGS.includeOverhead,
  };
}

/* ----------------------------- Log & metadata ----------------------------- */

export function createActivityLog(category, action, message) {
  return { id: generateId('log'), timestamp: nowIso(), category, action, message: sanitizeText(message, { maxLength: 200 }) };
}

export function addActivityLog(logs = [], entry) {
  return [entry, ...logs].slice(0, MAX_ACTIVITY_LOGS);
}

export function normalizeActivityLog(raw = {}) {
  return {
    id: raw.id ? String(raw.id) : generateId('log'),
    timestamp: raw.timestamp || nowIso(),
    category: sanitizeText(raw.category, { maxLength: 20 }) || 'DATA',
    action: sanitizeText(raw.action, { maxLength: 20 }) || 'UPDATE',
    message: sanitizeText(raw.message, { maxLength: 200 }),
  };
}

export function normalizeMetadata(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    schemaVersion: toNumber(source.schemaVersion, SCHEMA_VERSION),
    createdAt: source.createdAt || nowIso(),
    seeded: source.seeded !== false,
    seededAt: source.seededAt || null,
    lastBackupAt: source.lastBackupAt || null,
    lastRestoreAt: source.lastRestoreAt || null,
    lastModifiedAt: source.lastModifiedAt || null,
  };
}
