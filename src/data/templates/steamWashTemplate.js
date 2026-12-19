/**
 * Template usaha "Cuci Steam Motor", disusun dari catatan HPP pemilik usaha.
 * Bukan data contoh (isSample = false): harga & biaya adalah angka asli dari catatan.
 *
 * Komponen HPP per motor (sesuai catatan):
 *   - Biaya tetap            : Rp 13.058 / motor  → overhead "per unit" (dihitung hanya bila overhead diaktifkan)
 *   - Sabun reguler          : Rp 1.475 / motor   → baris bahan (angka langsung dari catatan)
 *   - Coating premium        : Rp 4.010 (1×) / Rp 8.020 (2×)
 *       = 1 set Zerone Instan Coating + Zerone Glass Coating + Back To Black (Rp 401.000)
 *         dibagi 100 motor (401.000 ÷ 4.010 = 100) → pemakaian ml per motor dihitung dari situ.
 *   - Komisi premium         : Rp 5.000 / motor   → tenaga kerja "per unit"
 */
import { CATEGORY_TYPES, DEFAULT_MARKETPLACE, DEFAULT_SETTINGS } from '../../config/constants.js';
import { computeProductMetrics } from '../../services/calculationService.js';
import { buildHistoryEntry, createLineItem, lineItemFromIngredient, normalizeProduct } from '../../services/productService.js';
import { normalizeIngredient } from '../../services/entityService.js';

export const STEAM_WASH_TEMPLATE = {
  id: 'cuci-steam-motor',
  name: 'Cuci Steam Motor',
};

/** Angka dari catatan pemilik usaha. */
export const STEAM_WASH_FIGURES = {
  fixedCostPerMotor: 13058,
  regularSoapPerMotor: 1475,
  premiumCommission: 5000,
  motorsPerCoatingSet: 100,
};

const CATEGORY_ROWS = [
  ['cat-prd-steam-reguler', 'Cuci Steam Reguler', CATEGORY_TYPES.PRODUCT],
  ['cat-prd-steam-premium', 'Cuci Steam Premium', CATEGORY_TYPES.PRODUCT],
  ['cat-ing-chemical-cuci', 'Chemical cuci steam', CATEGORY_TYPES.INGREDIENT],
];

/** [kunci, nama, harga beli, isi, satuan, dipakai untuk coating premium?] */
const INGREDIENT_ROWS = [
  ['shampo-touchless', 'Shampo Touchless Automova 5 L', 622000, 5, 'l', false],
  ['shampo-prewash', 'Shampo Pre Wash Automova 5 L', 325000, 5, 'l', false],
  ['semir-ban', 'Semir Ban Silicone Automova 5 L', 335000, 5, 'l', false],
  ['instan-coating', 'Zerone Instan Coating 465 ml', 162000, 465, 'ml', true],
  ['glass-coating', 'Zerone Glass Coating 255 ml', 116000, 255, 'ml', true],
  ['back-to-black', 'Back To Black Automova 375 ml', 123000, 375, 'ml', true],
];

/**
 * [kunci, SKU, nama, kategori, jumlah lapis coating (0 = reguler), harga jual]
 * Nama sengaja pendek (maks. 21 huruf) dan bagian pembedanya (1×/2×, ukuran) ada di depan,
 * supaya tetap terbaca utuh di label grafik layar HP.
 */
const PACKAGE_ROWS = [
  ['reg-s', 'REG-S', 'Reguler Small', 'cat-prd-steam-reguler', 0, 20000],
  ['reg-m', 'REG-M', 'Reguler Medium', 'cat-prd-steam-reguler', 0, 25000],
  ['reg-l', 'REG-L', 'Reguler Large', 'cat-prd-steam-reguler', 0, 30000],
  ['pr1-s', 'PR1-S', 'Premium 1× Small', 'cat-prd-steam-premium', 1, 35000],
  ['pr1-m', 'PR1-M', 'Premium 1× Medium', 'cat-prd-steam-premium', 1, 40000],
  ['pr1-l45', 'PR1-L45', 'Premium 1× Large 45rb', 'cat-prd-steam-premium', 1, 45000],
  ['pr1-l50', 'PR1-L50', 'Premium 1× Large 50rb', 'cat-prd-steam-premium', 1, 50000],
  ['pr2-s', 'PR2-S', 'Premium 2× Small', 'cat-prd-steam-premium', 2, 35000],
  ['pr2-m', 'PR2-M', 'Premium 2× Medium', 'cat-prd-steam-premium', 2, 40000],
  ['pr2-l45', 'PR2-L45', 'Premium 2× Large 45rb', 'cat-prd-steam-premium', 2, 45000],
  ['pr2-l50', 'PR2-L50', 'Premium 2× Large 50rb', 'cat-prd-steam-premium', 2, 50000],
];

/**
 * Bangun isi template (kategori, chemical, dan 11 paket cuci).
 * ID tetap (diawali "tpl-steam-") sehingga memasang ulang tidak membuat data ganda.
 * Biaya tetap per motor disimpan sebagai overhead: hanya ikut HPP bila pengaturan overhead aktif.
 * @param {Date} now
 * @param {object} settings pengaturan aplikasi (menentukan HPP di riwayat harga awal)
 */
export function createSteamWashTemplate(now = new Date(), settings = DEFAULT_SETTINGS) {
  const timestamp = now.toISOString();
  const figures = STEAM_WASH_FIGURES;

  const categories = CATEGORY_ROWS.map(([id, name, type]) => ({ id, name, type, createdAt: timestamp }));

  const ingredients = INGREDIENT_ROWS.map(([key, name, purchasePrice, packageSize, unit]) =>
    normalizeIngredient({
      id: `tpl-steam-ing-${key}`,
      name,
      categoryId: 'cat-ing-chemical-cuci',
      supplier: 'Automova / Zerone',
      purchasePrice,
      packageSize,
      unit,
      notes: 'Harga dari catatan HPP cuci steam.',
      isSample: false,
      createdAt: timestamp,
      updatedAt: timestamp,
      priceHistory: [{ id: `tpl-steam-ihist-${key}`, date: timestamp, purchasePrice, packageSize, unit, note: 'Harga dari catatan' }],
    }),
  );
  const coatingIngredients = ingredients.filter((_, index) => INGREDIENT_ROWS[index][5]);

  const products = PACKAGE_ROWS.map(([key, sku, name, categoryId, coatingLayers, price]) => {
    const regularSoap = createLineItem('material', {
      id: `tpl-steam-line-${key}-sabun`,
      name: 'Sabun reguler per motor (touchless + pre wash + semir ban)',
      purchasePrice: figures.regularSoapPerMotor,
      packageSize: 1,
      purchaseUnit: 'porsi',
      usageQty: 1,
      usageUnit: 'porsi',
      basis: 'batch',
    });
    // Pemakaian coating per motor = isi botol ÷ 100 motor × jumlah lapis.
    const coatingLines = coatingLayers
      ? coatingIngredients.map((ingredient, index) =>
          lineItemFromIngredient(ingredient, 'material', {
            id: `tpl-steam-line-${key}-coating-${index}`,
            usageQty: (ingredient.packageSize / figures.motorsPerCoatingSet) * coatingLayers,
            usageUnit: 'ml',
            basis: 'batch',
            priceSnapshotAt: ingredient.updatedAt,
          }),
        )
      : [];

    const product = normalizeProduct({
      id: `tpl-steam-prd-${key}`,
      sku,
      name,
      categoryId,
      description: coatingLayers
        ? `Cuci steam + coating ${coatingLayers}× (instan coating, glass coating, back to black). Komisi Rp 5.000/motor.`
        : 'Cuci steam reguler: shampo touchless, pre wash, dan semir ban.',
      batchYield: 1,
      yieldUnit: 'motor',
      monthlyTargetUnits: 0,
      materials: [regularSoap, ...coatingLines],
      packaging: [],
      labor: coatingLayers ? { method: 'unit', ratePerUnit: figures.premiumCommission } : { method: 'batch', amountPerBatch: 0 },
      overhead: [{ id: `tpl-steam-ovh-${key}`, name: 'Biaya tetap per motor', method: 'unit', value: figures.fixedCostPerMotor }],
      pricing: { method: 'margin', targetMarginPct: 40, roundingStep: 1000, roundingMode: 'up', priceMode: 'manual', manualPrice: price },
      marketplace: { ...DEFAULT_MARKETPLACE, enabled: false, discountPct: 0 },
      isSample: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    const metrics = computeProductMetrics(product, settings);
    product.priceHistory = [{ ...buildHistoryEntry(product, metrics, 'Dibuat dari template Cuci Steam Motor', timestamp), id: `tpl-steam-hist-${key}` }];
    return product;
  });

  return { categories, ingredients, products };
}
