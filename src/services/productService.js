/**
 * Logika domain produk: pembuatan draft, normalisasi data, riwayat harga,
 * duplikasi, dan skenario harga default. Tidak bergantung pada React.
 */
import {
  DEFAULT_MARKETPLACE,
  DEFAULT_OVERHEAD_NAMES,
  DEFAULT_SETTINGS,
  MAX_PRICE_HISTORY,
  SCENARIO_PRESETS,
} from '../config/constants.js';
import { generateId } from '../utils/id.js';
import { sanitizeText } from '../utils/validation.js';
import { generateDuplicateSku } from '../utils/sku.js';
import { normalizeUnitKey } from '../utils/unitConversion.js';
import { nowIso } from '../utils/date.js';
import { computeProductMetrics, priceFromMargin, roundPrice, toNumber } from './calculationService.js';

const LABOR_DEFAULTS = { method: 'batch', amountPerBatch: 0, ratePerUnit: 0, hours: 0, hourlyRate: 0, workers: 1 };

/** Satuan pemakaian default yang lebih kecil dari satuan pembelian (kg → g, liter → ml). */
export function defaultUsageUnitFor(purchaseUnit) {
  const unit = normalizeUnitKey(purchaseUnit);
  const map = { kg: 'g', ons: 'g', l: 'ml', lusin: 'pcs', kodi: 'pcs', m: 'cm' };
  return map[unit] || unit || 'pcs';
}

export function createDefaultOverhead() {
  return DEFAULT_OVERHEAD_NAMES.map((name) => ({ id: generateId('ovh'), name, method: 'batch', value: 0 }));
}

/** Baris bahan/kemasan baru. kind: "material" | "packaging". */
export function createLineItem(kind = 'material', partial = {}) {
  const isPackaging = kind === 'packaging';
  return {
    id: generateId('line'),
    ingredientId: null,
    name: '',
    purchasePrice: 0,
    packageSize: 1,
    purchaseUnit: isPackaging ? 'pcs' : 'kg',
    usageQty: 0,
    usageUnit: isPackaging ? 'pcs' : 'g',
    basis: isPackaging ? 'unit' : 'batch',
    priceSnapshotAt: null,
    ...partial,
  };
}

/** Salin data master bahan menjadi snapshot di baris produk. */
export function lineItemFromIngredient(ingredient, kind = 'material', partial = {}) {
  const purchaseUnit = normalizeUnitKey(ingredient.unit) || 'pcs';
  return createLineItem(kind, {
    ingredientId: ingredient.id,
    name: ingredient.name,
    purchasePrice: toNumber(ingredient.purchasePrice),
    packageSize: toNumber(ingredient.packageSize, 1),
    purchaseUnit,
    usageUnit: defaultUsageUnitFor(purchaseUnit),
    priceSnapshotAt: ingredient.updatedAt || nowIso(),
    ...partial,
  });
}

export function createEmptyProduct(settings = DEFAULT_SETTINGS, defaultCategoryId = '') {
  return {
    id: null,
    sku: '',
    name: '',
    categoryId: defaultCategoryId,
    description: '',
    photo: null,
    batchYield: 0,
    yieldUnit: settings.defaultYieldUnit || 'pcs',
    monthlyTargetUnits: 0,
    materials: [],
    packaging: [],
    labor: { ...LABOR_DEFAULTS },
    overhead: createDefaultOverhead(),
    pricing: {
      method: settings.defaultPricingMethod || 'margin',
      targetMarginPct: toNumber(settings.defaultTargetMarginPct, 40),
      markupPct: toNumber(settings.defaultMarkupPct, 60),
      roundingStep: toNumber(settings.roundingStep, 0),
      roundingMode: settings.roundingMode || 'up',
      priceMode: 'auto',
      manualPrice: 0,
    },
    marketplace: { ...DEFAULT_MARKETPLACE, ...(settings.defaultMarketplace || {}) },
    scenarios: [],
    priceHistory: [],
    isSample: false,
    createdAt: null,
    updatedAt: null,
  };
}

function normalizeLine(raw = {}, kind) {
  const base = createLineItem(kind);
  const purchaseUnit = normalizeUnitKey(raw.purchaseUnit) || base.purchaseUnit;
  return {
    id: raw.id ? String(raw.id) : base.id,
    ingredientId: raw.ingredientId ? String(raw.ingredientId) : null,
    name: sanitizeText(raw.name),
    purchasePrice: toNumber(raw.purchasePrice),
    packageSize: toNumber(raw.packageSize, 1),
    purchaseUnit,
    usageQty: toNumber(raw.usageQty),
    usageUnit: normalizeUnitKey(raw.usageUnit) || defaultUsageUnitFor(purchaseUnit),
    basis: raw.basis === 'unit' || raw.basis === 'batch' ? raw.basis : base.basis,
    priceSnapshotAt: raw.priceSnapshotAt || null,
  };
}

function normalizeHistoryEntry(raw = {}) {
  return {
    id: raw.id ? String(raw.id) : generateId('hist'),
    date: raw.date || nowIso(),
    hppPerUnit: toNumber(raw.hppPerUnit),
    sellingPrice: toNumber(raw.sellingPrice),
    netProfitPerUnit: toNumber(raw.netProfitPerUnit),
    netMarginPct: raw.netMarginPct === null || raw.netMarginPct === undefined ? null : toNumber(raw.netMarginPct),
    monthlyTargetUnits: toNumber(raw.monthlyTargetUnits),
    note: sanitizeText(raw.note, { maxLength: 160 }),
  };
}

function normalizeScenario(raw = {}) {
  return {
    id: raw.id ? String(raw.id) : generateId('scn'),
    key: raw.key ? String(raw.key) : 'custom',
    name: sanitizeText(raw.name) || 'Skenario',
    price: toNumber(raw.price),
    discountPct: toNumber(raw.discountPct),
    monthlyUnits: toNumber(raw.monthlyUnits),
  };
}

/** Lengkapi & bersihkan data produk (dipakai saat simpan, restore, dan migrasi). */
export function normalizeProduct(raw = {}) {
  const now = nowIso();
  const pricing = raw.pricing || {};
  const marketplace = raw.marketplace || {};
  const labor = { ...LABOR_DEFAULTS, ...(raw.labor || {}) };
  return {
    id: raw.id ? String(raw.id) : generateId('prd'),
    sku: sanitizeText(raw.sku, { maxLength: 40 }).toUpperCase(),
    name: sanitizeText(raw.name),
    categoryId: raw.categoryId ? String(raw.categoryId) : '',
    description: sanitizeText(raw.description, { maxLength: 500, multiline: true }),
    photo: typeof raw.photo === 'string' && raw.photo.startsWith('data:image/') ? raw.photo : null,
    batchYield: toNumber(raw.batchYield),
    yieldUnit: sanitizeText(raw.yieldUnit, { maxLength: 20 }) || 'pcs',
    monthlyTargetUnits: toNumber(raw.monthlyTargetUnits),
    materials: (Array.isArray(raw.materials) ? raw.materials : []).map((line) => normalizeLine(line, 'material')),
    packaging: (Array.isArray(raw.packaging) ? raw.packaging : []).map((line) => normalizeLine(line, 'packaging')),
    labor: {
      method: ['batch', 'unit', 'hourly'].includes(labor.method) ? labor.method : 'batch',
      amountPerBatch: toNumber(labor.amountPerBatch),
      ratePerUnit: toNumber(labor.ratePerUnit),
      hours: toNumber(labor.hours),
      hourlyRate: toNumber(labor.hourlyRate),
      workers: toNumber(labor.workers, 1),
    },
    overhead: Array.isArray(raw.overhead)
      ? raw.overhead.map((item) => ({
          id: item.id ? String(item.id) : generateId('ovh'),
          name: sanitizeText(item.name) || 'Overhead',
          method: ['batch', 'unit', 'percent'].includes(item.method) ? item.method : 'batch',
          value: toNumber(item.value),
        }))
      : createDefaultOverhead(),
    pricing: {
      method: pricing.method === 'markup' ? 'markup' : 'margin',
      targetMarginPct: toNumber(pricing.targetMarginPct, DEFAULT_SETTINGS.defaultTargetMarginPct),
      markupPct: toNumber(pricing.markupPct, DEFAULT_SETTINGS.defaultMarkupPct),
      roundingStep: toNumber(pricing.roundingStep, 0),
      roundingMode: ['up', 'nearest', 'down'].includes(pricing.roundingMode) ? pricing.roundingMode : 'up',
      priceMode: pricing.priceMode === 'manual' ? 'manual' : 'auto',
      manualPrice: toNumber(pricing.manualPrice),
    },
    marketplace: {
      enabled: Boolean(marketplace.enabled),
      adminFeePct: toNumber(marketplace.adminFeePct, DEFAULT_MARKETPLACE.adminFeePct),
      paymentFeePct: toNumber(marketplace.paymentFeePct, DEFAULT_MARKETPLACE.paymentFeePct),
      otherFeePct: toNumber(marketplace.otherFeePct, 0),
      fixedFeePerTransaction: toNumber(marketplace.fixedFeePerTransaction, DEFAULT_MARKETPLACE.fixedFeePerTransaction),
      unitsPerTransaction: Math.max(1, toNumber(marketplace.unitsPerTransaction, 1)),
      discountPct: toNumber(marketplace.discountPct, 0),
    },
    scenarios: (Array.isArray(raw.scenarios) ? raw.scenarios : []).map(normalizeScenario),
    priceHistory: (Array.isArray(raw.priceHistory) ? raw.priceHistory : [])
      .map(normalizeHistoryEntry)
      .sort((a, b) => new Date(a.date) - new Date(b.date)),
    isSample: Boolean(raw.isSample),
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || raw.createdAt || now,
  };
}

export function buildHistoryEntry(product, metrics, note, date = nowIso()) {
  return {
    id: generateId('hist'),
    date,
    hppPerUnit: metrics.hppPerUnit,
    sellingPrice: metrics.sellingPrice,
    netProfitPerUnit: metrics.netProfitPerUnit,
    netMarginPct: metrics.netMarginPct,
    monthlyTargetUnits: toNumber(product.monthlyTargetUnits),
    note,
  };
}

const changed = (a, b) => Math.abs(toNumber(a) - toNumber(b)) > 0.005;

/**
 * Siapkan produk untuk disimpan: normalisasi, timestamp, dan catat riwayat harga
 * bila HPP / harga jual / profit bersih berubah.
 * Produk contoh yang diedit pengguna otomatis menjadi data milik pengguna.
 */
export function prepareProductForSave(draft, { existing = null, settings = DEFAULT_SETTINGS, note, now = nowIso() } = {}) {
  const product = normalizeProduct({
    ...draft,
    id: draft.id || generateId('prd'),
    priceHistory: existing ? existing.priceHistory : draft.priceHistory || [],
    isSample: false,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  });
  const metrics = computeProductMetrics(product, settings);
  const last = product.priceHistory[product.priceHistory.length - 1];
  const hasChanged =
    !last ||
    changed(last.hppPerUnit, metrics.hppPerUnit) ||
    changed(last.sellingPrice, metrics.sellingPrice) ||
    changed(last.netProfitPerUnit, metrics.netProfitPerUnit) ||
    changed(last.monthlyTargetUnits, product.monthlyTargetUnits);

  if (hasChanged) {
    const entry = buildHistoryEntry(product, metrics, note || (existing ? 'Data produk diperbarui' : 'Produk dibuat'), now);
    product.priceHistory = [...product.priceHistory, entry].slice(-MAX_PRICE_HISTORY);
  }
  return { product, metrics, historyChanged: hasChanged };
}

/** Duplikasi produk dengan ID baru dan SKU yang tidak bentrok. */
export function duplicateProduct(product, existingProducts = [], { settings = DEFAULT_SETTINGS, now = nowIso() } = {}) {
  const clone = structuredClone(product);
  const reassign = (items, prefix) => (items || []).map((item) => ({ ...item, id: generateId(prefix) }));
  const duplicate = normalizeProduct({
    ...clone,
    id: generateId('prd'),
    sku: generateDuplicateSku(product.sku || 'PRD', existingProducts.map((item) => item.sku)),
    name: `${product.name} (Salinan)`.slice(0, 120),
    materials: reassign(clone.materials, 'line'),
    packaging: reassign(clone.packaging, 'line'),
    overhead: reassign(clone.overhead, 'ovh'),
    scenarios: reassign(clone.scenarios, 'scn'),
    priceHistory: [],
    isSample: false,
    createdAt: now,
    updatedAt: now,
  });
  const metrics = computeProductMetrics(duplicate, settings);
  duplicate.priceHistory = [buildHistoryEntry(duplicate, metrics, `Diduplikasi dari ${product.name}`, now)];
  return duplicate;
}

/** Skenario harga default berdasarkan HPP dan harga produk saat ini. */
export function createDefaultScenarios(product, metrics, settings = DEFAULT_SETTINGS) {
  const hpp = metrics.hppPerUnit;
  const step = toNumber(product.pricing?.roundingStep, toNumber(settings.roundingStep, 0));
  const normalPrice = metrics.sellingPrice || roundPrice(priceFromMargin(hpp, settings.defaultTargetMarginPct) ?? 0, step, 'up');
  const baseUnits = toNumber(product.monthlyTargetUnits);

  return SCENARIO_PRESETS.map((preset) => {
    let price = normalPrice;
    if (preset.marginPct !== null) price = roundPrice(priceFromMargin(hpp, preset.marginPct) ?? normalPrice, step, 'up');
    if (preset.key === 'competitive') price = roundPrice(normalPrice * 0.93, step, 'down');
    return {
      id: generateId('scn'),
      key: preset.key,
      name: preset.name,
      price,
      discountPct: preset.discountPct,
      monthlyUnits: Math.round(baseUnits * preset.volumeFactor),
    };
  });
}

/** Status sinkronisasi snapshot baris terhadap harga master terbaru. */
export function getSnapshotStatus(line, ingredientsById) {
  if (!line.ingredientId) return null;
  const master = ingredientsById.get(line.ingredientId);
  if (!master) return { type: 'missing' };
  const samePrice = Math.abs(toNumber(master.purchasePrice) - toNumber(line.purchasePrice)) < 0.005;
  const sameSize = Math.abs(toNumber(master.packageSize) - toNumber(line.packageSize)) < 1e-9;
  const sameUnit = normalizeUnitKey(master.unit) === normalizeUnitKey(line.purchaseUnit);
  if (samePrice && sameSize && sameUnit) return { type: 'synced', master };
  return { type: 'outdated', master };
}
