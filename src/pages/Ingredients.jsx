import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { History, Info, Pencil, Plus, Save, Tag, Trash, Wheat } from 'lucide-react';
import { useAppData } from '../context/AppDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { useDocumentTitle } from '../hooks/usePageHelpers.js';
import { sortItems, usePagination, useSort } from '../hooks/useTableControls.js';
import { PageHeader } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { Badge } from '../components/common/Badge.jsx';
import { Alert, EmptyState } from '../components/common/Feedback.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { NumberInput, Select, TextArea, TextInput } from '../components/common/FormControls.jsx';
import { Pagination, SearchInput, SortableHeader, TableContainer } from '../components/common/Table.jsx';
import { MobileCard, MobileCardList, MobileSortSelect } from '../components/common/MobileList.jsx';
import { ChartTooltip } from '../components/charts/ChartCard.jsx';
import { useChartTheme } from '../components/charts/chartTheme.js';
import { getIngredientUnitPrice } from '../services/entityService.js';
import { getSnapshotStatus } from '../services/productService.js';
import { formatCompactRupiah, formatNumber, formatPercent, formatRupiah } from '../utils/currency.js';
import { formatDate, formatDateTime } from '../utils/date.js';
import { getGroupedUnitOptions, getUnitShortLabel } from '../utils/unitConversion.js';

const ACCESSORS = {
  name: (item) => item.ingredient.name,
  category: (item) => item.categoryName,
  supplier: (item) => item.ingredient.supplier,
  price: (item) => item.ingredient.purchasePrice,
  unitPrice: (item) => item.unitPrice,
  updatedAt: (item) => new Date(item.ingredient.updatedAt).getTime(),
};

const MOBILE_SORT_OPTIONS = [
  { key: 'name', direction: 'asc', label: 'Nama A–Z' },
  { key: 'price', direction: 'desc', label: 'Harga beli tertinggi' },
  { key: 'updatedAt', direction: 'desc', label: 'Terakhir diperbarui' },
];

const DANGER_GHOST = 'text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50';

/** Label pemakaian bahan di produk (dipakai tabel & kartu mobile). */
function UsageBadge({ usage }) {
  if (usage.products === 0) return null;
  return (
    <Badge tone={usage.outdated > 0 ? 'amber' : 'neutral'} title={usage.outdated > 0 ? `${usage.outdated} produk memakai harga lama` : undefined}>
      {usage.products} produk{usage.outdated > 0 ? ` · ${usage.outdated} lama` : ''}
    </Badge>
  );
}

const UNIT_OPTIONS = getGroupedUnitOptions();

/** Modal tambah/edit bahan, atau mode "update harga" (hanya harga & catatan riwayat). */
function IngredientModal({ ingredient, mode = 'full', categories, onSave, onClose }) {
  const [draft, setDraft] = useState(
    () =>
      ingredient || {
        id: null,
        name: '',
        categoryId: categories[0]?.id || '',
        supplier: '',
        purchasePrice: 0,
        packageSize: 1,
        unit: 'kg',
        notes: '',
      },
  );
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState({});
  const priceOnly = mode === 'price';
  const update = (patch) => {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      Object.keys(patch).forEach((key) => delete next[key]);
      return next;
    });
  };
  const submit = () => {
    const result = onSave(draft, { note: note.trim() || undefined });
    if (result.ok) onClose();
    else setErrors(result.errors || {});
  };
  const unitPrice = getIngredientUnitPrice(draft);
  const change = ingredient && ingredient.purchasePrice > 0 ? ((draft.purchasePrice - ingredient.purchasePrice) / ingredient.purchasePrice) * 100 : null;

  return (
    <Modal
      open
      onClose={onClose}
      icon={priceOnly ? Tag : Wheat}
      title={priceOnly ? `Update harga: ${ingredient.name}` : ingredient ? 'Edit bahan baku' : 'Tambah bahan baku'}
      description={priceOnly ? 'Harga baru dicatat di riwayat. HPP produk lama tidak berubah sampai Anda memperbaruinya di kalkulator.' : 'Data master dipakai saat memilih bahan di kalkulator HPP.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button icon={Save} onClick={submit}>
            {priceOnly ? 'Simpan harga baru' : 'Simpan'}
          </Button>
        </>
      }
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {!priceOnly && (
          <>
            <TextInput label="Nama bahan" required className="sm:col-span-2" value={draft.name} onChange={(value) => update({ name: value })} error={errors.name} maxLength={100} placeholder="Mis. SLES / Texapon N70" />
            <Select label="Kategori" value={draft.categoryId} onChange={(value) => update({ categoryId: value })} options={categories.map((category) => ({ value: category.id, label: category.name }))} />
            <TextInput label="Supplier" value={draft.supplier} onChange={(value) => update({ supplier: value })} maxLength={100} placeholder="Opsional" />
          </>
        )}
        <NumberInput label="Harga beli" required prefix="Rp" value={draft.purchasePrice} onChange={(value) => update({ purchasePrice: value })} error={errors.purchasePrice} maxFractionDigits={0} />
        <div className="grid grid-cols-[1fr_120px] gap-2">
          <NumberInput label="Isi kemasan" required value={draft.packageSize} onChange={(value) => update({ packageSize: value })} error={errors.packageSize} maxFractionDigits={3} />
          <Select label="Satuan" value={draft.unit} onChange={(value) => update({ unit: value })} options={UNIT_OPTIONS} error={errors.unit} />
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm sm:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-slate-600 dark:text-slate-400">Harga per satuan</span>
            <span className="num font-semibold text-slate-900 dark:text-slate-50">
              {formatRupiah(unitPrice, { precise: true })} / {getUnitShortLabel(draft.unit)}
            </span>
          </div>
          {change !== null && Math.abs(change) > 0.001 && (
            <p className={`num mt-1 text-xs ${change > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
              {change > 0 ? 'Naik' : 'Turun'} {formatPercent(Math.abs(change))} dari harga sebelumnya ({formatRupiah(ingredient.purchasePrice)})
            </p>
          )}
        </div>
        {priceOnly || ingredient ? (
          <TextInput label="Catatan riwayat harga" className="sm:col-span-2" value={note} onChange={setNote} maxLength={160} placeholder="Mis. Harga naik dari supplier" />
        ) : null}
        {!priceOnly && <TextArea label="Catatan" className="sm:col-span-2" rows={2} value={draft.notes} onChange={(value) => update({ notes: value })} maxLength={500} />}
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}

/** Riwayat harga bahan: grafik + tabel. */
function HistoryModal({ ingredient, usage, dateFormat, onClose }) {
  const theme = useChartTheme();
  const history = ingredient.priceHistory.map((entry) => ({
    ...entry,
    label: formatDate(entry.date, 'short'),
    unitPrice: getIngredientUnitPrice(entry),
  }));
  return (
    <Modal open onClose={onClose} size="lg" icon={History} title={`Riwayat harga: ${ingredient.name}`} description={`Harga per ${getUnitShortLabel(ingredient.unit)} dari waktu ke waktu.`}>
      <div className="space-y-4">
        {history.length > 1 && (
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={theme.grid} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} />
                <YAxis tickFormatter={formatCompactRupiah} tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} axisLine={false} width={80} />
                <Tooltip content={<ChartTooltip formatter={(value) => formatRupiah(value)} />} cursor={{ stroke: theme.axis }} />
                <Line type="monotone" dataKey="purchasePrice" name="Harga beli" stroke={theme.series[0]} strokeWidth={2} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th scope="col">Tanggal</th>
                <th scope="col" className="text-right">
                  Harga beli
                </th>
                <th scope="col" className="text-right">
                  Isi
                </th>
                <th scope="col" className="text-right">
                  Per satuan
                </th>
                <th scope="col">Catatan</th>
              </tr>
            </thead>
            <tbody>
              {[...history].reverse().map((entry) => (
                <tr key={entry.id}>
                  <td className="num whitespace-nowrap">{formatDateTime(entry.date, dateFormat)}</td>
                  <td className="num text-right">{formatRupiah(entry.purchasePrice)}</td>
                  <td className="num text-right whitespace-nowrap">
                    {formatNumber(entry.packageSize)} {getUnitShortLabel(entry.unit)}
                  </td>
                  <td className="num text-right">{formatRupiah(entry.unitPrice, { precise: true })}</td>
                  <td className="text-slate-600 dark:text-slate-400">{entry.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Alert tone="info" icon={Info}>
          Dipakai di <strong>{usage.products}</strong> produk. {usage.outdated > 0 ? `${usage.outdated} produk masih memakai harga lama (snapshot) — buka produk di kalkulator lalu klik "perbarui" pada baris bahan.` : 'Semua produk sudah memakai harga terbaru.'}
        </Alert>
      </div>
    </Modal>
  );
}

export default function Ingredients() {
  useDocumentTitle('Master Bahan Baku');
  const { ingredients, products, lookups, settings, actions } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sort, toggleSort, setSort] = useSort({ key: 'name', direction: 'asc' });
  const [editor, setEditor] = useState(null); // { ingredient, mode }
  const [historyId, setHistoryId] = useState(null);
  const categories = lookups.categoriesOf('ingredient');

  /** Pemakaian bahan di produk & jumlah produk yang masih memakai harga snapshot lama. */
  const usageById = useMemo(() => {
    const map = new Map();
    products.forEach((product) => {
      const seen = new Set();
      [...product.materials, ...product.packaging].forEach((line) => {
        if (!line.ingredientId) return;
        const usage = map.get(line.ingredientId) || { products: 0, outdated: 0 };
        if (!seen.has(line.ingredientId)) {
          usage.products += 1;
          seen.add(line.ingredientId);
          if (getSnapshotStatus(line, lookups.ingredientById)?.type === 'outdated') usage.outdated += 1;
        }
        map.set(line.ingredientId, usage);
      });
    });
    return map;
  }, [products, lookups.ingredientById]);

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return ingredients
      .map((ingredient) => ({
        ingredient,
        categoryName: lookups.categoryName(ingredient.categoryId),
        unitPrice: getIngredientUnitPrice(ingredient),
        usage: usageById.get(ingredient.id) || { products: 0, outdated: 0 },
      }))
      .filter(({ ingredient, categoryName }) => {
        if (query && !`${ingredient.name} ${ingredient.supplier} ${categoryName}`.toLowerCase().includes(query)) return false;
        if (categoryFilter !== 'all' && ingredient.categoryId !== categoryFilter) return false;
        return true;
      });
  }, [ingredients, lookups, usageById, search, categoryFilter]);

  const sorted = useMemo(() => sortItems(rows, sort, ACCESSORS), [rows, sort]);
  const pagination = usePagination(sorted, 10);
  const outdatedTotal = useMemo(() => Array.from(usageById.values()).reduce((sum, usage) => sum + usage.outdated, 0), [usageById]);
  const historyItem = historyId ? ingredients.find((item) => item.id === historyId) : null;

  const resetTo = (setter) => (value) => {
    setter(value);
    pagination.resetPage();
  };

  const handleSave = (draft, options) => {
    const result = actions.saveIngredient(draft, options);
    if (result.ok) toast.success(`Bahan "${result.ingredient.name}" disimpan.`);
    return result;
  };

  const handleDelete = async ({ ingredient, usage }) => {
    const ok = await confirm({
      title: `Hapus bahan "${ingredient.name}"?`,
      message:
        usage.products > 0
          ? `Bahan ini dipakai di ${usage.products} produk. HPP produk tersebut TIDAK berubah (harga tersimpan sebagai snapshot), tetapi baris bahan tidak lagi terhubung ke master.`
          : 'Bahan akan dihapus permanen dari master beserta riwayat harganya.',
      confirmText: 'Hapus bahan',
    });
    if (!ok) return;
    actions.deleteIngredient(ingredient.id);
    toast.success(`Bahan "${ingredient.name}" dihapus.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Master Bahan Baku"
        description="Daftar harga bahan & kemasan (termasuk bahan kimia seperti SLES, pewangi, silikon). Dipilih langsung di kalkulator HPP."
        actions={
          <Button icon={Plus} onClick={() => setEditor({ ingredient: null, mode: 'full' })}>
            Tambah Bahan
          </Button>
        }
      />

      {outdatedTotal > 0 && (
        <Alert tone="warning" icon={Info} title="Ada produk yang masih memakai harga bahan lama">
          {outdatedTotal} pemakaian bahan di produk berbeda dengan harga master saat ini. Ini disengaja (snapshot) agar HPP lama tidak berubah otomatis. Perbarui
          lewat kalkulator bila ingin memakai harga terbaru.
        </Alert>
      )}

      <div className="card">
        <div className="grid grid-cols-2 gap-3 border-b border-slate-200 p-4 md:grid-cols-[1fr_240px] dark:border-slate-800">
          <SearchInput value={search} onChange={resetTo(setSearch)} placeholder="Cari nama bahan, supplier…" label="Cari bahan" className="col-span-2 md:col-span-1" />
          <MobileSortSelect sort={sort} onChange={setSort} options={MOBILE_SORT_OPTIONS} />
          <select className="form-control" value={categoryFilter} onChange={(event) => resetTo(setCategoryFilter)(event.target.value)} aria-label="Filter kategori bahan">
            <option value="all">Semua kategori</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        {ingredients.length === 0 ? (
          <EmptyState
            icon={Wheat}
            title="Belum ada bahan baku"
            description="Tambahkan bahan & kemasan beserta harga belinya agar kalkulator bisa menghitung otomatis."
            action={
              <Button icon={Plus} onClick={() => setEditor({ ingredient: null, mode: 'full' })}>
                Tambah bahan pertama
              </Button>
            }
          />
        ) : sorted.length === 0 ? (
          <EmptyState compact title="Tidak ada bahan yang cocok" description="Ubah kata kunci atau filter kategori." />
        ) : (
          <>
            <MobileCardList label="Daftar bahan baku">
              {pagination.pageItems.map((row) => {
                const { ingredient, categoryName, unitPrice, usage } = row;
                const unit = getUnitShortLabel(ingredient.unit);
                return (
                  <MobileCard
                    key={ingredient.id}
                    title={ingredient.name}
                    aside={formatRupiah(ingredient.purchasePrice)}
                    subtitle={[categoryName, ingredient.supplier].filter(Boolean).join(' · ')}
                    badges={
                      ingredient.isSample || usage.products > 0 ? (
                        <>
                          <UsageBadge usage={usage} />
                          {ingredient.isSample && <Badge tone="violet">Contoh</Badge>}
                        </>
                      ) : null
                    }
                    facts={[
                      { label: 'Isi kemasan', value: `${formatNumber(ingredient.packageSize)} ${unit}` },
                      { label: 'Harga per satuan', value: `${formatRupiah(unitPrice, { precise: true })} /${unit}` },
                    ]}
                    actions={
                      <>
                        <Button variant="ghost" size="icon" icon={Trash} onClick={() => handleDelete(row)} aria-label={`Hapus ${ingredient.name}`} className={DANGER_GHOST} />
                        <Button variant="ghost" size="icon" icon={History} onClick={() => setHistoryId(ingredient.id)} aria-label={`Riwayat harga ${ingredient.name}`} />
                        <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditor({ ingredient, mode: 'full' })} className="h-9">
                          Edit
                        </Button>
                        <Button variant="secondary" size="sm" icon={Tag} onClick={() => setEditor({ ingredient, mode: 'price' })} className="h-9">
                          Update harga
                        </Button>
                      </>
                    }
                  />
                );
              })}
            </MobileCardList>
            <TableContainer label="Tabel bahan baku" className="hidden md:block">
              <table className="table-base min-w-[960px]">
                <thead>
                  <tr>
                    <SortableHeader label="Nama bahan" sortKey="name" sort={sort} onSort={toggleSort} />
                    <SortableHeader label="Kategori" sortKey="category" sort={sort} onSort={toggleSort} />
                    <SortableHeader label="Supplier" sortKey="supplier" sort={sort} onSort={toggleSort} />
                    <SortableHeader label="Harga beli" sortKey="price" sort={sort} onSort={toggleSort} className="text-right" align="right" />
                    <th scope="col" className="text-right">
                      Isi
                    </th>
                    <SortableHeader label="Per satuan" sortKey="unitPrice" sort={sort} onSort={toggleSort} className="text-right" align="right" />
                    <th scope="col">Dipakai</th>
                    <SortableHeader label="Diperbarui" sortKey="updatedAt" sort={sort} onSort={toggleSort} />
                    <th scope="col" className="text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagination.pageItems.map((row) => {
                    const { ingredient, categoryName, unitPrice, usage } = row;
                    return (
                      <tr key={ingredient.id}>
                        <td className="max-w-64 min-w-48">
                          <span className="font-medium text-slate-900 dark:text-slate-100">{ingredient.name}</span>
                          {ingredient.isSample && (
                            <Badge tone="violet" className="ml-1.5">
                              Contoh
                            </Badge>
                          )}
                        </td>
                        <td className="whitespace-nowrap">{categoryName}</td>
                        <td className="whitespace-nowrap text-slate-600 dark:text-slate-400">{ingredient.supplier || '—'}</td>
                        <td className="num text-right font-medium whitespace-nowrap">{formatRupiah(ingredient.purchasePrice)}</td>
                        <td className="num text-right whitespace-nowrap">
                          {formatNumber(ingredient.packageSize)} {getUnitShortLabel(ingredient.unit)}
                        </td>
                        <td className="num text-right whitespace-nowrap">
                          {formatRupiah(unitPrice, { precise: true })}
                          <span className="text-xs text-slate-500 dark:text-slate-400"> /{getUnitShortLabel(ingredient.unit)}</span>
                        </td>
                        <td className="whitespace-nowrap">
                          {usage.products > 0 ? <UsageBadge usage={usage} /> : <span className="text-xs text-slate-500 dark:text-slate-400">—</span>}
                        </td>
                        <td className="num whitespace-nowrap text-slate-600 dark:text-slate-400">{formatDate(ingredient.updatedAt, settings.dateFormat)}</td>
                        <td className="text-right whitespace-nowrap">
                          <Button variant="ghost" size="icon-sm" icon={Tag} onClick={() => setEditor({ ingredient, mode: 'price' })} aria-label={`Update harga ${ingredient.name}`} title="Update harga" />
                          <Button variant="ghost" size="icon-sm" icon={History} onClick={() => setHistoryId(ingredient.id)} aria-label={`Riwayat harga ${ingredient.name}`} title="Riwayat harga" />
                          <Button variant="ghost" size="icon-sm" icon={Pencil} onClick={() => setEditor({ ingredient, mode: 'full' })} aria-label={`Edit ${ingredient.name}`} title="Edit" />
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            icon={Trash}
                            onClick={() => handleDelete(row)}
                            aria-label={`Hapus ${ingredient.name}`}
                            title="Hapus"
                            className={DANGER_GHOST}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableContainer>
            <Pagination
              page={pagination.page}
              pageCount={pagination.pageCount}
              total={pagination.total}
              pageSize={pagination.pageSize}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
            />
          </>
        )}
      </div>

      {editor && (
        <IngredientModal
          key={editor.ingredient?.id || 'new'}
          ingredient={editor.ingredient}
          mode={editor.mode}
          categories={categories}
          onSave={handleSave}
          onClose={() => setEditor(null)}
        />
      )}
      {historyItem && (
        <HistoryModal ingredient={historyItem} usage={usageById.get(historyItem.id) || { products: 0, outdated: 0 }} dateFormat={settings.dateFormat} onClose={() => setHistoryId(null)} />
      )}
    </div>
  );
}
