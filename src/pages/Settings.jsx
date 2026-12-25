import { useMemo, useState } from 'react';
import { Check, FolderTree, Monitor, Moon, Pencil, Plus, RotateCcw, Ruler, Save, ShoppingBag, SlidersHorizontal, Store, Sun, Trash, X } from 'lucide-react';
import { useAppData } from '../context/AppDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { useDocumentTitle, useUnsavedChangesGuard } from '../hooks/usePageHelpers.js';
import { Card, CardBody, CardHeader, PageHeader } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { NumberInput, SegmentedControl, Select, TextInput, Toggle } from '../components/common/FormControls.jsx';
import { Tabs } from '../components/common/Tabs.jsx';
import { Badge } from '../components/common/Badge.jsx';
import { SecurityCard } from '../components/auth/SecurityCard.jsx';
import {
  CATEGORY_TYPE_LABELS,
  DATE_FORMATS,
  DEFAULT_SETTINGS,
  PRICING_METHODS,
  ROUNDING_MODES,
  ROUNDING_STEPS,
  YIELD_UNITS,
} from '../config/constants.js';
import { getGroupedUnitOptions } from '../utils/unitConversion.js';
import { formatRupiah } from '../utils/currency.js';

const UNIT_OPTIONS = getGroupedUnitOptions();
const THEME_ICONS = { light: Sun, dark: Moon, system: Monitor };
const CATEGORY_TABS = Object.entries(CATEGORY_TYPE_LABELS).map(([value, label]) => ({ value, label: label.replace('Kategori ', '') }));

/** Kelola kategori satu jenis: tambah, ganti nama, hapus (ditolak bila masih dipakai). */
function CategoryManager() {
  const { lookups, products, ingredients, fixedCosts, cashEntries, actions } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();
  const [type, setType] = useState('product');
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState(null); // { id, name }
  const categories = lookups.categoriesOf(type);

  const usage = useMemo(() => {
    const map = new Map();
    const add = (id) => id && map.set(id, (map.get(id) || 0) + 1);
    products.forEach((item) => add(item.categoryId));
    ingredients.forEach((item) => add(item.categoryId));
    fixedCosts.forEach((item) => add(item.categoryId));
    cashEntries.forEach((item) => add(item.categoryId));
    return map;
  }, [products, ingredients, fixedCosts, cashEntries]);

  const handleAdd = (event) => {
    event.preventDefault();
    const result = actions.addCategory(newName, type);
    if (result.ok) {
      toast.success(`Kategori "${result.category.name}" ditambahkan.`);
      setNewName('');
    } else toast.error(result.error);
  };

  const handleRename = () => {
    const result = actions.renameCategory(editing.id, editing.name);
    if (result.ok) {
      toast.success('Nama kategori diperbarui.');
      setEditing(null);
    } else toast.error(result.error);
  };

  const handleDelete = async (category) => {
    const ok = await confirm({ title: `Hapus kategori "${category.name}"?`, message: 'Kategori yang masih dipakai data lain tidak dapat dihapus.', confirmText: 'Hapus kategori' });
    if (!ok) return;
    const result = actions.deleteCategory(category.id);
    if (result.ok) toast.success(`Kategori "${category.name}" dihapus.`);
    else toast.error(result.error);
  };

  return (
    <Card>
      <CardHeader title="Kategori" description="Kategori produk, bahan, biaya operasional, pemasukan, dan pengeluaran." icon={FolderTree} />
      <div className="px-4 sm:px-5">
        <Tabs
          tabs={CATEGORY_TABS}
          value={type}
          onChange={(value) => {
            setType(value);
            setEditing(null);
          }}
          label="Jenis kategori"
        />
      </div>
      <CardBody className="space-y-4">
        <form onSubmit={handleAdd} className="flex gap-2">
          <input className="form-control" value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Nama kategori baru" maxLength={60} aria-label="Nama kategori baru" />
          <Button type="submit" icon={Plus} disabled={!newName.trim()}>
            Tambah
          </Button>
        </form>
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {categories.length === 0 && <li className="px-3 py-4 text-sm text-slate-500 dark:text-slate-400">Belum ada kategori.</li>}
          {categories.map((category) => {
            const count = usage.get(category.id) || 0;
            const isEditing = editing?.id === category.id;
            return (
              <li key={category.id} className="flex items-center gap-2 px-3 py-2">
                {isEditing ? (
                  <form
                    className="flex flex-1 items-center gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      handleRename();
                    }}
                  >
                    <input
                      className="form-control h-8"
                      value={editing.name}
                      onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                      maxLength={60}
                      aria-label={`Nama baru untuk ${category.name}`}
                      autoFocus
                    />
                    <Button type="submit" size="icon-sm" icon={Check} aria-label="Simpan nama" />
                    <Button variant="ghost" size="icon-sm" icon={X} onClick={() => setEditing(null)} aria-label="Batal ubah nama" />
                  </form>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate text-sm text-slate-800 dark:text-slate-200">{category.name}</span>
                    {count > 0 && <Badge>{count} data</Badge>}
                    <Button variant="ghost" size="icon-sm" icon={Pencil} onClick={() => setEditing({ id: category.id, name: category.name })} aria-label={`Ubah nama ${category.name}`} title="Ubah nama" />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      icon={Trash}
                      onClick={() => handleDelete(category)}
                      disabled={count > 0}
                      aria-label={`Hapus ${category.name}`}
                      title={count > 0 ? 'Masih dipakai, tidak bisa dihapus' : 'Hapus'}
                      className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50"
                    />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </CardBody>
    </Card>
  );
}

export default function Settings() {
  useDocumentTitle('Pengaturan');
  const { settings, actions } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();
  const [draft, setDraft] = useState(() => structuredClone(settings));
  const [errors, setErrors] = useState({});
  const isDirty = useMemo(() => JSON.stringify({ ...draft, theme: null }) !== JSON.stringify({ ...settings, theme: null }), [draft, settings]);
  const { allowNavigation } = useUnsavedChangesGuard(isDirty);

  const update = (patch) => {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      Object.keys(patch).forEach((key) => delete next[key]);
      return next;
    });
  };
  const updateMarketplace = (patch) => {
    setDraft((current) => ({ ...current, defaultMarketplace: { ...current.defaultMarketplace, ...patch } }));
    setErrors((current) => {
      const next = { ...current };
      Object.keys(patch).forEach((key) => delete next[`defaultMarketplace.${key}`]);
      return next;
    });
  };

  const handleSave = (event) => {
    event?.preventDefault();
    const result = actions.updateSettings({ ...draft, theme: settings.theme });
    if (!result.ok) {
      setErrors(result.errors);
      toast.error('Periksa kembali isian yang ditandai.');
      return;
    }
    allowNavigation();
    setDraft(structuredClone(result.settings));
    toast.success('Pengaturan disimpan.');
  };

  const handleResetDefaults = async () => {
    const ok = await confirm({
      title: 'Kembalikan pengaturan default?',
      message: 'Nama usaha dan kategori tidak diubah. Nilai default harga, pembulatan, marketplace, dan satuan dikembalikan seperti semula (belum tersimpan sampai Anda klik Simpan).',
      confirmText: 'Kembalikan default',
      tone: 'primary',
    });
    if (!ok) return;
    setDraft((current) => ({ ...structuredClone(DEFAULT_SETTINGS), appName: current.appName, businessName: current.businessName, theme: settings.theme }));
    setErrors({});
  };

  const marketplace = draft.defaultMarketplace;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan"
        description="Nilai default untuk produk baru, format tampilan, tema, dan kategori."
        badge={isDirty ? <Badge tone="amber">Belum disimpan</Badge> : null}
        actions={
          <>
            <Button variant="ghost" icon={RotateCcw} onClick={handleResetDefaults}>
              Default
            </Button>
            <Button icon={Save} onClick={handleSave} disabled={!isDirty}>
              Simpan pengaturan
            </Button>
          </>
        }
      />

      <form onSubmit={handleSave} className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Umum" icon={Store} />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Nama aplikasi" required value={draft.appName} onChange={(appName) => update({ appName })} error={errors.appName} maxLength={60} />
            <TextInput label="Nama usaha" value={draft.businessName} onChange={(businessName) => update({ businessName })} maxLength={80} />
            <Select label="Format tanggal" value={draft.dateFormat} onChange={(dateFormat) => update({ dateFormat })} options={DATE_FORMATS} />
            <TextInput label="Mata uang" value="Rupiah (IDR) — Rp 1.250.000" disabled readOnly />
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Tema tampilan</p>
              <SegmentedControl
                label="Tema tampilan"
                value={settings.theme}
                onChange={(theme) => actions.setTheme(theme)}
                options={[
                  { value: 'light', label: 'Terang', icon: THEME_ICONS.light },
                  { value: 'dark', label: 'Gelap', icon: THEME_ICONS.dark },
                  { value: 'system', label: 'Ikuti sistem', icon: THEME_ICONS.system },
                ]}
              />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Tema langsung diterapkan & disimpan.</p>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Perhitungan HPP & harga jual" icon={SlidersHorizontal} />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Toggle
              className="rounded-lg border border-slate-200 p-3 sm:col-span-2 dark:border-slate-700"
              checked={draft.includeOverhead}
              onChange={(includeOverhead) => update({ includeOverhead })}
              label="Hitung biaya overhead di HPP"
              description={
                draft.includeOverhead
                  ? 'Aktif: bagian “Biaya Overhead” tampil di kalkulator dan ikut menambah HPP.'
                  : 'Nonaktif: bagian “Biaya Overhead” disembunyikan dan tidak dihitung. Catat gaji, listrik, sewa, dan wifi di Biaya Operasional (dipakai untuk BEP).'
              }
            />
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Metode default</p>
              <SegmentedControl label="Metode harga default" value={draft.defaultPricingMethod} onChange={(defaultPricingMethod) => update({ defaultPricingMethod })} options={PRICING_METHODS} />
            </div>
            <NumberInput label="Default target margin" term="margin" suffix="%" value={draft.defaultTargetMarginPct} onChange={(defaultTargetMarginPct) => update({ defaultTargetMarginPct })} error={errors.defaultTargetMarginPct} />
            <NumberInput label="Default markup" term="markup" suffix="%" value={draft.defaultMarkupPct} onChange={(defaultMarkupPct) => update({ defaultMarkupPct })} error={errors.defaultMarkupPct} />
            <Select
              label="Pembulatan default"
              term="rounding"
              value={String(draft.roundingStep)}
              onChange={(value) => update({ roundingStep: Number(value) })}
              options={ROUNDING_STEPS.map((option) => ({ value: String(option.value), label: option.label }))}
            />
            <Select label="Arah pembulatan" value={draft.roundingMode} onChange={(roundingMode) => update({ roundingMode })} options={ROUNDING_MODES} />
            <NumberInput
              label="Ambang margin tipis"
              suffix="%"
              value={draft.lowMarginThreshold}
              onChange={(lowMarginThreshold) => update({ lowMarginThreshold })}
              error={errors.lowMarginThreshold}
              hint="Produk dengan margin bersih di bawah angka ini ditandai “Margin tipis”."
              className="sm:col-span-2"
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Default marketplace" description="Dipakai saat mengaktifkan marketplace di produk baru." icon={ShoppingBag} term="platformFee" />
          <CardBody className="grid gap-4 sm:grid-cols-3">
            <NumberInput label="Biaya admin" suffix="%" value={marketplace.adminFeePct} onChange={(adminFeePct) => updateMarketplace({ adminFeePct })} error={errors['defaultMarketplace.adminFeePct']} />
            <NumberInput label="Biaya pembayaran" suffix="%" value={marketplace.paymentFeePct} onChange={(paymentFeePct) => updateMarketplace({ paymentFeePct })} error={errors['defaultMarketplace.paymentFeePct']} />
            <NumberInput label="Layanan lain" suffix="%" value={marketplace.otherFeePct} onChange={(otherFeePct) => updateMarketplace({ otherFeePct })} error={errors['defaultMarketplace.otherFeePct']} />
            <NumberInput
              label="Biaya tetap / transaksi"
              prefix="Rp"
              value={marketplace.fixedFeePerTransaction}
              onChange={(fixedFeePerTransaction) => updateMarketplace({ fixedFeePerTransaction })}
              error={errors['defaultMarketplace.fixedFeePerTransaction']}
              maxFractionDigits={0}
            />
            <NumberInput
              label="Unit / transaksi"
              term="unitsPerTransaction"
              value={marketplace.unitsPerTransaction}
              onChange={(unitsPerTransaction) => updateMarketplace({ unitsPerTransaction })}
              error={errors['defaultMarketplace.unitsPerTransaction']}
            />
            <NumberInput label="Diskon default" suffix="%" value={marketplace.discountPct} onChange={(discountPct) => updateMarketplace({ discountPct })} error={errors['defaultMarketplace.discountPct']} />
            <p className="text-xs text-slate-500 sm:col-span-3 dark:text-slate-400">
              Contoh: harga Rp 50.000 → potongan {formatRupiah(50000 * ((marketplace.adminFeePct + marketplace.paymentFeePct + marketplace.otherFeePct) / 100) + marketplace.fixedFeePerTransaction / Math.max(1, marketplace.unitsPerTransaction))} per unit.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Satuan default" icon={Ruler} />
          <CardBody className="grid gap-4 sm:grid-cols-3">
            <Select label="Satuan hasil produksi" value={draft.defaultYieldUnit} onChange={(defaultYieldUnit) => update({ defaultYieldUnit })} options={YIELD_UNITS.map((unit) => ({ value: unit, label: unit }))} />
            <Select label="Satuan beli bahan" value={draft.defaultPurchaseUnit} onChange={(defaultPurchaseUnit) => update({ defaultPurchaseUnit })} options={UNIT_OPTIONS} />
            <Select label="Satuan pemakaian" value={draft.defaultUsageUnit} onChange={(defaultUsageUnit) => update({ defaultUsageUnit })} options={UNIT_OPTIONS} />
            <p className="text-xs text-slate-500 sm:col-span-3 dark:text-slate-400">Konversi otomatis: kg↔g, liter↔ml, lusin = 12 pcs, kodi = 20 pcs. Satuan beda jenis (mis. kg ke pcs) tidak dikonversi.</p>
          </CardBody>
        </Card>
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>

      {/* Di luar <form> pengaturan: form tidak boleh bersarang, dan password punya tombol simpan sendiri. */}
      <SecurityCard />
      <CategoryManager />
    </div>
  );
}
