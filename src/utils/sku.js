/**
 * Pembuatan SKU otomatis dan SKU unik untuk duplikasi produk.
 */

/** Prefix SKU dari nama kategori: "Bakery" → "BAK". */
export function buildSkuPrefix(categoryName) {
  const letters = String(categoryName ?? '')
    .normalize('NFD')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();
  return letters.slice(0, 3) || 'PRD';
}

function toSkuSet(existingSkus) {
  return new Set(existingSkus.filter(Boolean).map((sku) => String(sku).trim().toUpperCase()));
}

/** SKU berikutnya untuk kategori: "BAK-001", "BAK-002", ... */
export function generateSku(categoryName, existingSkus = []) {
  const prefix = buildSkuPrefix(categoryName);
  const pattern = new RegExp(`^${prefix}-(\\d+)$`);
  const maxNumber = existingSkus.reduce((max, sku) => {
    const match = String(sku ?? '').trim().toUpperCase().match(pattern);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  const used = toSkuSet(existingSkus);
  let next = maxNumber + 1;
  let candidate = `${prefix}-${String(next).padStart(3, '0')}`;
  while (used.has(candidate)) {
    next += 1;
    candidate = `${prefix}-${String(next).padStart(3, '0')}`;
  }
  return candidate;
}

/** SKU unik untuk salinan: "BAK-001" → "BAK-001-COPY", lalu "BAK-001-COPY-2", ... */
export function generateDuplicateSku(sku, existingSkus = []) {
  const used = toSkuSet(existingSkus);
  const base = String(sku || 'PRD').trim().toUpperCase().replace(/-COPY(-\d+)?$/, '');
  let candidate = `${base}-COPY`;
  let counter = 2;
  while (used.has(candidate)) {
    candidate = `${base}-COPY-${counter}`;
    counter += 1;
  }
  return candidate;
}
