import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Eye, Pencil, Scale } from 'lucide-react';
import { Modal } from '../common/Modal.jsx';
import { Button, ButtonLink } from '../common/Button.jsx';
import { StatusBadge, Badge } from '../common/Badge.jsx';
import { MarginValue, ProductThumb, ProfitValue, SummaryRow } from '../common/DataDisplay.jsx';
import { ChartLegend, ChartTooltip } from '../charts/ChartCard.jsx';
import { useChartTheme } from '../charts/chartTheme.js';
import { formatCompactRupiah, formatNumber, formatPercent, formatRupiah } from '../../utils/currency.js';
import { formatDate, formatDateTime } from '../../utils/date.js';
import { getUnitShortLabel } from '../../utils/unitConversion.js';

function LinesTable({ title, lines, results }) {
  if (!lines.length) return null;
  const costById = new Map(results.map((item) => [item.id, item.cost]));
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">{title}</h3>
      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <table className="table-base">
          <tbody>
            {lines.map((line) => (
              <tr key={line.id}>
                <td>{line.name}</td>
                <td className="num text-right whitespace-nowrap text-slate-600 dark:text-slate-400">
                  {formatNumber(line.usageQty, { maximumFractionDigits: 3 })} {getUnitShortLabel(line.usageUnit)}
                  {line.basis === 'unit' ? ' / unit' : ''}
                </td>
                <td className="num text-right whitespace-nowrap">{formatRupiah(costById.get(line.id) ?? 0, { precise: true })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Detail produk: ringkasan biaya, komponen, dan riwayat perubahan harga. */
export function ProductDetailModal({ item, categoryName, threshold, onClose }) {
  const theme = useChartTheme();
  if (!item) return null;
  const { product, metrics } = item;
  const history = product.priceHistory.map((entry) => ({ ...entry, label: formatDate(entry.date, 'short') }));

  return (
    <Modal
      open
      onClose={onClose}
      icon={Eye}
      title={product.name}
      description={`${product.sku || 'Tanpa SKU'} · ${categoryName(product.categoryId)} · Diperbarui ${formatDateTime(product.updatedAt)}`}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <ButtonLink to={`/simulasi?produk=${product.id}`} variant="secondary" icon={Scale}>
            Simulasi harga
          </ButtonLink>
          <ButtonLink to={`/kalkulator/${product.id}`} icon={Pencil}>
            Edit di kalkulator
          </ButtonLink>
        </>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <ProductThumb product={product} size="lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={metrics.status} />
              {product.isSample && <Badge tone="violet">Data contoh</Badge>}
              <Badge tone="neutral">
                {formatNumber(product.batchYield)} {product.yieldUnit} / batch
              </Badge>
            </div>
            {product.description && <p className="text-sm text-slate-600 dark:text-slate-400">{product.description}</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['HPP / unit', formatRupiah(metrics.hppPerUnit, { precise: true })],
            ['Harga jual', formatRupiah(metrics.sellingPrice)],
            ['Profit bersih / unit', <ProfitValue key="p" value={metrics.netProfitPerUnit} precise />],
            ['Margin bersih', <MarginValue key="m" value={metrics.netMarginPct} threshold={threshold} />],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
              <p className="num mt-1 text-base font-semibold">{value}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-3 dark:divide-slate-800 dark:border-slate-800">
              <SummaryRow label="Bahan baku / batch" value={formatRupiah(metrics.production.composition.materials, { precise: true })} />
              <SummaryRow label="Kemasan / batch" value={formatRupiah(metrics.production.composition.packaging, { precise: true })} />
              <SummaryRow label="Tenaga kerja / batch" value={formatRupiah(metrics.production.composition.labor, { precise: true })} />
              {metrics.production.includeOverhead && <SummaryRow label="Overhead / batch" value={formatRupiah(metrics.production.composition.overhead, { precise: true })} />}
              <SummaryRow label="Total biaya / batch" value={formatRupiah(metrics.production.totalBatchCost, { precise: true })} strong />
              <SummaryRow label="Markup" value={formatPercent(metrics.pricing.grossMarkupPct)} />
              <SummaryRow label="Potongan platform / unit" value={formatRupiah(metrics.marketplace.platformFees, { precise: true })} />
              <SummaryRow label="Estimasi laba bersih / bulan" value={<ProfitValue value={metrics.estimates.monthlyNetProfit} />} />
            </div>
            <LinesTable title="Bahan baku" lines={product.materials} results={metrics.production.materials.items} />
            <LinesTable title="Kemasan & pelengkap" lines={product.packaging} results={metrics.production.packaging.items} />
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">Riwayat perubahan harga</h3>
            {history.length > 1 && (
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <ChartLegend
                  items={[
                    { label: 'Harga jual', color: theme.series[0], line: true },
                    { label: 'HPP / unit', color: theme.series[1], line: true },
                  ]}
                />
                <div className="mt-2 h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={history} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid stroke={theme.grid} vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} />
                      <YAxis tickFormatter={formatCompactRupiah} tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} axisLine={false} width={80} />
                      <Tooltip content={<ChartTooltip formatter={(value) => formatRupiah(value, { precise: true })} />} cursor={{ stroke: theme.axis }} />
                      <Line type="monotone" dataKey="sellingPrice" name="Harga jual" stroke={theme.series[0]} strokeWidth={2} dot={{ r: 3 }} />
                      <Line type="monotone" dataKey="hppPerUnit" name="HPP / unit" stroke={theme.series[1]} strokeWidth={2} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
            <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="table-base">
                <thead>
                  <tr>
                    <th scope="col">Tanggal</th>
                    <th scope="col" className="text-right">HPP</th>
                    <th scope="col" className="text-right">Harga</th>
                    <th scope="col" className="text-right">Profit</th>
                    <th scope="col">Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {[...history].reverse().map((entry) => (
                    <tr key={entry.id}>
                      <td className="num whitespace-nowrap">{formatDateTime(entry.date, 'short')}</td>
                      <td className="num text-right whitespace-nowrap">{formatRupiah(entry.hppPerUnit, { precise: true })}</td>
                      <td className="num text-right whitespace-nowrap">{formatRupiah(entry.sellingPrice)}</td>
                      <td className="text-right whitespace-nowrap">
                        <ProfitValue value={entry.netProfitPerUnit} />
                      </td>
                      <td className="text-xs text-slate-600 dark:text-slate-400">{entry.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
