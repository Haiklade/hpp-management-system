import { useRef, useState } from 'react';
import {
  CircleCheck,
  CircleX,
  DatabaseBackup,
  Download,
  FileUp,
  FlaskConical,
  HardDrive,
  History,
  Info,
  RotateCcw,
  Sparkles,
  Trash,
  TriangleAlert,
  Upload,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { useDocumentTitle } from '../hooks/usePageHelpers.js';
import { Card, CardBody, CardHeader, PageHeader } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { Alert } from '../components/common/Feedback.jsx';
import { SegmentedControl } from '../components/common/FormControls.jsx';
import { StatCard } from '../components/common/DataDisplay.jsx';
import { SteamWashTemplateCard } from '../components/templates/SteamWashTemplateCard.jsx';
import { AdminOnly } from '../context/LockContext.jsx';
import { createBackup, countRecords, validateBackup } from '../services/backupService.js';
import { buildFilename, downloadBlob } from '../services/exportService.js';
import { COLLECTION_LABELS, MAX_BACKUP_FILE_BYTES } from '../config/constants.js';
import { formatNumber } from '../utils/currency.js';
import { formatDateTime, formatRelativeTime } from '../utils/date.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Daftar jumlah data per koleksi. */
function CountList({ counts }) {
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {Object.entries(COLLECTION_LABELS).map(([key, label]) => (
        <div key={key} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
          <dt className="text-xs text-slate-600 dark:text-slate-400">{label}</dt>
          <dd className="num text-sm font-semibold text-slate-900 dark:text-slate-100">{formatNumber(counts[key] || 0)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function BackupRestore() {
  useDocumentTitle('Backup & Restore');
  const appData = useAppData();
  const { appMetadata, settings, storageUsage, isPersistent, actions } = appData;
  const toast = useToast();
  const confirm = useConfirm();
  const fileInputRef = useRef(null);
  const [pending, setPending] = useState(null); // { fileName, validation }
  const [mode, setMode] = useState('replace');
  const [reading, setReading] = useState(false);

  const counts = countRecords(appData);
  const sampleCounts = {
    products: appData.products.filter((item) => item.isSample).length,
    ingredients: appData.ingredients.filter((item) => item.isSample).length,
    fixedCosts: appData.fixedCosts.filter((item) => item.isSample).length,
    transactions: appData.transactions.filter((item) => item.isSample).length,
    cashEntries: appData.cashEntries.filter((item) => item.isSample).length,
  };
  const sampleTotal = Object.values(sampleCounts).reduce((sum, value) => sum + value, 0);
  const lastBackup = appMetadata.lastBackupAt;
  const backupStale = !lastBackup || Date.now() - new Date(lastBackup).getTime() > 7 * DAY_MS;

  /** Unduh seluruh data sebagai file JSON. */
  const handleBackup = () => {
    try {
      const backup = createBackup(appData);
      downloadBlob(JSON.stringify(backup, null, 2), buildFilename(`backup-hpp-${settings.businessName}`, 'json'), 'application/json');
      actions.markBackupCreated();
      toast.success('File backup diunduh. Simpan di tempat aman (Google Drive, flashdisk, dll).');
    } catch (error) {
      toast.error(error.message || 'Gagal membuat backup.');
    }
  };

  /** Baca & validasi file — data lama belum diubah pada tahap ini. */
  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      toast.error('File terlalu besar (maksimal 25 MB).');
      return;
    }
    setReading(true);
    try {
      const text = await file.text();
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        setPending({ fileName: file.name, validation: { valid: false, errors: ['File bukan JSON yang valid (format rusak).'], warnings: [], counts: {} } });
        return;
      }
      setPending({ fileName: file.name, validation: validateBackup(json) });
    } catch (error) {
      toast.error(error.message || 'Gagal membaca file.');
    } finally {
      setReading(false);
    }
  };

  const handleRestore = async () => {
    if (!pending?.validation.valid) return;
    const ok = await confirm({
      title: mode === 'replace' ? 'Ganti semua data dengan isi backup?' : 'Gabungkan data backup?',
      message:
        mode === 'replace'
          ? 'Seluruh data saat ini (produk, bahan, biaya, transaksi, kas, kategori, pengaturan) akan DIGANTI dengan isi file backup. Disarankan membuat backup data saat ini terlebih dahulu.'
          : 'Data dari backup akan ditambahkan. Jika ID sama, data yang paling baru diperbarui yang dipakai. Pengaturan saat ini dipertahankan.',
      confirmText: mode === 'replace' ? 'Ganti semua data' : 'Gabungkan',
      requireText: mode === 'replace' ? 'PULIHKAN' : undefined,
      tone: mode === 'replace' ? 'danger' : 'primary',
    });
    if (!ok) return;
    actions.restoreData(pending.validation.data, mode);
    setPending(null);
    toast.success(mode === 'replace' ? 'Data berhasil dipulihkan dari backup.' : 'Data backup berhasil digabungkan.');
  };

  const handleRemoveSamples = async () => {
    const ok = await confirm({
      title: 'Hapus semua data contoh?',
      message: `${sampleTotal} data bertanda "Contoh" akan dihapus. Data yang Anda buat atau ubah sendiri tidak ikut terhapus. Kategori dan pengaturan tetap.`,
      confirmText: 'Hapus data contoh',
    });
    if (!ok) return;
    const result = actions.removeSampleData();
    if (result.ok) toast.success(`${result.total} data contoh dihapus.`);
    else toast.info('Tidak ada data contoh yang tersisa.');
  };

  const handleLoadSamples = () => {
    actions.loadSampleData();
    toast.success('Data contoh dimuat (hanya yang belum ada).');
  };

  const handleReset = async () => {
    const ok = await confirm({
      title: 'Reset seluruh data aplikasi?',
      message: 'SEMUA produk, bahan, biaya, transaksi, catatan kas, dan log akan dihapus permanen. Kategori & pengaturan kembali ke default. Tindakan ini tidak bisa dibatalkan.',
      confirmText: 'Reset semua data',
      requireText: 'RESET',
    });
    if (!ok) return;
    actions.resetAllData();
    toast.success('Seluruh data telah direset.');
  };

  const validation = pending?.validation;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Backup & Restore"
        description="Data tersimpan di browser ini saja. Buat backup rutin agar data aman dan bisa dipindah ke perangkat lain."
        actions={
          <Button icon={Download} onClick={handleBackup}>
            Unduh Backup
          </Button>
        }
      />

      {backupStale && (
        <Alert tone="warning" icon={TriangleAlert} title={lastBackup ? 'Backup terakhir lebih dari 7 hari lalu' : 'Anda belum pernah membuat backup'}>
          Data di localStorage bisa hilang bila cache/riwayat browser dibersihkan. Unduh backup sekarang.
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Backup terakhir" icon={DatabaseBackup} tone={backupStale ? 'amber' : 'green'} value={lastBackup ? formatRelativeTime(lastBackup) : 'Belum pernah'} hint={lastBackup ? formatDateTime(lastBackup, settings.dateFormat) : undefined} valueClassName="text-base" />
        <StatCard label="Restore terakhir" icon={History} value={appMetadata.lastRestoreAt ? formatRelativeTime(appMetadata.lastRestoreAt) : '—'} hint={appMetadata.lastRestoreAt ? formatDateTime(appMetadata.lastRestoreAt, settings.dateFormat) : undefined} valueClassName="text-base" />
        <StatCard
          label="Penyimpanan terpakai"
          icon={HardDrive}
          tone={storageUsage.isNearLimit ? 'red' : 'blue'}
          value={`${formatNumber(storageUsage.bytes / 1024, { maximumFractionDigits: 0 })} KB`}
          hint={isPersistent ? `${formatNumber(storageUsage.ratio * 100, { maximumFractionDigits: 1 })}% dari ±5 MB` : 'Tidak tersimpan permanen'}
        />
        <StatCard label="Total data" icon={Info} value={formatNumber(Object.values(counts).reduce((sum, value) => sum + value, 0))} hint="Semua koleksi" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Buat backup" description="File JSON berisi seluruh data & pengaturan." icon={Download} />
          <CardBody className="space-y-4">
            <CountList counts={counts} />
            <Button icon={Download} onClick={handleBackup}>
              Unduh file backup (.json)
            </Button>
          </CardBody>
        </Card>

        <AdminOnly>
        <Card>
          <CardHeader title="Pulihkan dari backup" description="File divalidasi dulu; data lama tidak berubah sebelum Anda konfirmasi." icon={Upload} />
          <CardBody className="space-y-4">
            <input ref={fileInputRef} type="file" accept=".json,application/json" className="sr-only" onChange={handleFile} aria-label="Pilih file backup JSON" />
            <Button variant="secondary" icon={FileUp} loading={reading} onClick={() => fileInputRef.current?.click()}>
              Pilih file backup…
            </Button>

            {validation && (
              <div className="space-y-3">
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  File: <span className="font-medium">{pending.fileName}</span>
                  {validation.exportedAt && <span className="text-slate-500 dark:text-slate-400"> · dibuat {formatDateTime(validation.exportedAt, settings.dateFormat)}</span>}
                </p>
                {validation.valid ? (
                  <Alert tone="success" icon={CircleCheck} title="File backup valid">
                    Periksa jumlah data di bawah, pilih cara pemulihan, lalu klik Pulihkan.
                  </Alert>
                ) : (
                  <Alert tone="danger" icon={CircleX} title="File backup tidak dapat dipakai">
                    <ul className="list-disc space-y-0.5 pl-4">
                      {validation.errors.map((error) => (
                        <li key={error}>{error}</li>
                      ))}
                    </ul>
                  </Alert>
                )}
                {validation.warnings?.length > 0 && (
                  <Alert tone="warning" icon={TriangleAlert}>
                    <ul className="list-disc space-y-0.5 pl-4">
                      {validation.warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </Alert>
                )}
                {validation.valid && (
                  <>
                    <CountList counts={validation.counts} />
                    <div>
                      <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Cara pemulihan</p>
                      <SegmentedControl
                        label="Cara pemulihan"
                        value={mode}
                        onChange={setMode}
                        options={[
                          { value: 'replace', label: 'Ganti semua data' },
                          { value: 'merge', label: 'Gabungkan' },
                        ]}
                      />
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                        {mode === 'replace' ? 'Data saat ini dihapus dan diganti isi backup.' : 'Data backup ditambahkan; data dengan ID sama memakai versi terbaru. Pengaturan saat ini tetap.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant={mode === 'replace' ? 'danger' : 'primary'} icon={Upload} onClick={handleRestore}>
                        Pulihkan
                      </Button>
                      <Button variant="ghost" onClick={() => setPending(null)}>
                        Batal
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}
          </CardBody>
        </Card>
        </AdminOnly>
      </div>

      {/* Pulihkan, template, data contoh, dan reset bisa mengubah/menghapus semua data → khusus admin. */}
      <AdminOnly>
      <SteamWashTemplateCard />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Data contoh" description="Data demo bertanda “Contoh” untuk mencoba aplikasi." icon={FlaskConical} />
          <CardBody className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Saat ini ada <strong className="num text-slate-900 dark:text-slate-100">{sampleTotal}</strong> data contoh ({sampleCounts.products} produk, {sampleCounts.ingredients} bahan,{' '}
              {sampleCounts.fixedCosts} biaya, {sampleCounts.transactions} transaksi, {sampleCounts.cashEntries} catatan kas). Data contoh yang sudah Anda edit dianggap milik Anda dan tidak
              ikut terhapus.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="danger-outline" icon={Trash} onClick={handleRemoveSamples} disabled={sampleTotal === 0}>
                Hapus Semua Data Contoh
              </Button>
              <Button variant="secondary" icon={Sparkles} onClick={handleLoadSamples}>
                Muat data contoh
              </Button>
            </div>
          </CardBody>
        </Card>

        <Card className="border-red-200 dark:border-red-900/60">
          <CardHeader title="Zona berbahaya" description="Hapus seluruh data dan mulai dari awal." icon={TriangleAlert} />
          <CardBody className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">Disarankan mengunduh backup terlebih dahulu. Anda perlu mengetik RESET untuk konfirmasi.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={Download} onClick={handleBackup}>
                Backup dulu
              </Button>
              <Button variant="danger" icon={RotateCcw} onClick={handleReset}>
                Reset semua data
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>
      </AdminOnly>

      <Alert tone="info" icon={Info} title="Tentang penyimpanan">
        Aplikasi ini menyimpan data di <strong>localStorage</strong> browser (±5 MB per situs). Data tidak dikirim ke server mana pun. Data di laptop dan HP terpisah — gunakan
        backup lalu restore untuk memindahkan data antar perangkat. Mode penyamaran (incognito) tidak menyimpan data secara permanen.
      </Alert>
    </div>
  );
}
