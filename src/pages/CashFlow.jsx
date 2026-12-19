import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarCheck,
  ChartColumn,
  ChartPie,
  Pencil,
  Percent,
  Plus,
  Scale,
  Trash,
  Wallet,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { useDocumentTitle } from '../hooks/usePageHelpers.js';
import { sortItems, usePagination, useSort } from '../hooks/useTableControls.js';
import { Card, CardBody, CardHeader, PageHeader } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { Badge } from '../components/common/Badge.jsx';
import { Alert, EmptyState } from '../components/common/Feedback.jsx';
import { SegmentedControl, Toggle } from '../components/common/FormControls.jsx';
import { Pagination, SearchInput, SortableHeader, TableContainer } from '../components/common/Table.jsx';
import { ProfitValue, StatCard } from '../components/common/DataDisplay.jsx';
import { MobileCard, MobileCardList, MobileSortSelect } from '../components/common/MobileList.jsx';
import { PeriodFilter, describeRange, usePeriodFilter } from '../components/common/PeriodFilter.jsx';
import { ChartCard, ChartLegend, ChartTooltip } from '../components/charts/ChartCard.jsx';
import { useChartTheme } from '../components/charts/chartTheme.js';
import { CashEntryModal } from '../components/cash/CashEntryModal.jsx';
import { RecordFixedCostsModal } from '../components/cash/RecordFixedCostsModal.jsx';
import { buildCashflowTrend, summarizeCashflow } from '../services/analyticsService.js';
import { PAYMENT_METHODS } from '../config/constants.js';
import { formatCompactRupiah, formatPercent, formatRupiah } from '../utils/currency.js';
import { formatDate } from '../utils/date.js';

const ACCESSORS = {
  date: (entry) => `${entry.date}|${entry.createdAt}`,
  description: (entry) => entry.description,
  category: (entry) => entry.categoryName,
  amount: (entry) => (entry.type === 'income' ? entry.amount : -entry.amount),
};

const paymentLabel = (value) => PAYMENT_METHODS.find((method) => method.value === value)?.label || value;

const MOBILE_SORT_OPTIONS = [
  { key: 'date', direction: 'desc', label: 'Terbaru' },
  { key: 'date', direction: 'asc', label: 'Terlama' },
  { key: 'amount', direction: 'desc', label: 'Masuk terbesar' },
  { key: 'amount', direction: 'asc', label: 'Keluar terbesar' },
];

const DANGER_GHOST = 'text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50';

export default function CashFlow() {
  useDocumentTitle('Pemasukan & Pengeluaran');
  const { cashEntries, transactions, fixedCosts, lookups, settings, actions } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();
  const theme = useChartTheme();
  const period = usePeriodFilter('month');
  const [includeSales, setIncludeSales] = useState(true);
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sort, toggleSort, setSort] = useSort({ key: 'date', direction: 'desc' });
  const [editor, setEditor] = useState(null); // { entry, type }
  const [showRecurring, setShowRecurring] = useState(false);

  const summary = useMemo(
    () => summarizeCashflow(cashEntries, transactions, period.range, { includeSales }),
    [cashEntries, transactions, period.range, includeSales],
  );
  const trend = useMemo(() => buildCashflowTrend(cashEntries, transactions, { months: 6, includeSales }), [cashEntries, transactions, includeSales]);

  const cashCategories = useMemo(
    () => [...lookups.categoriesOf('income'), ...lookups.categoriesOf('expense')],
    [lookups],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return summary.entries
      .map((entry) => ({ ...entry, categoryName: lookups.categoryName(entry.categoryId) }))
      .filter((entry) => {
        if (typeFilter !== 'all' && entry.type !== typeFilter) return false;
        if (categoryFilter !== 'all' && entry.categoryId !== categoryFilter) return false;
        if (query && !`${entry.description} ${entry.categoryName} ${entry.notes}`.toLowerCase().includes(query)) return false;
        return true;
      });
  }, [summary.entries, lookups, typeFilter, categoryFilter, search]);

  const sorted = useMemo(() => sortItems(filtered, sort, ACCESSORS), [filtered, sort]);
  const pagination = usePagination(sorted, 10);
  const filteredTotals = useMemo(
    () =>
      filtered.reduce(
        (totals, entry) => {
          totals[entry.type] += entry.amount;
          return totals;
        },
        { income: 0, expense: 0 },
      ),
    [filtered],
  );

  const resetTo = (setter) => (value) => {
    setter(value);
    pagination.resetPage();
  };

  const handleDelete = async (entry) => {
    const ok = await confirm({
      title: `Hapus catatan "${entry.description}"?`,
      message: `${entry.type === 'income' ? 'Pemasukan' : 'Pengeluaran'} sebesar ${formatRupiah(entry.amount)} pada ${formatDate(entry.date, settings.dateFormat)} akan dihapus permanen.`,
      confirmText: 'Hapus catatan',
    });
    if (!ok) return;
    actions.deleteCashEntry(entry.id);
    toast.success('Catatan kas dihapus.');
  };

  const handleSave = (draft) => {
    const result = actions.saveCashEntry(draft);
    if (result.ok) toast.success(`${result.entry.type === 'income' ? 'Pemasukan' : 'Pengeluaran'} "${result.entry.description}" disimpan.`);
    return result;
  };

  const handleRecord = (costIds, date, categoryMap) => {
    const result = actions.recordFixedCostsAsExpenses(costIds, date, categoryMap);
    if (result.ok) {
      toast.success(`${result.created} biaya rutin dicatat sebagai pengeluaran.${result.skipped ? ` ${result.skipped} dilewati karena sudah dicatat.` : ''}`);
      setShowRecurring(false);
    } else {
      toast.warning('Tidak ada biaya yang dicatat — semua sudah tercatat bulan ini atau tidak ada yang dipilih.');
    }
  };

  const balanceTone = summary.balance > 0 ? 'green' : summary.balance < 0 ? 'red' : 'neutral';
  const periodText = describeRange(period.range, (date) => formatDate(date, settings.dateFormat));
  const hasAnyEntry = cashEntries.length > 0;
  const topExpenses = summary.expenseByCategory.slice(0, 6);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pemasukan & Pengeluaran"
        description="Catat uang masuk & keluar usaha: gaji karyawan, listrik, wifi, belanja bahan, penjualan grosir, dan lainnya."
        actions={
          <>
            <Button variant="secondary" icon={CalendarCheck} onClick={() => setShowRecurring(true)} className="max-sm:order-last max-sm:basis-full">
              Catat biaya rutin
            </Button>
            <Button variant="success" icon={ArrowDownLeft} onClick={() => setEditor({ entry: null, type: 'income' })}>
              Pemasukan
            </Button>
            <Button icon={ArrowUpRight} onClick={() => setEditor({ entry: null, type: 'expense' })}>
              Pengeluaran
            </Button>
          </>
        }
      />

      <Card>
        <CardBody className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <PeriodFilter filter={period} />
          <Toggle
            className="lg:max-w-sm"
            checked={includeSales}
            onChange={setIncludeSales}
            label="Hitung penjualan tercatat sebagai pemasukan"
            description="Pendapatan bersih dari transaksi di Analisis Keuntungan (setelah diskon & potongan marketplace)."
          />
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Total pemasukan"
          icon={ArrowDownLeft}
          tone="green"
          value={formatRupiah(summary.income)}
          hint={includeSales ? `Manual ${formatCompactRupiah(summary.manualIncome)} + penjualan ${formatCompactRupiah(summary.salesIncome)}` : 'Catatan manual saja'}
        />
        <StatCard label="Total pengeluaran" icon={ArrowUpRight} tone="red" value={formatRupiah(summary.expense)} hint={`${summary.entries.filter((entry) => entry.type === 'expense').length} catatan`} />
        <StatCard
          label="Saldo periode"
          icon={Scale}
          tone={balanceTone}
          value={<ProfitValue value={summary.balance} showSign className="font-semibold" />}
          hint={summary.balance < 0 ? 'Pengeluaran lebih besar dari pemasukan' : 'Pemasukan − pengeluaran'}
        />
        <StatCard
          label="Rasio pengeluaran"
          icon={Percent}
          tone={summary.expenseRatioPct !== null && summary.expenseRatioPct > 100 ? 'red' : 'blue'}
          value={summary.expenseRatioPct === null ? '—' : formatPercent(summary.expenseRatioPct)}
          hint="Pengeluaran ÷ pemasukan"
        />
      </div>

      {summary.balance < 0 && (
        <Alert tone="warning" icon={Wallet} title="Saldo periode ini minus">
          Pengeluaran {formatRupiah(summary.expense)} melebihi pemasukan {formatRupiah(summary.income)}. Cek biaya terbesar di bawah atau tinjau harga jual
          produk di{' '}
          <Link to="/simulasi" className="font-medium underline">
            Simulasi Harga
          </Link>
          .
        </Alert>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <ChartCard
          title="Pemasukan vs pengeluaran"
          description="6 bulan terakhir"
          icon={ChartColumn}
          empty={trend.every((month) => month.income === 0 && month.expense === 0)}
          emptyDescription="Catat pemasukan atau pengeluaran untuk melihat tren bulanan."
          table={{
            columns: [
              { key: 'label', label: 'Bulan' },
              { key: 'income', label: 'Pemasukan', align: 'right', format: (value) => formatRupiah(value) },
              { key: 'expense', label: 'Pengeluaran', align: 'right', format: (value) => formatRupiah(value) },
              { key: 'balance', label: 'Saldo', align: 'right', format: (value) => <ProfitValue value={value} /> },
            ],
            rows: trend,
          }}
          actions={
            <ChartLegend
              items={[
                { label: 'Pemasukan', color: theme.series[0] },
                { label: 'Pengeluaran', color: theme.series[1] },
              ]}
            />
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="24%">
              <CartesianGrid stroke={theme.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} />
              <YAxis tickFormatter={formatCompactRupiah} tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} axisLine={false} width={80} />
              <Tooltip
                cursor={{ fill: theme.cursor }}
                content={
                  <ChartTooltip
                    formatter={(value) => formatRupiah(value)}
                    labelFormatter={(label, payload) => {
                      const balance = payload?.[0]?.payload?.balance;
                      return `${label} · saldo ${formatRupiah(balance)}`;
                    }}
                  />
                }
              />
              <Bar dataKey="income" name="Pemasukan" fill={theme.series[0]} radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Bar dataKey="expense" name="Pengeluaran" fill={theme.series[1]} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <Card className="flex flex-col">
          <CardHeader title="Pengeluaran terbesar" description={periodText} icon={ChartPie} />
          <CardBody className="flex-1">
            {topExpenses.length === 0 ? (
              <EmptyState compact title="Belum ada pengeluaran" description="Pengeluaran pada periode ini akan diringkas per kategori di sini." />
            ) : (
              <ul className="space-y-3">
                {topExpenses.map((item) => (
                  <li key={item.categoryId}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate text-slate-700 dark:text-slate-300">{lookups.categoryName(item.categoryId)}</span>
                      <span className="num shrink-0 font-medium text-slate-900 dark:text-slate-100">
                        {formatRupiah(item.amount)}
                        <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">{formatPercent(item.sharePct, { digits: 0 })}</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(2, item.sharePct)}%`, background: theme.series[1] }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Riwayat catatan kas"
          description={`${periodText}${includeSales && summary.salesCount ? ` · ditambah ${summary.salesCount} transaksi penjualan (${formatRupiah(summary.salesIncome)})` : ''}`}
          icon={Wallet}
        />
        <div className="grid grid-cols-2 gap-3 border-b border-slate-200 p-4 md:grid-cols-[auto_1fr_220px] dark:border-slate-800">
          <SegmentedControl
            label="Filter jenis"
            value={typeFilter}
            onChange={resetTo(setTypeFilter)}
            className="col-span-2 md:col-span-1 max-md:[&>button]:flex-1"
            options={[
              { value: 'all', label: 'Semua' },
              { value: 'income', label: 'Pemasukan' },
              { value: 'expense', label: 'Pengeluaran' },
            ]}
          />
          <SearchInput value={search} onChange={resetTo(setSearch)} placeholder="Cari keterangan, kategori, catatan…" label="Cari catatan kas" className="col-span-2 md:col-span-1" />
          <MobileSortSelect sort={sort} onChange={setSort} options={MOBILE_SORT_OPTIONS} />
          <select className="form-control" value={categoryFilter} onChange={(event) => resetTo(setCategoryFilter)(event.target.value)} aria-label="Filter kategori">
            <option value="all">Semua kategori</option>
            {cashCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.type === 'income' ? '↓ ' : '↑ '}
                {category.name}
              </option>
            ))}
          </select>
        </div>

        {!hasAnyEntry ? (
          <EmptyState
            icon={Wallet}
            title="Belum ada catatan kas"
            description="Mulai catat gaji, listrik, wifi, atau belanja bahan. Biaya operasional rutin bisa dicatat sekaligus."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button icon={Plus} onClick={() => setEditor({ entry: null, type: 'expense' })}>
                  Catat pengeluaran
                </Button>
                <Button variant="secondary" icon={CalendarCheck} onClick={() => setShowRecurring(true)}>
                  Catat biaya rutin
                </Button>
              </div>
            }
          />
        ) : sorted.length === 0 ? (
          <EmptyState compact title="Tidak ada catatan yang cocok" description="Ubah periode, jenis, kategori, atau kata kunci pencarian." />
        ) : (
          <>
            <MobileCardList label="Daftar pemasukan dan pengeluaran">
              {pagination.pageItems.map((entry) => (
                <MobileCard
                  key={entry.id}
                  title={entry.description}
                  aside={<ProfitValue value={entry.type === 'income' ? entry.amount : -entry.amount} showSign className="font-semibold" />}
                  subtitle={`${formatDate(entry.date, settings.dateFormat)} · ${entry.categoryName} · ${paymentLabel(entry.paymentMethod)}`}
                  badges={
                    entry.isSample || entry.sourceFixedCostId || entry.notes ? (
                      <>
                        {entry.isSample && <Badge tone="violet">Contoh</Badge>}
                        {entry.sourceFixedCostId && <Badge tone="blue">Rutin</Badge>}
                        {entry.notes && <span className="min-w-0 truncate text-xs text-slate-500 dark:text-slate-400">{entry.notes}</span>}
                      </>
                    ) : null
                  }
                  actions={
                    <>
                      <Button variant="ghost" size="icon" icon={Trash} onClick={() => handleDelete(entry)} aria-label={`Hapus ${entry.description}`} className={DANGER_GHOST} />
                      <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditor({ entry, type: entry.type })} className="h-9">
                        Edit
                      </Button>
                    </>
                  }
                />
              ))}
              <li className="num flex items-center justify-between gap-3 bg-slate-50/70 px-4 py-3 text-sm dark:bg-slate-800/40">
                <span className="font-medium text-slate-700 dark:text-slate-300">Total {filtered.length} catatan</span>
                <span className="text-right text-xs">
                  <span className="block text-emerald-700 dark:text-emerald-400">+{formatRupiah(filteredTotals.income)}</span>
                  <span className="block text-red-600 dark:text-red-400">−{formatRupiah(filteredTotals.expense)}</span>
                </span>
              </li>
            </MobileCardList>
            <TableContainer label="Tabel pemasukan dan pengeluaran" className="hidden md:block">
              <table className="table-base min-w-[860px]">
                <thead>
                  <tr>
                    <SortableHeader label="Tanggal" sortKey="date" sort={sort} onSort={toggleSort} />
                    <SortableHeader label="Keterangan" sortKey="description" sort={sort} onSort={toggleSort} />
                    <SortableHeader label="Kategori" sortKey="category" sort={sort} onSort={toggleSort} />
                    <th scope="col">Metode</th>
                    <SortableHeader label="Nominal" sortKey="amount" sort={sort} onSort={toggleSort} className="text-right" align="right" />
                    <th scope="col" className="text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagination.pageItems.map((entry) => (
                    <tr key={entry.id}>
                      <td className="num whitespace-nowrap text-slate-600 dark:text-slate-400">{formatDate(entry.date, settings.dateFormat)}</td>
                      <td className="max-w-72">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-slate-900 dark:text-slate-100">{entry.description}</span>
                          {entry.isSample && <Badge tone="violet">Contoh</Badge>}
                          {entry.sourceFixedCostId && <Badge tone="blue">Rutin</Badge>}
                        </div>
                        {entry.notes && <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{entry.notes}</p>}
                      </td>
                      <td className="whitespace-nowrap">
                        <Badge tone={entry.type === 'income' ? 'green' : 'red'} icon={entry.type === 'income' ? ArrowDownLeft : ArrowUpRight}>
                          {entry.type === 'income' ? 'Masuk' : 'Keluar'}
                        </Badge>
                        <span className="ml-2 text-slate-700 dark:text-slate-300">{entry.categoryName}</span>
                      </td>
                      <td className="whitespace-nowrap text-slate-600 dark:text-slate-400">{paymentLabel(entry.paymentMethod)}</td>
                      <td className="text-right whitespace-nowrap">
                        <ProfitValue value={entry.type === 'income' ? entry.amount : -entry.amount} showSign />
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <Button variant="ghost" size="icon-sm" icon={Pencil} onClick={() => setEditor({ entry, type: entry.type })} aria-label={`Edit ${entry.description}`} title="Edit" />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          icon={Trash}
                          onClick={() => handleDelete(entry)}
                          aria-label={`Hapus ${entry.description}`}
                          title="Hapus"
                          className={DANGER_GHOST}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50/70 text-sm dark:border-slate-800 dark:bg-slate-900/60">
                    <td colSpan={4} className="font-medium text-slate-700 dark:text-slate-300">
                      Total {filtered.length} catatan (sesuai filter)
                    </td>
                    <td className="num text-right text-xs whitespace-nowrap">
                      <span className="block text-emerald-700 dark:text-emerald-400">+{formatRupiah(filteredTotals.income)}</span>
                      <span className="block text-red-600 dark:text-red-400">−{formatRupiah(filteredTotals.expense)}</span>
                    </td>
                    <td />
                  </tr>
                </tfoot>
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

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Catatan: HPP produk tidak dikurangkan lagi di sini karena pembelian bahan sudah dicatat sebagai pengeluaran (agar biaya tidak terhitung dua kali).
        Untuk laba per produk, lihat{' '}
        <Link to="/analisis" className="font-medium text-blue-600 hover:underline dark:text-blue-400">
          Analisis Keuntungan
        </Link>
        .
      </p>

      {editor && (
        <CashEntryModal
          entry={editor.entry}
          defaultType={editor.type}
          categoriesOf={lookups.categoriesOf}
          onSave={handleSave}
          onClose={() => setEditor(null)}
        />
      )}
      {showRecurring && (
        <RecordFixedCostsModal
          fixedCosts={fixedCosts}
          cashEntries={cashEntries}
          categoriesOf={lookups.categoriesOf}
          categoryName={lookups.categoryName}
          onRecord={handleRecord}
          onClose={() => setShowRecurring(false)}
        />
      )}
    </div>
  );
}
