import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Activity,
  ArrowRight,
  Calculator,
  ChartColumn,
  ChartLine,
  ChartPie,
  Clock,
  Crown,
  Layers,
  Package,
  Percent,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
  Wheat,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useDocumentTitle } from '../hooks/usePageHelpers.js';
import { Card, CardBody, CardHeader, PageHeader } from '../components/common/Card.jsx';
import { Button, ButtonLink } from '../components/common/Button.jsx';
import { Alert, EmptyState } from '../components/common/Feedback.jsx';
import { StatusBadge } from '../components/common/Badge.jsx';
import { MarginValue, ProductThumb, ProfitValue, StatCard } from '../components/common/DataDisplay.jsx';
import { CATEGORY_AXIS_WIDTH, CategoryTick, ChartCard, ChartLegend, ChartTooltip } from '../components/charts/ChartCard.jsx';
import { SteamWashTemplateCard } from '../components/templates/SteamWashTemplateCard.jsx';
import { STATUS_COLOR_KEY, useChartTheme } from '../components/charts/chartTheme.js';
import { buildCostComposition, buildDashboardStats, buildProfitTrend, summarizeCashflow } from '../services/analyticsService.js';
import { PROFIT_STATUS_LABELS } from '../config/constants.js';
import { formatCompactRupiah, formatNumber, formatPercent, formatRupiah } from '../utils/currency.js';
import { formatDate, formatRelativeTime, getPeriodRange } from '../utils/date.js';

const COMPOSITION_LABELS = { materials: 'Bahan baku', packaging: 'Kemasan', labor: 'Tenaga kerja', overhead: 'Overhead' };
/** Urutan tetap → warna mengikuti jenis biaya, bukan posisinya (tetap sama saat overhead disembunyikan). */
const COMPOSITION_KEYS = Object.keys(COMPOSITION_LABELS);

function WelcomeState() {
  const { actions } = useAppData();
  const toast = useToast();
  return (
    <div className="card">
      <EmptyState
        icon={Calculator}
        title="Selamat datang! Belum ada produk."
        description="Mulai dengan mengisi master bahan baku, lalu hitung HPP produk pertama Anda. Atau muat data contoh untuk mencoba semua fitur."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <ButtonLink to="/kalkulator" icon={Calculator}>
              Hitung HPP
            </ButtonLink>
            <ButtonLink to="/bahan-baku" variant="secondary" icon={Wheat}>
              Isi bahan baku
            </ButtonLink>
            <Button
              variant="ghost"
              icon={Sparkles}
              onClick={() => {
                actions.loadSampleData();
                toast.success('Data contoh dimuat.');
              }}
            >
              Muat data contoh
            </Button>
          </div>
        }
      />
    </div>
  );
}

export default function Dashboard() {
  useDocumentTitle('Dashboard');
  const { enrichedProducts, categories, transactions, cashEntries, activityLogs, settings } = useAppData();
  const theme = useChartTheme();

  const stats = useMemo(() => buildDashboardStats(enrichedProducts, categories, transactions), [enrichedProducts, categories, transactions]);
  const trend = useMemo(() => buildProfitTrend(enrichedProducts.map(({ product }) => product), transactions, { months: 6 }), [enrichedProducts, transactions]);
  // Semua bulan nol → grafik hanya berisi garis datar dengan sumbu Rp 1–4 yang menyesatkan.
  const hasTrendData = trend.some((month) => Boolean(month.estimated) || Boolean(month.actual));
  const composition = useMemo(
    () => buildCostComposition(enrichedProducts).filter((item) => settings.includeOverhead || item.key !== 'overhead'),
    [enrichedProducts, settings.includeOverhead],
  );
  const cash = useMemo(() => summarizeCashflow(cashEntries, transactions, getPeriodRange('month')), [cashEntries, transactions]);

  const priced = enrichedProducts.filter(({ metrics }) => metrics.sellingPrice > 0);
  const hppVsPrice = [...enrichedProducts]
    .sort((a, b) => b.metrics.sellingPrice - a.metrics.sellingPrice)
    .slice(0, 10)
    .map(({ product, metrics }) => ({ id: product.id, name: product.name, fullName: product.name, hpp: metrics.hppPerUnit, price: metrics.sellingPrice }));
  const marginRows = [...priced]
    .sort((a, b) => (b.metrics.netMarginPct ?? -Infinity) - (a.metrics.netMarginPct ?? -Infinity))
    .map(({ product, metrics }) => ({ id: product.id, name: product.name, fullName: product.name, margin: metrics.netMarginPct ?? 0, status: metrics.status }));
  const recentlyUpdated = [...enrichedProducts].sort((a, b) => new Date(b.product.updatedAt) - new Date(a.product.updatedAt)).slice(0, 5);
  const lowestMargin = [...priced].sort((a, b) => (a.metrics.netMarginPct ?? 0) - (b.metrics.netMarginPct ?? 0)).slice(0, 5);
  const lossProducts = enrichedProducts.filter(({ metrics }) => metrics.status === 'loss');
  const compositionTotal = composition.reduce((sum, item) => sum + item.value, 0);
  const usedStatuses = [...new Set(marginRows.map((row) => row.status))];

  if (enrichedProducts.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Dashboard" description={`Ringkasan bisnis ${settings.businessName}.`} />
        <SteamWashTemplateCard hideWhenInstalled />
        <WelcomeState />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`Ringkasan HPP, harga jual, dan keuntungan ${settings.businessName}.`}
        actions={
          <>
            <ButtonLink to="/kas" variant="secondary" icon={Wallet}>
              Catat kas
            </ButtonLink>
            <ButtonLink to="/kalkulator" icon={Calculator}>
              Hitung HPP Baru
            </ButtonLink>
          </>
        }
      />

      <SteamWashTemplateCard hideWhenInstalled />

      {lossProducts.length > 0 && (
        <Alert
          tone="danger"
          icon={TrendingDown}
          title={`${lossProducts.length} produk dijual rugi`}
          action={
            <ButtonLink to="/produk" variant="secondary" size="sm">
              Lihat produk
            </ButtonLink>
          }
        >
          {lossProducts.map(({ product }) => product.name).join(', ')} — profit bersih per unit negatif setelah diskon & potongan platform.
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total produk" icon={Package} tone="blue" value={formatNumber(stats.productCount)} hint={`${stats.usedCategoryCount} dari ${stats.categoryCount} kategori dipakai`} />
        <StatCard label="Rata-rata HPP / unit" term="hpp" icon={Layers} value={formatRupiah(stats.averageHpp)} hint="Semua produk" />
        <StatCard
          label="Rata-rata margin bersih"
          term="netMargin"
          icon={Percent}
          tone={stats.averageMarginPct !== null && stats.averageMarginPct < settings.lowMarginThreshold ? 'amber' : 'green'}
          value={<MarginValue value={stats.averageMarginPct} threshold={settings.lowMarginThreshold} className="font-semibold" />}
          hint={`Ambang tipis ${formatPercent(settings.lowMarginThreshold, { digits: 0 })}`}
        />
        <StatCard
          label="Estimasi laba bersih / bulan"
          term="estimate"
          icon={TrendingUp}
          tone={stats.totalMonthlyNetProfit < 0 ? 'red' : 'green'}
          value={<ProfitValue value={stats.totalMonthlyNetProfit} className="font-semibold" />}
          hint="Dari target penjualan"
        />
        <StatCard
          label="HPP tertinggi"
          icon={ChartColumn}
          value={stats.highestHpp ? formatRupiah(stats.highestHpp.metrics.hppPerUnit) : '—'}
          hint={stats.highestHpp?.product.name}
        />
        <StatCard
          label="Paling menguntungkan"
          icon={Crown}
          tone="green"
          value={stats.mostProfitable ? <ProfitValue value={stats.mostProfitable.metrics.netProfitPerUnit} className="font-semibold" /> : '—'}
          hint={stats.mostProfitable ? `${stats.mostProfitable.product.name} / unit` : undefined}
        />
        <StatCard
          label="Omzet aktual bulan ini"
          term="actual"
          icon={Target}
          value={formatRupiah(stats.actualRevenueThisMonth)}
          hint={stats.revenueProgressPct !== null ? `${formatPercent(stats.revenueProgressPct, { digits: 0 })} dari target ${formatCompactRupiah(stats.monthlyRevenueTarget)}` : 'Belum ada target'}
        >
          {stats.revenueProgressPct !== null && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, stats.revenueProgressPct))} aria-label="Pencapaian omzet bulan ini">
              <div className="h-full rounded-full bg-blue-600 dark:bg-blue-500" style={{ width: `${Math.min(100, Math.max(2, stats.revenueProgressPct))}%` }} />
            </div>
          )}
        </StatCard>
        <Link to="/kas" className="group rounded-2xl focus-visible:outline-none">
          <StatCard
            label="Saldo kas bulan ini"
            term="cashBalance"
            icon={Wallet}
            tone={cash.balance < 0 ? 'red' : 'green'}
            value={<ProfitValue value={cash.balance} showSign className="font-semibold" />}
            hint={`Masuk ${formatCompactRupiah(cash.income)} · keluar ${formatCompactRupiah(cash.expense)}`}
          />
        </Link>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="HPP vs harga jual"
          description="Per unit, 10 produk dengan harga tertinggi"
          icon={ChartColumn}
          height={Math.max(240, hppVsPrice.length * 40 + 32)}
          actions={
            <ChartLegend
              items={[
                { label: 'Harga jual', color: theme.series[0] },
                { label: 'HPP', color: theme.series[1] },
              ]}
            />
          }
          table={{
            columns: [
              { key: 'fullName', label: 'Produk' },
              { key: 'price', label: 'Harga jual', align: 'right', format: (value) => formatRupiah(value) },
              { key: 'hpp', label: 'HPP', align: 'right', format: (value) => formatRupiah(value, { precise: true }) },
            ],
            rows: hppVsPrice,
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            {/* Batang horizontal: nama produk terbaca utuh di sumbu kiri, termasuk di layar HP. */}
            <BarChart data={hppVsPrice} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%">
              <CartesianGrid stroke={theme.grid} horizontal={false} />
              <XAxis type="number" tickFormatter={formatCompactRupiah} tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} />
              <YAxis type="category" dataKey="name" tick={<CategoryTick fill={theme.text} />} interval={0} stroke={theme.axis} tickLine={false} axisLine={false} width={CATEGORY_AXIS_WIDTH} />
              <Tooltip cursor={{ fill: theme.cursor }} content={<ChartTooltip formatter={(value) => formatRupiah(value, { precise: true })} labelFormatter={(label, payload) => payload?.[0]?.payload?.fullName || label} />} />
              <Bar dataKey="price" name="Harga jual" fill={theme.series[0]} radius={[0, 4, 4, 0]} maxBarSize={14} />
              <Bar dataKey="hpp" name="HPP" fill={theme.series[1]} radius={[0, 4, 4, 0]} maxBarSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Tren laba bersih"
          description="6 bulan terakhir · estimasi vs aktual"
          icon={ChartLine}
          actions={
            hasTrendData && (
              <ChartLegend
                items={[
                  { label: 'Estimasi', color: theme.series[0], line: true },
                  { label: 'Aktual', color: theme.series[1], line: true },
                ]}
              />
            )
          }
          table={{
            columns: [
              { key: 'label', label: 'Bulan' },
              { key: 'estimated', label: 'Estimasi', align: 'right', format: (value) => (value === null ? '—' : formatRupiah(value)) },
              { key: 'actual', label: 'Aktual', align: 'right', format: (value) => formatRupiah(value) },
            ],
            rows: trend,
          }}
          empty={!hasTrendData}
          emptyTitle="Belum ada laba untuk ditampilkan"
          emptyDescription="Isi target penjualan per bulan di kalkulator (estimasi), atau catat penjualan nyata di menu Analisis Keuntungan."
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={theme.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} />
              <YAxis tickFormatter={formatCompactRupiah} tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} axisLine={false} width={80} />
              <Tooltip cursor={{ stroke: theme.axis }} content={<ChartTooltip formatter={(value) => formatRupiah(value)} />} />
              <Line type="monotone" dataKey="estimated" name="Estimasi" stroke={theme.series[0]} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3 }} connectNulls />
              <Line type="monotone" dataKey="actual" name="Aktual" stroke={theme.series[1]} strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <Card>
          <CardHeader title="Komposisi biaya per unit" description="Akumulasi semua produk (bobot sama)" icon={ChartPie} />
          <CardBody className="space-y-4">
            {compositionTotal > 0 ? (
              <>
                <div className="flex h-5 w-full gap-0.5 overflow-hidden rounded-md" role="img" aria-label={composition.map((item) => `${COMPOSITION_LABELS[item.key]} ${formatPercent(item.sharePct)}`).join(', ')}>
                  {composition
                    .filter((item) => item.value > 0)
                    .map((item) => (
                      <div key={item.key} style={{ width: `${item.sharePct}%`, background: theme.series[COMPOSITION_KEYS.indexOf(item.key)] }} />
                    ))}
                </div>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {composition.map((item) => (
                    <li key={item.key} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60">
                      <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                        <span className="size-2.5 rounded-sm" style={{ background: theme.series[COMPOSITION_KEYS.indexOf(item.key)] }} aria-hidden="true" />
                        {COMPOSITION_LABELS[item.key]}
                      </span>
                      <span className="num text-right">
                        <span className="font-medium text-slate-900 dark:text-slate-100">{formatPercent(item.sharePct)}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{formatRupiah(item.value, { precise: true })}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <EmptyState compact title="Belum ada biaya" description="Isi bahan & biaya produk di kalkulator." />
            )}
          </CardBody>
        </Card>

        <ChartCard
          title="Margin bersih per produk"
          description="Warna menunjukkan status profitabilitas"
          icon={Percent}
          empty={marginRows.length === 0}
          height={Math.max(220, marginRows.length * 30)}
          actions={<ChartLegend items={usedStatuses.map((status) => ({ label: PROFIT_STATUS_LABELS[status], color: theme[STATUS_COLOR_KEY[status]] }))} />}
          table={{
            columns: [
              { key: 'fullName', label: 'Produk' },
              { key: 'margin', label: 'Margin bersih', align: 'right', format: (value) => <MarginValue value={value} threshold={settings.lowMarginThreshold} /> },
              { key: 'status', label: 'Status', format: (value) => <StatusBadge status={value} /> },
            ],
            rows: marginRows,
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={marginRows} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={theme.grid} horizontal={false} />
              <XAxis type="number" tickFormatter={(value) => `${value}%`} tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} />
              <YAxis type="category" dataKey="name" tick={<CategoryTick fill={theme.text} />} interval={0} stroke={theme.axis} tickLine={false} axisLine={false} width={CATEGORY_AXIS_WIDTH} />
              <ReferenceLine x={settings.lowMarginThreshold} stroke={theme.warning} strokeDasharray="4 4" />
              <ReferenceLine x={0} stroke={theme.axis} />
              <Tooltip
                cursor={{ fill: theme.cursor }}
                content={<ChartTooltip formatter={(value, entry) => `${formatPercent(value)} · ${PROFIT_STATUS_LABELS[entry.payload.status]}`} labelFormatter={(label, payload) => payload?.[0]?.payload?.fullName || label} />}
              />
              <Bar dataKey="margin" name="Margin bersih" radius={[0, 4, 4, 0]} maxBarSize={18}>
                {marginRows.map((row) => (
                  <Cell key={row.id} fill={theme[STATUS_COLOR_KEY[row.status]]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader title="Baru diperbarui" icon={Clock} actions={<Link to="/produk" className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Semua produk</Link>} />
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {recentlyUpdated.map(({ product, metrics }) => (
              <li key={product.id}>
                <Link to={`/kalkulator/${product.id}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-slate-50 sm:px-5 dark:hover:bg-slate-800/50">
                  <ProductThumb product={product} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{product.name}</span>
                    <span className="num block text-xs text-slate-500 dark:text-slate-400">
                      HPP {formatRupiah(metrics.hppPerUnit)} · {formatRelativeTime(product.updatedAt)}
                    </span>
                  </span>
                  <ArrowRight className="size-4 text-slate-400" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Margin terendah" icon={TrendingDown} actions={<Link to="/simulasi" className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">Simulasi harga</Link>} />
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {lowestMargin.length === 0 && <li className="px-5 py-4 text-sm text-slate-500 dark:text-slate-400">Belum ada produk dengan harga jual.</li>}
            {lowestMargin.map(({ product, metrics }) => (
              <li key={product.id}>
                <Link to={`/simulasi?produk=${product.id}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-slate-50 sm:px-5 dark:hover:bg-slate-800/50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{product.name}</span>
                    <span className="block text-xs">
                      <ProfitValue value={metrics.netProfitPerUnit} /> <span className="text-slate-500 dark:text-slate-400">/ unit</span>
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <MarginValue value={metrics.netMarginPct} threshold={settings.lowMarginThreshold} className="text-sm" />
                    <StatusBadge status={metrics.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="lg:col-span-2 xl:col-span-1">
          <CardHeader title="Aktivitas terbaru" icon={Activity} />
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {activityLogs.length === 0 && <li className="px-5 py-4 text-sm text-slate-500 dark:text-slate-400">Belum ada aktivitas.</li>}
            {activityLogs.slice(0, 7).map((log) => (
              <li key={log.id} className="flex gap-3 px-4 py-2.5 sm:px-5">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-slate-400" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm text-slate-800 dark:text-slate-200">{log.message}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400" title={formatDate(log.timestamp, settings.dateFormat)}>
                    {log.category} · {formatRelativeTime(log.timestamp)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
