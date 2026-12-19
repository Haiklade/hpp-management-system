/**
 * STORE APLIKASI
 * - Memuat data (dengan data contoh saat pertama kali & migrasi skema)
 * - Menyimpan otomatis setiap koleksi yang berubah ke repository (localStorage)
 * - Menyediakan aksi CRUD dengan validasi & log aktivitas
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ACTIVITY_CATEGORIES, CATEGORY_TYPES, COLLECTIONS } from '../config/constants.js';
import { getRepository } from '../services/storageService.js';
import { initializeAppData } from '../services/dataService.js';
import { duplicateProduct as buildDuplicate, normalizeProduct, prepareProductForSave } from '../services/productService.js';
import {
  addActivityLog,
  createActivityLog,
  normalizeCashEntry,
  normalizeCategory,
  normalizeFixedCost,
  normalizeMetadata,
  normalizeSettings,
  normalizeTransaction,
  prepareIngredientForSave,
} from '../services/entityService.js';
import { applyRestore } from '../services/backupService.js';
import { enrichProducts } from '../services/analyticsService.js';
import { createDefaultCategories, createSampleRecords } from '../data/seedData.js';
import {
  validateCashEntry,
  validateFixedCost,
  validateIngredient,
  validateProduct,
  validateSettings,
  validateTransaction,
  sanitizeText,
} from '../utils/validation.js';
import { nowIso } from '../utils/date.js';
import { formatRupiah } from '../utils/currency.js';
import { toMonthlyAmount } from '../services/calculationService.js';
import { useToast } from './ToastContext.jsx';
import { useResolvedTheme } from '../hooks/useResolvedTheme.js';

const AppDataContext = createContext(null);
const ACT = ACTIVITY_CATEGORIES;

/** Tambahkan item yang ID-nya belum ada (di depan); item yang sudah ada tidak ditimpa. */
function addMissingById(existing, incoming) {
  const ids = new Set(existing.map((item) => item.id));
  return [...incoming.filter((item) => !ids.has(item.id)), ...existing];
}

/** Salinan state tanpa data bertanda isSample (kategori & pengaturan tetap). */
function withoutSamples(current) {
  return {
    ...current,
    products: current.products.filter((item) => !item.isSample),
    ingredients: current.ingredients.filter((item) => !item.isSample),
    fixedCosts: current.fixedCosts.filter((item) => !item.isSample),
    transactions: current.transactions.filter((item) => !item.isSample),
    cashEntries: current.cashEntries.filter((item) => !item.isSample),
  };
}

const initialState = {
  status: 'loading',
  error: null,
  products: [],
  ingredients: [],
  fixedCosts: [],
  categories: [],
  transactions: [],
  cashEntries: [],
  settings: normalizeSettings({}),
  activityLogs: [],
  appMetadata: normalizeMetadata({}),
};

function reducer(state, action) {
  switch (action.type) {
    case 'INIT_SUCCESS':
      return { ...state, ...action.data, status: 'ready', error: null };
    case 'INIT_ERROR':
      return { ...state, status: 'error', error: action.error };
    case 'UPDATE':
      return action.updater(state);
    default:
      return state;
  }
}

// Satu promise inisialisasi per sesi halaman (aman untuk StrictMode yang menjalankan efek dua kali).
let initPromise = null;
function loadOnce(repository) {
  if (!initPromise) {
    initPromise = initializeAppData(repository).catch((error) => {
      initPromise = null;
      throw error;
    });
  }
  return initPromise;
}

const replaceById = (items, item) => items.map((current) => (current.id === item.id ? item : current));

export function AppDataProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const toast = useToast();
  const repository = getRepository();
  const savedRef = useRef({});
  const quotaWarnedRef = useRef(false);
  const [storageUsage, setStorageUsage] = useState(() => repository.getUsage());
  const resolvedTheme = useResolvedTheme(state.settings.theme);

  /* ---------------------------- Muat data ---------------------------- */
  const load = useCallback(async () => {
    try {
      const result = await loadOnce(repository);
      savedRef.current = { ...result.data };
      dispatch({ type: 'INIT_SUCCESS', data: result.data });
      // Ukur ulang setelah inisialisasi (data contoh/migrasi bisa saja baru ditulis).
      setStorageUsage(repository.getUsage());
      return result;
    } catch (error) {
      dispatch({ type: 'INIT_ERROR', error: error.message || 'Gagal memuat data.' });
      return null;
    }
  }, [repository]);

  useEffect(() => {
    let active = true;
    load().then((result) => {
      if (!active || !result) return;
      result.warnings.forEach((warning) => toast.warning(warning));
      if (!repository.isPersistent()) {
        toast.warning('Penyimpanan browser tidak tersedia (mode privat?). Data hanya bertahan sampai tab ditutup.');
      }
    });
    return () => {
      active = false;
    };
  }, [load, repository, toast]);

  /* -------------------------- Simpan otomatis -------------------------- */
  useEffect(() => {
    if (state.status !== 'ready') return;
    const changed = COLLECTIONS.filter((name) => savedRef.current[name] !== state[name]);
    if (changed.length === 0) return;
    (async () => {
      try {
        for (const name of changed) {
          await repository.save(name, state[name]);
          savedRef.current[name] = state[name];
        }
        const usage = repository.getUsage();
        setStorageUsage(usage);
        if (usage.isNearLimit && !quotaWarnedRef.current) {
          quotaWarnedRef.current = true;
          toast.warning('Kapasitas penyimpanan browser hampir penuh (>80%). Lakukan backup dan kurangi foto produk.');
        }
      } catch (error) {
        toast.error(error.message || 'Gagal menyimpan data ke browser.');
      }
    })();
  }, [state, repository, toast]);

  /** Terapkan perubahan + catat log aktivitas. log = [kategori, aksi, pesan]. */
  const commit = useCallback((updater, log) => {
    dispatch({
      type: 'UPDATE',
      updater: (current) => {
        const next = updater(current);
        return {
          ...next,
          activityLogs: log ? addActivityLog(next.activityLogs, createActivityLog(...log)) : next.activityLogs,
          appMetadata: { ...next.appMetadata, lastModifiedAt: nowIso() },
        };
      },
    });
  }, []);

  /* ------------------------------- Aksi ------------------------------- */
  const actions = useMemo(() => {
    const findProduct = (id) => state.products.find((product) => product.id === id);

    const api = {
      /** Simpan produk baru / perubahan. @returns {{ok, product?, errors?}} */
      saveProduct(draft, { note } = {}) {
        const validation = validateProduct(draft, { existingProducts: state.products, includeOverhead: state.settings.includeOverhead });
        if (!validation.isValid) return { ok: false, errors: validation.errors };
        const existing = draft.id ? findProduct(draft.id) : null;
        const { product } = prepareProductForSave(draft, { existing, settings: state.settings, note });
        commit(
          (current) => ({
            ...current,
            products: existing ? replaceById(current.products, product) : [product, ...current.products],
          }),
          [ACT.PRODUCT, existing ? 'UPDATE' : 'CREATE', `${existing ? 'Memperbarui' : 'Menambah'} produk "${product.name}"`],
        );
        return { ok: true, product };
      },

      deleteProduct(id) {
        const product = findProduct(id);
        if (!product) return false;
        commit((current) => ({ ...current, products: current.products.filter((item) => item.id !== id) }), [
          ACT.PRODUCT,
          'DELETE',
          `Menghapus produk "${product.name}"`,
        ]);
        return true;
      },

      duplicateProduct(id) {
        const product = findProduct(id);
        if (!product) return null;
        const copy = buildDuplicate(product, state.products, { settings: state.settings });
        commit((current) => ({ ...current, products: [copy, ...current.products] }), [
          ACT.PRODUCT,
          'DUPLICATE',
          `Menduplikasi "${product.name}" menjadi SKU ${copy.sku}`,
        ]);
        return copy;
      },

      /** Terapkan harga/potongan dari halaman simulasi ke produk (riwayat harga dicatat). */
      applyPricingToProduct(id, { pricing, marketplace, note = 'Harga diterapkan dari simulasi' }) {
        const product = findProduct(id);
        if (!product) return { ok: false, errors: { product: 'Produk tidak ditemukan.' } };
        return api.saveProduct(
          {
            ...product,
            pricing: { ...product.pricing, ...(pricing || {}) },
            marketplace: { ...product.marketplace, ...(marketplace || {}) },
          },
          { note },
        );
      },

      saveProductScenarios(id, scenarios) {
        const product = findProduct(id);
        if (!product) return false;
        const updated = normalizeProduct({ ...product, scenarios, isSample: false, updatedAt: nowIso() });
        commit((current) => ({ ...current, products: replaceById(current.products, updated) }), [
          ACT.PRODUCT,
          'UPDATE',
          `Menyimpan skenario harga "${product.name}"`,
        ]);
        return true;
      },

      saveIngredient(draft, { note } = {}) {
        const validation = validateIngredient(draft);
        if (!validation.isValid) return { ok: false, errors: validation.errors };
        const duplicateName = state.ingredients.some(
          (item) => item.id !== draft.id && item.name.trim().toLowerCase() === String(draft.name).trim().toLowerCase(),
        );
        if (duplicateName) return { ok: false, errors: { name: 'Nama bahan sudah ada di master.' } };
        const existing = draft.id ? state.ingredients.find((item) => item.id === draft.id) : null;
        const { ingredient } = prepareIngredientForSave(draft, { existing, note });
        commit(
          (current) => ({
            ...current,
            ingredients: existing ? replaceById(current.ingredients, ingredient) : [ingredient, ...current.ingredients],
          }),
          [ACT.INGREDIENT, existing ? 'UPDATE' : 'CREATE', `${existing ? 'Memperbarui' : 'Menambah'} bahan "${ingredient.name}"`],
        );
        return { ok: true, ingredient };
      },

      deleteIngredient(id) {
        const ingredient = state.ingredients.find((item) => item.id === id);
        if (!ingredient) return false;
        commit((current) => ({ ...current, ingredients: current.ingredients.filter((item) => item.id !== id) }), [
          ACT.INGREDIENT,
          'DELETE',
          `Menghapus bahan "${ingredient.name}"`,
        ]);
        return true;
      },

      saveFixedCost(draft) {
        const validation = validateFixedCost(draft);
        if (!validation.isValid) return { ok: false, errors: validation.errors };
        const existing = draft.id ? state.fixedCosts.find((item) => item.id === draft.id) : null;
        const now = nowIso();
        const cost = normalizeFixedCost({ ...draft, isSample: false, createdAt: existing?.createdAt || now, updatedAt: now });
        commit(
          (current) => ({ ...current, fixedCosts: existing ? replaceById(current.fixedCosts, cost) : [cost, ...current.fixedCosts] }),
          [ACT.COST, existing ? 'UPDATE' : 'CREATE', `${existing ? 'Memperbarui' : 'Menambah'} biaya "${cost.name}"`],
        );
        return { ok: true, cost };
      },

      toggleFixedCost(id) {
        const cost = state.fixedCosts.find((item) => item.id === id);
        if (!cost) return;
        const updated = { ...cost, isActive: !cost.isActive, updatedAt: nowIso() };
        commit((current) => ({ ...current, fixedCosts: replaceById(current.fixedCosts, updated) }), [
          ACT.COST,
          'UPDATE',
          `${updated.isActive ? 'Mengaktifkan' : 'Menonaktifkan'} biaya "${cost.name}"`,
        ]);
      },

      deleteFixedCost(id) {
        const cost = state.fixedCosts.find((item) => item.id === id);
        if (!cost) return false;
        commit((current) => ({ ...current, fixedCosts: current.fixedCosts.filter((item) => item.id !== id) }), [
          ACT.COST,
          'DELETE',
          `Menghapus biaya "${cost.name}"`,
        ]);
        return true;
      },

      saveTransaction(draft) {
        const validation = validateTransaction(draft);
        if (!validation.isValid) return { ok: false, errors: validation.errors };
        const product = findProduct(draft.productId);
        const now = nowIso();
        const transaction = normalizeTransaction({
          ...draft,
          productName: product?.name || draft.productName,
          categoryId: product?.categoryId || draft.categoryId,
          isSample: false,
          createdAt: now,
          updatedAt: now,
        });
        commit((current) => ({ ...current, transactions: [transaction, ...current.transactions] }), [
          ACT.TRANSACTION,
          'CREATE',
          `Mencatat penjualan ${transaction.quantity} × "${transaction.productName}"`,
        ]);
        return { ok: true, transaction };
      },

      deleteTransaction(id) {
        const transaction = state.transactions.find((item) => item.id === id);
        if (!transaction) return false;
        commit((current) => ({ ...current, transactions: current.transactions.filter((item) => item.id !== id) }), [
          ACT.TRANSACTION,
          'DELETE',
          `Menghapus transaksi "${transaction.productName}" (${transaction.date})`,
        ]);
        return true;
      },

      /** Simpan pemasukan/pengeluaran (baru atau edit). */
      saveCashEntry(draft) {
        const validation = validateCashEntry(draft);
        if (!validation.isValid) return { ok: false, errors: validation.errors };
        const existing = draft.id ? state.cashEntries.find((item) => item.id === draft.id) : null;
        const now = nowIso();
        const entry = normalizeCashEntry({ ...draft, isSample: false, createdAt: existing?.createdAt || now, updatedAt: now });
        const label = entry.type === 'income' ? 'pemasukan' : 'pengeluaran';
        commit(
          (current) => ({
            ...current,
            cashEntries: existing ? replaceById(current.cashEntries, entry) : [entry, ...current.cashEntries],
          }),
          [ACT.CASH, existing ? 'UPDATE' : 'CREATE', `${existing ? 'Memperbarui' : 'Mencatat'} ${label} "${entry.description}" ${formatRupiah(entry.amount)}`],
        );
        return { ok: true, entry };
      },

      deleteCashEntry(id) {
        const entry = state.cashEntries.find((item) => item.id === id);
        if (!entry) return false;
        commit((current) => ({ ...current, cashEntries: current.cashEntries.filter((item) => item.id !== id) }), [
          ACT.CASH,
          'DELETE',
          `Menghapus ${entry.type === 'income' ? 'pemasukan' : 'pengeluaran'} "${entry.description}"`,
        ]);
        return true;
      },

      /**
       * Catat biaya tetap aktif sebagai pengeluaran pada tanggal tertentu.
       * Nominal = ekuivalen bulanan biaya. Lewati biaya yang sudah dicatat di bulan yang sama.
       * @returns {{ok, created:number, skipped:number}}
       */
      recordFixedCostsAsExpenses(costIds, date, categoryByCostId = {}) {
        const month = String(date).slice(0, 7);
        const alreadyRecorded = new Set(
          state.cashEntries.filter((item) => item.sourceFixedCostId && item.date.startsWith(month)).map((item) => item.sourceFixedCostId),
        );
        const now = nowIso();
        const entries = [];
        let skipped = 0;
        costIds.forEach((costId) => {
          const cost = state.fixedCosts.find((item) => item.id === costId);
          if (!cost) return;
          if (alreadyRecorded.has(cost.id)) {
            skipped += 1;
            return;
          }
          entries.push(
            normalizeCashEntry({
              type: 'expense',
              date,
              categoryId: categoryByCostId[cost.id] || 'cat-out-lainnya',
              description: cost.name,
              amount: Math.round(toMonthlyAmount(cost.amount, cost.period)),
              paymentMethod: 'transfer',
              notes: 'Dicatat dari Biaya Operasional',
              sourceFixedCostId: cost.id,
              createdAt: now,
              updatedAt: now,
            }),
          );
        });
        if (entries.length === 0) return { ok: false, created: 0, skipped };
        commit((current) => ({ ...current, cashEntries: [...entries, ...current.cashEntries] }), [
          ACT.CASH,
          'CREATE',
          `Mencatat ${entries.length} biaya rutin sebagai pengeluaran bulan ${month}`,
        ]);
        return { ok: true, created: entries.length, skipped };
      },

      addCategory(name, type = CATEGORY_TYPES.PRODUCT) {
        const clean = sanitizeText(name, { maxLength: 60 });
        if (!clean) return { ok: false, error: 'Nama kategori wajib diisi.' };
        const exists = state.categories.some((item) => item.type === type && item.name.toLowerCase() === clean.toLowerCase());
        if (exists) return { ok: false, error: 'Kategori dengan nama tersebut sudah ada.' };
        const category = normalizeCategory({ name: clean, type });
        commit((current) => ({ ...current, categories: [...current.categories, category] }), [ACT.CATEGORY, 'CREATE', `Menambah kategori "${clean}"`]);
        return { ok: true, category };
      },

      renameCategory(id, name) {
        const category = state.categories.find((item) => item.id === id);
        const clean = sanitizeText(name, { maxLength: 60 });
        if (!category) return { ok: false, error: 'Kategori tidak ditemukan.' };
        if (!clean) return { ok: false, error: 'Nama kategori wajib diisi.' };
        const exists = state.categories.some((item) => item.id !== id && item.type === category.type && item.name.toLowerCase() === clean.toLowerCase());
        if (exists) return { ok: false, error: 'Kategori dengan nama tersebut sudah ada.' };
        commit((current) => ({ ...current, categories: replaceById(current.categories, { ...category, name: clean }) }), [
          ACT.CATEGORY,
          'UPDATE',
          `Mengganti nama kategori "${category.name}" menjadi "${clean}"`,
        ]);
        return { ok: true };
      },

      deleteCategory(id) {
        const category = state.categories.find((item) => item.id === id);
        if (!category) return { ok: false, error: 'Kategori tidak ditemukan.' };
        const inUse =
          state.products.some((item) => item.categoryId === id) ||
          state.ingredients.some((item) => item.categoryId === id) ||
          state.fixedCosts.some((item) => item.categoryId === id) ||
          state.cashEntries.some((item) => item.categoryId === id);
        if (inUse) return { ok: false, error: `Kategori "${category.name}" masih dipakai. Pindahkan datanya ke kategori lain terlebih dahulu.` };
        commit((current) => ({ ...current, categories: current.categories.filter((item) => item.id !== id) }), [
          ACT.CATEGORY,
          'DELETE',
          `Menghapus kategori "${category.name}"`,
        ]);
        return { ok: true };
      },

      updateSettings(patch) {
        const merged = { ...state.settings, ...patch, defaultMarketplace: { ...state.settings.defaultMarketplace, ...(patch.defaultMarketplace || {}) } };
        const validation = validateSettings(merged);
        if (!validation.isValid) return { ok: false, errors: validation.errors };
        const settings = normalizeSettings(merged);
        commit((current) => ({ ...current, settings }), [ACT.SETTINGS, 'UPDATE', 'Memperbarui pengaturan aplikasi']);
        return { ok: true, settings };
      },

      setTheme(theme) {
        dispatch({ type: 'UPDATE', updater: (current) => ({ ...current, settings: { ...current.settings, theme } }) });
      },

      /**
       * Pasang template usaha (kategori, bahan, paket/produk). Hanya menambah yang belum ada (ID tetap),
       * jadi aman dipasang ulang. removeSamples=true sekaligus menghapus data contoh.
       * @param {{categories: object[], ingredients: object[], products: object[]}} template
       */
      applyTemplate(template, { removeSamples = false, name = 'template' } = {}) {
        const productIds = new Set(state.products.map((item) => item.id));
        const ingredientIds = new Set(state.ingredients.map((item) => item.id));
        const added = {
          products: template.products.filter((item) => !productIds.has(item.id)).length,
          ingredients: template.ingredients.filter((item) => !ingredientIds.has(item.id)).length,
        };
        commit(
          (current) => {
            const base = removeSamples ? withoutSamples(current) : current;
            const categoryIds = new Set(base.categories.map((item) => item.id));
            return {
              ...base,
              categories: [...base.categories, ...template.categories.filter((item) => !categoryIds.has(item.id))],
              products: addMissingById(base.products, template.products),
              ingredients: addMissingById(base.ingredients, template.ingredients),
            };
          },
          [ACT.DATA, 'CREATE', `Memasang template ${name}: ${added.products} produk/paket, ${added.ingredients} bahan`],
        );
        return { ok: true, added };
      },

      /** Hapus semua data bertanda isSample. */
      removeSampleData() {
        const counts = {
          products: state.products.filter((item) => item.isSample).length,
          ingredients: state.ingredients.filter((item) => item.isSample).length,
          fixedCosts: state.fixedCosts.filter((item) => item.isSample).length,
          transactions: state.transactions.filter((item) => item.isSample).length,
          cashEntries: state.cashEntries.filter((item) => item.isSample).length,
        };
        const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
        if (total === 0) return { ok: false, counts, total };
        commit(withoutSamples, [ACT.DATA, 'DELETE', `Menghapus ${total} data contoh`]);
        return { ok: true, counts, total };
      },

      /** Muat ulang data contoh (hanya menambah yang belum ada). */
      loadSampleData() {
        const sample = createSampleRecords(new Date());
        commit(
          (current) => {
            const categoryIds = new Set(current.categories.map((item) => item.id));
            const missingCategories = createDefaultCategories().filter((item) => !categoryIds.has(item.id));
            return {
              ...current,
              categories: [...current.categories, ...missingCategories],
              products: addMissingById(current.products, sample.products),
              ingredients: addMissingById(current.ingredients, sample.ingredients),
              fixedCosts: addMissingById(current.fixedCosts, sample.fixedCosts),
              transactions: addMissingById(current.transactions, sample.transactions),
              cashEntries: addMissingById(current.cashEntries, sample.cashEntries),
            };
          },
          [ACT.DATA, 'CREATE', 'Memuat data contoh'],
        );
      },

      /** Hapus seluruh data; kategori & pengaturan dikembalikan ke default. */
      resetAllData() {
        commit(
          (current) => ({
            ...current,
            products: [],
            ingredients: [],
            fixedCosts: [],
            transactions: [],
            cashEntries: [],
            categories: createDefaultCategories(),
            settings: normalizeSettings({ theme: current.settings.theme }),
            activityLogs: [],
            appMetadata: normalizeMetadata({ seeded: true, createdAt: nowIso(), lastBackupAt: current.appMetadata.lastBackupAt }),
          }),
          [ACT.DATA, 'RESET', 'Mereset seluruh data aplikasi'],
        );
      },

      /** Terapkan data backup yang SUDAH divalidasi. */
      restoreData(validatedData, mode = 'replace') {
        commit(
          // Gabungkan dengan state saat ini agar field non-data (status, error) tetap ada.
          (current) => ({ ...current, ...applyRestore(current, validatedData, mode) }),
          [ACT.DATA, 'RESTORE', mode === 'merge' ? 'Menggabungkan data dari file backup' : 'Memulihkan seluruh data dari file backup'],
        );
      },

      markBackupCreated() {
        commit(
          (current) => ({ ...current, appMetadata: { ...current.appMetadata, lastBackupAt: nowIso() } }),
          [ACT.DATA, 'BACKUP', 'Membuat file backup JSON'],
        );
      },

      logActivity(category, action, message) {
        commit((current) => current, [category, action, message]);
      },
    };
    return api;
  }, [state, commit]);

  /* --------------------------- Data turunan --------------------------- */
  const enrichedProducts = useMemo(() => enrichProducts(state.products, state.settings), [state.products, state.settings]);

  const lookups = useMemo(() => {
    const categoryById = new Map(state.categories.map((category) => [category.id, category]));
    return {
      productById: new Map(state.products.map((product) => [product.id, product])),
      ingredientById: new Map(state.ingredients.map((ingredient) => [ingredient.id, ingredient])),
      categoryById,
      categoryName: (id) => categoryById.get(id)?.name || 'Tanpa kategori',
      categoriesOf: (type) => state.categories.filter((category) => category.type === type),
    };
  }, [state.products, state.ingredients, state.categories]);

  const value = useMemo(
    () => ({ ...state, actions, enrichedProducts, lookups, storageUsage, resolvedTheme, isPersistent: repository.isPersistent(), reload: load }),
    [state, actions, enrichedProducts, lookups, storageUsage, resolvedTheme, repository, load],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const context = useContext(AppDataContext);
  if (!context) throw new Error('useAppData harus dipakai di dalam AppDataProvider.');
  return context;
}
