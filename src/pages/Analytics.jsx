import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartColumn, ChartLine, ClipboardList, Package, Plus, Receipt, ShoppingCart, Target, Trash, TrendingDown, TrendingUp, Trophy } from 'lucide-react';
import { useAppData } from '../context/AppDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { useDocumentTitle } from '../hooks/usePageHelpers.js';
import { usePagination } from '../hooks/useTableControls.js';
import { Card, CardBody, CardHeader, PageHeader } from '../components/common/Card.jsx';
import { Button, ButtonLink } from '../components/common/Button.jsx';
import { Badge } from '../components/common/Badge.jsx';
import { EmptyState } from '../components/common/Feedback.jsx';
import { InfoTip } from '../components/common/InfoTip.jsx';
import { Pagination, TableContainer } from '../components/common/Table.jsx';
import { MarginValue, ProfitValue, StatCard } from '../components/common/DataDisplay.jsx';
import { PeriodFilter, describeRange, usePeriodFilter } from '../components/common/PeriodFilter.jsx';
import { CATEGORY_AXIS_WIDTH, CategoryTick, ChartCard, ChartLegend, ChartTooltip } from '../components/charts/ChartCard.jsx';
import { useChartTheme } from '../components/charts/chartTheme.js';
import { TransactionFormModal } from '../components/analytics/TransactionFormModal.jsx';
import { buildProfitTrend, dailyActualSeries, summarizeActuals, summarizeEstimates } from '../services/analyticsService.js';
import { daysInRange, formatDate } from '../utils/date.js';
import { formatCompactRupiah, formatNumber, formatRupiah } from '../utils/currency.js';

/** Judul bagian dengan label Estimasi/Aktual yang jelas. */
function SectionTitle({ tone, label, term, children }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <Badge tone={tone}>{label}</Badge>
      <h2 className="flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-slate-50">
        {children}
        <InfoTip term={term} />
      </h2>
    </div>
  );
}

export default function Analytics() {
  useDocumentTitle('Analisis Keuntungan');
  const { enrichedProducts, transactions, products, lookups, settings, actions } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();
  const theme = useChartTheme();
  const period = usePeriodFilter('month');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const productCategories = lookups.categoriesOf('product');

  const scopedProducts = useMemo(
    () => (categoryFilter === 'all' ? enrichedProducts : enrichedProducts.filter(({ product }) => product.categoryId === categoryFilter)),
    [enrichedProducts, categoryFilter],
  );
  const scopedTransactions = useMemo(
    () => (categoryFilter === 'all' ? transactions : transactions.filter((transaction) => transaction.categoryId === categoryFilter)),
    [transactions, categoryFilter],
  );

  const estimate = useMemo(() => summarizeEstimates(scopedProducts, period.range), [scopedProducts, period.range]);
  const actual = useMemo(() => summarizeActuals(scopedTransactions, period.range), [scopedTransactions, period.range]);
  const days = period.range ? daysInRange(period.range) : null;
  const useDaily = period.range && days <= 92;
  /**
   * Pencapaian dibandingkan dengan estimasi SAMPAI HARI INI saja: bila periode masih berjalan
   * (mis. "Bulan ini"), hari yang belum lewat tidak dihitung agar persentase tidak menyesatkan.
   */
  const elapsedRatio = useMemo(() => {
    if (!period.range) return 1;
    const now = new Date();
    if (now >= period.range.end) return 1;
    if (now < period.range.start) return 0;
    return Math.min(1, daysInRange({ start: period.range.start, end: now }) / daysInRange(period.range));
  }, [period.range]);
  const estimateToDate = estimate.totals.netProfit * elapsedRatio;
  const dailySeries = useMemo(() => (useDaily ? dailyActualSeries(scopedTransactions, period.range) : []), [useDaily, scopedTransactions, period.range]);
  const monthlyTrend = useMemo(
    () => buildProfitTrend(scopedProducts.map(({ product }) => product), scopedTransactions, { months: 6 }),
    [scopedProducts, scopedTransactions],
  );

  /** Perbandingan estimasi vs aktual per produk. */
  const comparison = useMemo(() => {
    const actualById = new Map(actual.rows.map((row) => [row.productId, row]));
    const rows = estimate.rows.map((row) => {
      const real = actualById.get(row.productId);
      return { ...row, actualUnits: real?.units || 0, actualNetProfit: real?.netProfit || 0, actualSales: real?.sales || 0 };
    });
    // Transaksi untuk produk yang sudah dihapus tetap ditampilkan.
    actual.rows.forEach((row) => {
      if (!rows.some((item) => item.productId === row.productId)) {
        rows.push({ productId: row.productId, name: `${row.name} (dihapus)`, units: 0, netProfit: 0, actualUnits: row.units, actualNetProfit: row.netProfit, actualSales: row.sales });
      }
    });
    return rows.sort((a, b) => b.netProfit - a.netProfit);
  }, [estimate.rows, actual.rows]);

  const chartRows = comparison.slice(0, 8).map((row) => ({ name: row.name, fullName: row.name, estimated: row.netProfit, actual: row.actualNetProfit }));
  const transactionRows = useMemo(() => [...actual.transactions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), [actual.transactions]);
  const pagination = usePagination(transactionRows, 10);
  const periodText = describeRange(period.range, (date) => formatDate(date, settings.dateFormat));

  const handleSaveTransaction = (draft) => {
    const result = actions.saveTransaction(draft);
    if (result.ok) toast.success(`Penjualan ${formatNumber(result.transaction.quantity)} × "${result.transaction.productName}" dicatat.`);
    return result;
  };

  const handleDelete = async (transaction) => {
    const ok = await confirm({
      title: 'Hapus transaksi?',
      message: `Transaksi ${formatNumber(transaction.quantity)} × "${transaction.productName}" pada ${formatDate(transaction.date, settings.dateFormat)} akan dihapus.`,
      confirmText: 'Hapus transaksi',
    });
    if (!ok) return;
    actions.deleteTransaction(transaction.id);
    toast.success('Transaksi dihapus.');
  };

  if (products.length === 0) {
    return (
      <div>
        <PageHeader title="Analisis Keuntungan" description="Bandingkan estimasi laba dari target produk dengan penjualan aktual." />
        <div className="card">
          <EmptyState
            icon={ChartLine}
            title="Belum ada produk untuk dianalisis"
            description="Hitung HPP dan tentukan target penjualan bulanan produk terlebih dahulu."
            action={
              <ButtonLink to="/kalkulator" icon={Plus}>
                Hitung HPP produk
              </ButtonLink>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analisis Keuntungan"
        description="ESTIMASI dihitung dari target penjualan bulanan tiap produk; AKTUAL dari transaksi yang Anda catat."
        actions={
          <Button icon={Plus} onClick={() => setShowForm(true)}>
            Catat Penjualan
          </Button>
        }
      />

      <Card>
        <CardBody className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <PeriodFilter filter={period} allowAll />
          <label className="flex min-w-48 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
            Kategori produk
            <select className="form-control" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
              <option value="all">Semua kategori</option>
              {productCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
        </CardBody>
      </Card>

      <section aria-labelledby="estimate-heading">
        <SectionTitle tone="blue" label="Estimasi" term="estimate">
          <span id="estimate-heading">Dari target penjualan · {period.range ? `${days} hari (×${formatNumber(estimate.factor, { maximumFractionDigits: 2 })} bulan)` : 'per bulan'}</span>
        </SectionTitle>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Estimasi omzet" icon={Target} tone="blue" value={formatRupiah(estimate.totals.sales)} hint={`${formatNumber(estimate.totals.units, { maximumFractionDigits: 0 })} unit`} />
          <StatCard label="Estimasi laba bersih" icon={TrendingUp} tone={estimate.totals.netProfit < 0 ? 'red' : 'green'} value={<ProfitValue value={estimate.totals.netProfit} className="font-semibold" />} hint="Setelah potongan marketplace" />
          <StatCard label="Margin bersih rata-rata" term="netMargin" icon={ChartColumn} value={<MarginValue value={estimate.totals.averageMarginPct} threshold={settings.lowMarginThreshold} />} hint="Rata-rata sederhana per produk" />
          <StatCard
            label="Produk paling untung"
            icon={Trophy}
            value={estimate.mostProfitable?.name || '—'}
            valueClassName="text-base"
            hint={estimate.leastProfitable ? `Terendah: ${estimate.leastProfitable.name}` : undefined}
          />
        </div>
      </section>

      <section aria-labelledby="actual-heading">
        <SectionTitle tone="green" label="Aktual" term="actual">
          <span id="actual-heading">Dari transaksi tercatat · {periodText}</span>
        </SectionTitle>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Omzet aktual" icon={ShoppingCart} tone="blue" value={formatRupiah(actual.totals.sales)} hint={`${formatNumber(actual.totals.units, { maximumFractionDigits: 0 })} unit · ${actual.transactions.length} transaksi`} />
          <StatCard label="Laba bersih aktual" icon={actual.totals.netProfit < 0 ? TrendingDown : TrendingUp} tone={actual.totals.netProfit < 0 ? 'red' : 'green'} value={<ProfitValue value={actual.totals.netProfit} className="font-semibold" />} hint={`Potongan platform ${formatRupiah(actual.totals.platformFees)}`} />
          <StatCard label="Margin bersih tertimbang" term="netMargin" icon={ChartColumn} value={<MarginValue value={actual.totals.weightedMarginPct} threshold={settings.lowMarginThreshold} />} hint="Laba bersih ÷ omzet" />
          <StatCard
            label="Pencapaian vs estimasi"
            icon={Target}
            value={estimateToDate > 0 ? `${formatNumber((actual.totals.netProfit / estimateToDate) * 100, { maximumFractionDigits: 0 })}%` : '—'}
            hint={elapsedRatio < 1 ? `Laba aktual ÷ estimasi s.d. hari ini (${formatRupiah(estimateToDate)})` : 'Laba aktual ÷ laba estimasi'}
          />
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Estimasi vs aktual per produk"
          description="Laba bersih pada periode terpilih (8 produk teratas)"
          icon={ChartColumn}
          empty={chartRows.length === 0}
          height={Math.max(240, chartRows.length * 40 + 32)}
          actions={
            <ChartLegend
              items={[
                { label: 'Estimasi', color: theme.series[0] },
                { label: 'Aktual', color: theme.series[1] },
              ]}
            />
          }
          table={{
            columns: [
              { key: 'fullName', label: 'Produk' },
              { key: 'estimated', label: 'Estimasi', align: 'right', format: (value) => <ProfitValue value={value} /> },
              { key: 'actual', label: 'Aktual', align: 'right', format: (value) => <ProfitValue value={value} /> },
            ],
            rows: chartRows,
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            {/* Batang horizontal: nama produk terbaca di layar HP (tanpa label miring). */}
            <BarChart data={chartRows} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%">
              <CartesianGrid stroke={theme.grid} horizontal={false} />
              <XAxis type="number" tickFormatter={formatCompactRupiah} tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} />
              <YAxis type="category" dataKey="name" tick={<CategoryTick fill={theme.text} />} interval={0} stroke={theme.axis} tickLine={false} axisLine={false} width={CATEGORY_AXIS_WIDTH} />
              <ReferenceLine x={0} stroke={theme.axis} />
              <Tooltip cursor={{ fill: theme.cursor }} content={<ChartTooltip formatter={(value) => formatRupiah(value)} labelFormatter={(label, payload) => payload?.[0]?.payload?.fullName || label} />} />
              <Bar dataKey="estimated" name="Estimasi" fill={theme.series[0]} radius={[0, 4, 4, 0]} maxBarSize={14} />
              <Bar dataKey="actual" name="Aktual" fill={theme.series[1]} radius={[0, 4, 4, 0]} maxBarSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {useDaily ? (
          <ChartCard
            title="Laba bersih aktual harian"
            description={periodText}
            icon={ChartLine}
            empty={dailySeries.every((point) => point.netProfit === 0)}
            emptyDescription="Belum ada transaksi pada periode ini."
            table={{
              columns: [
                { key: 'date', label: 'Tanggal', format: (value) => formatDate(value, settings.dateFormat) },
                { key: 'netProfit', label: 'Laba bersih', align: 'right', format: (value) => <ProfitValue value={value} /> },
              ],
              rows: dailySeries.filter((point) => point.netProfit !== 0),
            }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={theme.grid} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} minTickGap={12} />
                <YAxis tickFormatter={formatCompactRupiah} tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} axisLine={false} width={80} />
                <ReferenceLine y={0} stroke={theme.axis} />
                <Tooltip cursor={{ fill: theme.cursor }} content={<ChartTooltip formatter={(value) => formatRupiah(value)} labelFormatter={(label, payload) => formatDate(payload?.[0]?.payload?.date, settings.dateFormat)} />} />
                <Bar dataKey="netProfit" name="Laba bersih" fill={theme.series[1]} radius={[4, 4, 0, 0]} maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        ) : (
          <ChartCard
            title="Tren laba bersih 6 bulan"
            description="Estimasi (dari riwayat harga) vs aktual"
            icon={ChartLine}
            actions={
              <ChartLegend
                items={[
                  { label: 'Estimasi', color: theme.series[0], line: true },
                  { label: 'Aktual', color: theme.series[1], line: true },
                ]}
              />
            }
            table={{
              columns: [
                { key: 'label', label: 'Bulan' },
                { key: 'estimated', label: 'Estimasi', align: 'right', format: (value) => (value === null ? '—' : formatRupiah(value)) },
                { key: 'actual', label: 'Aktual', align: 'right', format: (value) => formatRupiah(value) },
              ],
              rows: monthlyTrend,
            }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyTrend} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={theme.grid} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} />
                <YAxis tickFormatter={formatCompactRupiah} tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} axisLine={false} width={80} />
                <Tooltip cursor={{ stroke: theme.axis }} content={<ChartTooltip formatter={(value) => formatRupiah(value)} />} />
                <Line type="monotone" dataKey="estimated" name="Estimasi" stroke={theme.series[0]} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3 }} connectNulls />
                <Line type="monotone" dataKey="actual" name="Aktual" stroke={theme.series[1]} strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
        )}
      </div>

      <Card>
        <CardHeader title="Rincian per produk" description={`Estimasi vs aktual · ${periodText}`} icon={Package} />
        <TableContainer label="Tabel estimasi dan aktual per produk">
          <table className="table-base min-w-[900px]">
            <thead>
              <tr>
                <th scope="col">Produk</th>
                <th scope="col" className="text-right">
                  Unit (est.)
                </th>
                <th scope="col" className="text-right">
                  Laba bersih (est.)
                </th>
                <th scope="col" className="text-right">
                  Margin (est.)
                </th>
                <th scope="col" className="text-right">
                  Unit (aktual)
                </th>
                <th scope="col" className="text-right">
                  Laba bersih (aktual)
                </th>
                <th scope="col" className="text-right">
                  Selisih
                </th>
              </tr>
            </thead>
            <tbody>
              {comparison.map((row) => (
                <tr key={row.productId}>
                  <td className="font-medium text-slate-900 dark:text-slate-100">{row.name}</td>
                  <td className="num text-right">{formatNumber(row.units, { maximumFractionDigits: 0 })}</td>
                  <td className="text-right">
                    <ProfitValue value={row.netProfit} />
                  </td>
                  <td className="text-right">
                    <MarginValue value={row.netMarginPct} threshold={settings.lowMarginThreshold} />
                  </td>
                  <td className="num text-right">{formatNumber(row.actualUnits, { maximumFractionDigits: 0 })}</td>
                  <td className="text-right">
                    <ProfitValue value={row.actualNetProfit} />
                  </td>
                  <td className="text-right">
                    <ProfitValue value={row.actualNetProfit - row.netProfit} showSign />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableContainer>
      </Card>

      <Card>
        <CardHeader
          title="Transaksi penjualan"
          description={periodText}
          icon={ClipboardList}
          actions={
            <Button size="sm" icon={Plus} onClick={() => setShowForm(true)}>
              Catat Penjualan
            </Button>
          }
        />
        {transactionRows.length === 0 ? (
          <EmptyState
            compact
            icon={Receipt}
            title="Belum ada transaksi pada periode ini"
            description="Catat penjualan nyata agar bisa dibandingkan dengan estimasi."
            action={
              <Button icon={Plus} onClick={() => setShowForm(true)}>
                Catat Penjualan
              </Button>
            }
          />
        ) : (
          <>
            <TableContainer label="Tabel transaksi penjualan">
              <table className="table-base min-w-[980px]">
                <thead>
                  <tr>
                    <th scope="col">Tanggal</th>
                    <th scope="col">Produk</th>
                    <th scope="col">Saluran</th>
                    <th scope="col" className="text-right">
                      Jumlah
                    </th>
                    <th scope="col" className="text-right">
                      Harga
                    </th>
                    <th scope="col" className="text-right">
                      Omzet
                    </th>
                    <th scope="col" className="text-right">
                      Potongan
                    </th>
                    <th scope="col" className="text-right">
                      Laba bersih
                    </th>
                    <th scope="col" className="text-right">
                      <span className="sr-only">Aksi</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagination.pageItems.map((transaction) => (
                    <tr key={transaction.id}>
                      <td className="num whitespace-nowrap">{formatDate(transaction.date, settings.dateFormat)}</td>
                      <td className="max-w-60">
                        <span className="font-medium text-slate-900 dark:text-slate-100">{transaction.productName}</span>
                        {transaction.isSample && (
                          <Badge tone="violet" className="ml-1.5">
                            Contoh
                          </Badge>
                        )}
                      </td>
                      <td>
                        <Badge tone={transaction.channel === 'marketplace' ? 'amber' : 'neutral'}>{transaction.channel === 'marketplace' ? 'Marketplace' : 'Langsung'}</Badge>
                      </td>
                      <td className="num text-right">{formatNumber(transaction.quantity)}</td>
                      <td className="num text-right whitespace-nowrap">{formatRupiah(transaction.unitPrice)}</td>
                      <td className="num text-right whitespace-nowrap">{formatRupiah(transaction.result.revenue)}</td>
                      <td className="num text-right whitespace-nowrap text-slate-600 dark:text-slate-400">{formatRupiah(transaction.result.platformFees)}</td>
                      <td className="text-right whitespace-nowrap">
                        <ProfitValue value={transaction.result.netProfit} />
                      </td>
                      <td className="text-right">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          icon={Trash}
                          onClick={() => handleDelete(transaction)}
                          aria-label={`Hapus transaksi ${transaction.productName}`}
                          title="Hapus"
                          className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50"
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

      {showForm && (
        <TransactionFormModal
          enrichedProducts={enrichedProducts}
          defaultMarketplace={settings.defaultMarketplace}
          onSave={handleSaveTransaction}
          onClose={() => setShowForm(false)}
        />
      )}
    </div>
  );
}
