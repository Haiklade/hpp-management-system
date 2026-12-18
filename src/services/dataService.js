/**
 * Bootstrap data aplikasi: muat dari repository, isi data contoh saat pertama kali,
 * jalankan migrasi skema, dan normalisasi struktur.
 */
import { getRepository } from './storageService.js';
import { migrateData, normalizeAllData } from './migrations.js';
import { createDefaultCategories, createSeedData } from '../data/seedData.js';

const RECORD_COLLECTIONS = ['products', 'ingredients', 'fixedCosts', 'transactions', 'cashEntries'];

/**
 * @returns {Promise<{data: object, warnings: string[], seeded: boolean, migrated: boolean}>}
 */
export async function initializeAppData(repository = getRepository(), { now = new Date() } = {}) {
  const { data, warnings } = await repository.loadAll();
  const hasRecords = RECORD_COLLECTIONS.some((name) => Array.isArray(data[name]) && data[name].length > 0);
  const isFirstRun = !data.appMetadata && !data.settings && !hasRecords;

  if (isFirstRun) {
    const seeded = normalizeAllData(createSeedData(now));
    await repository.saveMany(seeded);
    return { data: seeded, warnings, seeded: true, migrated: false };
  }

  const fromVersion = data.appMetadata?.schemaVersion ?? 0;
  const { data: migratedData, migrated } = migrateData(data, fromVersion);
  const normalized = normalizeAllData(migratedData);
  if (data.categories === undefined) normalized.categories = createDefaultCategories(now);

  const missingCollection = Object.keys(normalized).some((name) => data[name] === undefined);
  if (migrated || warnings.length > 0 || missingCollection) {
    await repository.saveMany(normalized);
  }
  return { data: normalized, warnings, seeded: false, migrated };
}
