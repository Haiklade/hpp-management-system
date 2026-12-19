import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CalendarRange, Layers, Pencil, Plus, Receipt, Save, Trash, Wallet } from 'lucide-react';
import { useAppData } from '../context/AppDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { useDocumentTitle } from '../hooks/usePageHelpers.js';
import { sortItems, usePagination, useSort } from '../hooks/useTableControls.js';
import { Card, CardBody, CardHeader, PageHeader } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { Badge } from '../components/common/Badge.jsx';
import { EmptyState } from '../components/common/Feedback.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { NumberInput, Select, TextArea, TextInput, Toggle } from '../components/common/FormControls.jsx';
import { Pagination, SearchInput, SortableHeader, TableContainer } from '../components/common/Table.jsx';
import { StatCard } from '../components/common/DataDisplay.jsx';
import { MobileCard, MobileCardList, MobileSortSelect } from '../components/common/MobileList.jsx';
import { useChartTheme } from '../components/charts/chartTheme.js';
import { summarizeFixedCosts, toMonthlyAmount } from '../services/calculationService.js';
import { COST_PERIODS } from '../config/constants.js';
import { formatPercent, formatRupiah } from '../utils/currency.js';
import { formatDate, toDateInputValue } from '../utils/date.js';

const periodLabel = (value) => COST_PERIODS.find((period) => period.value === value)?.label || value;

const ACCESSORS = {
  name: (item) => item.name,
  category: (item) => item.categoryName,
  amount: (item) => item.amount,
  monthly: (item) => item.monthly,
  date: (item) => item.date,
};

const MOBILE_SORT_OPTIONS = [
  { key: 'monthly', direction: 'desc', label: 'Biaya per bulan terbesar' },
  { key: 'name', direction: 'asc', label: 'Nama A–Z' },
  { key: 'date', direction: 'desc', label: 'Tanggal terbaru' },
];

const DANGER_GHOST = 'text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50';

/** Saklar aktif/nonaktif biaya (tabel & kartu mobile). */
function ActiveSwitch({ cost, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={cost.isActive}
      aria-label={`${cost.isActive ? 'Nonaktifkan' : 'Aktifkan'} ${cost.name}`}
      onClick={onToggle}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${cost.isActive ? 'bg-blue-600 dark:bg-blue-500' : 'bg-slate-300 dark:bg-slate-700'}`}
    >
      <span className={`inline-block size-4 rounded-full bg-white shadow transition-transform ${cost.isActive ? 'translate-x-4.5' : 'translate-x-0.5'}`} />
    </button>
  );
}

/** Modal tambah/edit biaya tetap. */
function FixedCostModal({ cost, categories, onSave, onClose }) {
  const [draft, setDraft] = useState(
    () =>
      cost || {
        id: null,
        name: '',
        categoryId: categories[0]?.id || '',
        amount: 0,
        period: 'monthly',
        date: toDateInputValue(new Date()),
        notes: '',
        isActive: true,
      },
  );
  const [errors, setErrors] = useState({});
  const update = (patch) => {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      Object.keys(patch).forEach((key) => delete next[key]);
      return next;
    });
  };
  const submit = () => {
    const result = onSave(draft);
    if (result.ok) onClose();
    else setErrors(result.errors || {});
  };
  const monthly = toMonthlyAmount(draft.amount, draft.period);

  return (
    <Modal
      open
      onClose={onClose}
      icon={Receipt}
      title={cost ? 'Edit biaya operasional' : 'Tambah biaya operasional'}
      description="Biaya tetap yang dibayar berapa pun jumlah produksi: gaji tetap, sewa, listrik bulanan, wifi, dsb."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button icon={Save} onClick={submit}>
            Simpan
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
        <TextInput label="Nama biaya" required className="sm:col-span-2" value={draft.name} onChange={(value) => update({ name: value })} error={errors.name} maxLength={100} placeholder="Mis. Gaji karyawan produksi" />
        <Select label="Kategori" value={draft.categoryId} onChange={(value) => update({ categoryId: value })} options={categories.map((category) => ({ value: category.id, label: category.name }))} />
        <Select label="Periode" value={draft.period} onChange={(value) => update({ period: value })} options={COST_PERIODS.map((period) => ({ value: period.value, label: period.label }))} error={errors.period} />
        <NumberInput label="Nominal per periode" required prefix="Rp" value={draft.amount} onChange={(value) => update({ amount: value })} error={errors.amount} maxFractionDigits={0} hint={`Ekuivalen bulanan: ${formatRupiah(monthly)}`} term="monthlyEquivalent" />
        <TextInput label="Tanggal mulai / bayar" required type="date" value={draft.date} onChange={(value) => update({ date: value })} error={errors.date} />
        <TextArea label="Catatan" className="sm:col-span-2" rows={2} value={draft.notes} onChange={(value) => update({ notes: value })} maxLength={500} />
        <Toggle className="sm:col-span-2" checked={draft.isActive} onChange={(value) => update({ isActive: value })} label="Aktif" description="Hanya biaya aktif yang dihitung di total biaya tetap dan BEP." />
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}

export default function OperationalCosts() {
  useDocumentTitle('Biaya Operasional');
  const { fixedCosts, lookups, settings, actions } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();
  const theme = useChartTheme();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sort, toggleSort, setSort] = useSort({ key: 'monthly', direction: 'desc' });
  const [editing, setEditing] = useState(undefined); // undefined = tertutup, null = baru, objek = edit
  const categories = lookups.categoriesOf('cost');

  const summary = useMemo(() => summarizeFixedCosts(fixedCosts), [fixedCosts]);
  const byCategory = useMemo(
    () =>
      Object.entries(summary.byCategory)
        .map(([categoryId, amount]) => ({ categoryId, amount, sharePct: summary.totalMonthly > 0 ? (amount / summary.totalMonthly) * 100 : 0 }))
        .sort((a, b) => b.amount - a.amount),
    [summary],
  );

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return fixedCosts
      .map((cost) => ({ ...cost, categoryName: lookups.categoryName(cost.categoryId), monthly: toMonthlyAmount(cost.amount, cost.period) }))
      .filter((cost) => {
        if (query && !`${cost.name} ${cost.categoryName} ${cost.notes}`.toLowerCase().includes(query)) return false;
        if (categoryFilter !== 'all' && cost.categoryId !== categoryFilter) return false;
        if (statusFilter === 'active' && !cost.isActive) return false;
        if (statusFilter === 'inactive' && cost.isActive) return false;
        return true;
      });
  }, [fixedCosts, lookups, search, categoryFilter, statusFilter]);

  const sorted = useMemo(() => sortItems(rows, sort, ACCESSORS), [rows, sort]);
  const pagination = usePagination(sorted, 10);

  const resetTo = (setter) => (value) => {
    setter(value);
    pagination.resetPage();
  };

  const handleSave = (draft) => {
    const result = actions.saveFixedCost(draft);
    if (result.ok) toast.success(`Biaya "${result.cost.name}" disimpan.`);
    return result;
  };

  const handleDelete = async (cost) => {
    const ok = await confirm({
      title: `Hapus biaya "${cost.name}"?`,
      message: 'Biaya ini tidak lagi dihitung di total biaya tetap dan BEP. Catatan pengeluaran yang sudah dibuat dari biaya ini tetap tersimpan.',
      confirmText: 'Hapus biaya',
    });
    if (!ok) return;
    actions.deleteFixedCost(cost.id);
    toast.success(`Biaya "${cost.name}" dihapus.`);
  };

  const handleToggle = (cost) => {
    actions.toggleFixedCost(cost.id);
    toast.info(`Biaya "${cost.name}" ${cost.isActive ? 'dinonaktifkan' : 'diaktifkan'}.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Biaya Operasional"
        description="Biaya tetap usaha (gaji, sewa, listrik, wifi, penyusutan). Total bulanannya dipakai untuk menghitung BEP."
        actions={
          <Button icon={Plus} onClick={() => setEditing(null)}>
            Tambah Biaya
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total biaya tetap / bulan" icon={CalendarClock} tone="blue" value={formatRupiah(summary.totalMonthly)} term="fixedCost" hint="Hanya biaya aktif" />
        <StatCard label="Total / tahun" icon={CalendarRange} value={formatRupiah(summary.totalYearly)} hint="Bulanan × 12" />
        <StatCard label="Biaya aktif" icon={Layers} value={`${summary.count} / ${fixedCosts.length}`} hint="Aktif / seluruh biaya" />
        <StatCard label="Biaya per hari" icon={Wallet} value={formatRupiah(summary.totalMonthly / 30)} hint="Bulanan ÷ 30 hari" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <div className="grid grid-cols-2 gap-3 border-b border-slate-200 p-4 lg:grid-cols-[1fr_200px_160px] dark:border-slate-800">
            <SearchInput value={search} onChange={resetTo(setSearch)} placeholder="Cari nama biaya…" label="Cari biaya" className="col-span-2 lg:col-span-1" />
            <select className="form-control" value={categoryFilter} onChange={(event) => resetTo(setCategoryFilter)(event.target.value)} aria-label="Filter kategori">
              <option value="all">Semua kategori</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <select className="form-control" value={statusFilter} onChange={(event) => resetTo(setStatusFilter)(event.target.value)} aria-label="Filter status">
              <option value="all">Semua status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
            <MobileSortSelect sort={sort} onChange={setSort} options={MOBILE_SORT_OPTIONS} className="col-span-2" />
          </div>
          {fixedCosts.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="Belum ada biaya operasional"
              description="Tambahkan gaji karyawan, listrik, wifi, atau sewa agar BEP bisa dihitung."
              action={
                <Button icon={Plus} onClick={() => setEditing(null)}>
                  Tambah biaya pertama
                </Button>
              }
            />
          ) : sorted.length === 0 ? (
            <EmptyState compact title="Tidak ada biaya yang cocok" description="Ubah kata kunci atau filter." />
          ) : (
            <>
              <MobileCardList label="Daftar biaya operasional">
                {pagination.pageItems.map((cost) => (
                  <MobileCard
                    key={cost.id}
                    title={<span className={cost.isActive ? '' : 'text-slate-500 dark:text-slate-400'}>{cost.name}</span>}
                    aside={<ActiveSwitch cost={cost} onToggle={() => handleToggle(cost)} />}
                    subtitle={`${cost.categoryName} · mulai ${formatDate(cost.date, settings.dateFormat)}`}
                    badges={
                      !cost.isActive || cost.isSample ? (
                        <>
                          {!cost.isActive && <Badge tone="neutral">Nonaktif</Badge>}
                          {cost.isSample && <Badge tone="violet">Contoh</Badge>}
                        </>
                      ) : null
                    }
                    facts={[
                      { label: `Nominal (${periodLabel(cost.period).toLowerCase()})`, value: formatRupiah(cost.amount) },
                      { label: 'Per bulan', value: formatRupiah(cost.monthly) },
                      ...(cost.notes ? [{ label: 'Catatan', value: <span className="font-normal">{cost.notes}</span>, wide: true }] : []),
                    ]}
                    actions={
                      <>
                        <Button variant="ghost" size="icon" icon={Trash} onClick={() => handleDelete(cost)} aria-label={`Hapus ${cost.name}`} className={DANGER_GHOST} />
                        <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditing(cost)} className="h-9">
                          Edit
                        </Button>
                      </>
                    }
                  />
                ))}
              </MobileCardList>
              <TableContainer label="Tabel biaya operasional" className="hidden md:block">
                <table className="table-base min-w-[860px]">
                  <thead>
                    <tr>
                      <SortableHeader label="Nama biaya" sortKey="name" sort={sort} onSort={toggleSort} />
                      <SortableHeader label="Kategori" sortKey="category" sort={sort} onSort={toggleSort} />
                      <SortableHeader label="Nominal" sortKey="amount" sort={sort} onSort={toggleSort} className="text-right" align="right" />
                      <th scope="col">Periode</th>
                      <SortableHeader label="Per bulan" sortKey="monthly" sort={sort} onSort={toggleSort} className="text-right" align="right" />
                      <SortableHeader label="Tanggal" sortKey="date" sort={sort} onSort={toggleSort} />
                      <th scope="col">Aktif</th>
                      <th scope="col" className="text-right">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagination.pageItems.map((cost) => (
                      <tr key={cost.id} className={cost.isActive ? '' : 'opacity-60'}>
                        <td className="max-w-64 min-w-44">
                          <span className="font-medium text-slate-900 dark:text-slate-100">{cost.name}</span>
                          {cost.isSample && (
                            <Badge tone="violet" className="ml-1.5">
                              Contoh
                            </Badge>
                          )}
                          {cost.notes && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{cost.notes}</p>}
                        </td>
                        <td className="whitespace-nowrap">{cost.categoryName}</td>
                        <td className="num text-right whitespace-nowrap">{formatRupiah(cost.amount)}</td>
                        <td className="whitespace-nowrap">{periodLabel(cost.period)}</td>
                        <td className="num text-right font-medium whitespace-nowrap">{formatRupiah(cost.monthly)}</td>
                        <td className="num whitespace-nowrap text-slate-600 dark:text-slate-400">{formatDate(cost.date, settings.dateFormat)}</td>
                        <td>
                          <ActiveSwitch cost={cost} onToggle={() => handleToggle(cost)} />
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <Button variant="ghost" size="icon-sm" icon={Pencil} onClick={() => setEditing(cost)} aria-label={`Edit ${cost.name}`} title="Edit" />
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            icon={Trash}
                            onClick={() => handleDelete(cost)}
                            aria-label={`Hapus ${cost.name}`}
                            title="Hapus"
                            className={DANGER_GHOST}
                          />
                        </td>
                      </tr>
                    ))}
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
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Per kategori" description="Ekuivalen bulanan biaya aktif" icon={Layers} />
            <CardBody>
              {byCategory.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">Belum ada biaya aktif.</p>
              ) : (
                <ul className="space-y-3">
                  {byCategory.map((item) => (
                    <li key={item.categoryId}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="truncate text-slate-700 dark:text-slate-300">{lookups.categoryName(item.categoryId)}</span>
                        <span className="num shrink-0 font-medium text-slate-900 dark:text-slate-100">
                          {formatRupiah(item.amount)}
                          <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">{formatPercent(item.sharePct, { digits: 0 })}</span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className="h-full rounded-full" style={{ width: `${Math.max(2, item.sharePct)}%`, background: theme.series[0] }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardBody className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <p className="font-medium text-slate-900 dark:text-slate-100">Sudah bayar bulan ini?</p>
              <p>Catat biaya rutin aktif sebagai pengeluaran kas dalam sekali klik agar saldo usaha tetap akurat.</p>
              <Link to="/kas" className="inline-flex items-center gap-1.5 font-medium text-blue-600 hover:underline dark:text-blue-400">
                <Wallet className="size-4" aria-hidden="true" />
                Buka Pemasukan & Pengeluaran
              </Link>
            </CardBody>
          </Card>
        </div>
      </div>

      {editing !== undefined && <FixedCostModal cost={editing} categories={categories} onSave={handleSave} onClose={() => setEditing(undefined)} />}
    </div>
  );
}
