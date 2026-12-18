/**
 * Definisi satuan dan konversi antarsatuan.
 * Konversi hanya dilakukan di dalam grup yang sama (massa, volume, jumlah, panjang).
 * Satuan kemasan (pack, box, botol, dll.) hanya kompatibel dengan dirinya sendiri.
 */

export const UNIT_GROUPS = {
  mass: 'Berat',
  volume: 'Volume',
  count: 'Jumlah',
  length: 'Panjang',
  package: 'Kemasan',
};

/** factor = nilai satuan dalam satuan dasar grupnya (gram, ml, pcs, cm). */
export const UNIT_DEFINITIONS = {
  mg: { group: 'mass', factor: 0.001, label: 'mg' },
  g: { group: 'mass', factor: 1, label: 'gram' },
  ons: { group: 'mass', factor: 100, label: 'ons (100 g)' },
  kg: { group: 'mass', factor: 1000, label: 'kg' },
  ml: { group: 'volume', factor: 1, label: 'ml' },
  sdt: { group: 'volume', factor: 5, label: 'sdt (≈5 ml)' },
  sdm: { group: 'volume', factor: 15, label: 'sdm (≈15 ml)' },
  l: { group: 'volume', factor: 1000, label: 'liter' },
  pcs: { group: 'count', factor: 1, label: 'pcs' },
  butir: { group: 'count', factor: 1, label: 'butir' },
  buah: { group: 'count', factor: 1, label: 'buah' },
  lembar: { group: 'count', factor: 1, label: 'lembar' },
  lusin: { group: 'count', factor: 12, label: 'lusin (12 pcs)' },
  kodi: { group: 'count', factor: 20, label: 'kodi (20 pcs)' },
  cm: { group: 'length', factor: 1, label: 'cm' },
  m: { group: 'length', factor: 100, label: 'meter' },
  pack: { group: 'package', factor: 1, label: 'pack' },
  box: { group: 'package', factor: 1, label: 'box' },
  botol: { group: 'package', factor: 1, label: 'botol' },
  sachet: { group: 'package', factor: 1, label: 'sachet' },
  roll: { group: 'package', factor: 1, label: 'roll' },
  porsi: { group: 'package', factor: 1, label: 'porsi' },
};

const UNIT_ALIASES = {
  gr: 'g',
  gram: 'g',
  kilogram: 'kg',
  liter: 'l',
  ltr: 'l',
  lt: 'l',
  mililiter: 'ml',
  pc: 'pcs',
  biji: 'pcs',
};

/** Normalisasi kunci satuan (huruf kecil + alias). Mengembalikan null bila tidak dikenal. */
export function normalizeUnitKey(unit) {
  if (unit === null || unit === undefined) return null;
  const key = String(unit).trim().toLowerCase();
  if (UNIT_DEFINITIONS[key]) return key;
  if (UNIT_ALIASES[key]) return UNIT_ALIASES[key];
  return null;
}

export function getUnit(unit) {
  const key = normalizeUnitKey(unit);
  return key ? { key, ...UNIT_DEFINITIONS[key] } : null;
}

export function getUnitLabel(unit) {
  const definition = getUnit(unit);
  return definition ? definition.label : String(unit ?? '');
}

/** Label pendek satuan (untuk tabel): "g", "ml", "pcs". */
export function getUnitShortLabel(unit) {
  const key = normalizeUnitKey(unit);
  if (!key) return String(unit ?? '');
  return key === 'l' ? 'liter' : key;
}

/**
 * Apakah dua satuan bisa dikonversi?
 * Satuan kemasan hanya kompatibel dengan satuan yang persis sama.
 */
export function areUnitsCompatible(fromUnit, toUnit) {
  const from = getUnit(fromUnit);
  const to = getUnit(toUnit);
  if (!from || !to) return false;
  if (from.group === 'package' || to.group === 'package') return from.key === to.key;
  return from.group === to.group;
}

/**
 * Konversi kuantitas antarsatuan.
 * @returns {number|null} null bila satuan tidak kompatibel atau kuantitas bukan angka.
 */
export function convertQuantity(quantity, fromUnit, toUnit) {
  const amount = Number(quantity);
  if (!Number.isFinite(amount)) return null;
  if (!areUnitsCompatible(fromUnit, toUnit)) return null;
  const from = getUnit(fromUnit);
  const to = getUnit(toUnit);
  return (amount * from.factor) / to.factor;
}

/** Daftar satuan yang kompatibel dengan satuan tertentu (untuk dropdown satuan pemakaian). */
export function getCompatibleUnits(unit) {
  const base = getUnit(unit);
  if (!base) return Object.keys(UNIT_DEFINITIONS);
  return Object.keys(UNIT_DEFINITIONS).filter((key) => areUnitsCompatible(base.key, key));
}

/** Opsi satuan dikelompokkan untuk <select> dengan <optgroup>. */
export function getGroupedUnitOptions(allowedKeys = Object.keys(UNIT_DEFINITIONS)) {
  return Object.entries(UNIT_GROUPS)
    .map(([group, label]) => ({
      group,
      label,
      options: allowedKeys
        .filter((key) => UNIT_DEFINITIONS[key]?.group === group)
        .map((key) => ({ value: key, label: UNIT_DEFINITIONS[key].label })),
    }))
    .filter((group) => group.options.length > 0);
}
