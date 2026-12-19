import { Calculator, Info, TriangleAlert } from 'lucide-react';
import { Card } from '../common/Card.jsx';
import { MarginValue, ProfitValue, SummaryRow } from '../common/DataDisplay.jsx';
import { StatusBadge } from '../common/Badge.jsx';
import { InfoTip } from '../common/InfoTip.jsx';
import { formatNumber, formatPercent, formatRupiah } from '../../utils/currency.js';

const COMPOSITION = [
  { key: 'materials', label: 'Bahan baku', className: 'bg-blue-600 dark:bg-blue-500' },
  { key: 'packaging', label: 'Kemasan', className: 'bg-orange-500 dark:bg-orange-500' },
  { key: 'labor', label: 'Tenaga kerja', className: 'bg-teal-500 dark:bg-teal-500' },
  { key: 'overhead', label: 'Overhead', className: 'bg-amber-500 dark:bg-amber-500' },
];

/** F. Ringkasan HPP & harga real-time (panel kanan kalkulator). */
export function HppSummaryPanel({ metrics, product, threshold, children }) {
  const { production, pricing, marketplace, estimates } = metrics;
  const composition = production.includeOverhead === false ? COMPOSITION.filter((item) => item.key !== 'overhead') : COMPOSITION;
  const total = production.totalBatchCost;
  const unit = product.yieldUnit || 'unit';
  const showMarketplace = marketplace.enabled || marketplace.discountPct > 0;
  // Formulir baru yang belum diisi: tampilkan petunjuk netral, bukan peringatan kuning.
  const isBlank = total === 0 && !(production.batchYield > 0);

  return (
    <Card as="aside" aria-label="Ringkasan HPP" className="overflow-hidden">
      <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/40">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-400">
            <Calculator className="size-3.5" aria-hidden="true" />
            HPP per {unit}
            <InfoTip term="hpp" />
          </p>
          <StatusBadge status={metrics.status} />
        </div>
        <p className="num mt-1 text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50" aria-live="polite">
          {formatRupiah(production.hppPerUnit, { precise: true })}
        </p>
        <p className="num mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {formatRupiah(total, { precise: true })} ÷ {formatNumber(production.batchYield, { maximumFractionDigits: 3 })} {unit}
        </p>
      </div>

      <div className="space-y-5 px-5 py-4">
        {isBlank && (
          <p className="flex gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
            <Info className="mt-px size-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            Isi jumlah hasil per batch dan biaya produksi. HPP & harga jual dihitung otomatis di sini.
          </p>
        )}
        {!isBlank && production.issues.length > 0 && (
          <ul className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            {production.issues.map((issue) => (
              <li key={issue} className="flex gap-1.5">
                <TriangleAlert className="mt-px size-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                {issue}
              </li>
            ))}
          </ul>
        )}

        <section aria-label="Komposisi biaya per batch">
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">Biaya produksi per batch</h3>
          {total > 0 && (
            <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              {composition.map((item) => {
                const share = (production.composition[item.key] / total) * 100;
                return share > 0 ? <div key={item.key} className={item.className} style={{ width: `${share}%` }} title={`${item.label} ${formatPercent(share)}`} /> : null;
              })}
            </div>
          )}
          <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
            {composition.map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span className={`size-2.5 rounded-sm ${item.className}`} aria-hidden="true" />
                  {item.label}
                  <span className="num text-xs text-slate-400 dark:text-slate-500">{total > 0 ? formatPercent((production.composition[item.key] / total) * 100, { digits: 0 }) : ''}</span>
                </span>
                <span className="num text-slate-800 dark:text-slate-200">{formatRupiah(production.composition[item.key], { precise: true })}</span>
              </div>
            ))}
            <SummaryRow label="Total biaya produksi" value={formatRupiah(total, { precise: true })} strong />
          </div>
        </section>

        <section aria-label="Harga jual">
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">Harga jual</h3>
          <div className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">
            <SummaryRow label="Harga rekomendasi" value={pricing.recommendedPrice === null ? 'Tidak valid' : formatRupiah(pricing.recommendedPrice, { precise: true })} muted />
            <SummaryRow label="Harga dibulatkan" value={pricing.roundedPrice === null ? '—' : formatRupiah(pricing.roundedPrice)} muted />
            <SummaryRow label={pricing.priceMode === 'manual' ? 'Harga jual (manual)' : 'Harga jual final'} value={formatRupiah(pricing.sellingPrice)} strong />
            <SummaryRow label="Laba kotor / unit" term="grossProfit" value={<ProfitValue value={pricing.grossProfitPerUnit} precise />} />
            <SummaryRow label="Margin" term="margin" value={<MarginValue value={pricing.grossMarginPct} threshold={threshold} />} />
            <SummaryRow
              label="Markup"
              term="markup"
              value={pricing.grossMarkupPct === null || pricing.grossMarkupPct === undefined ? <span className="text-slate-500">—</span> : formatPercent(pricing.grossMarkupPct)}
            />
            <SummaryRow label="Laba kotor / batch" value={<ProfitValue value={pricing.grossProfitPerBatch} />} />
          </div>
        </section>

        {showMarketplace && (
          <section aria-label="Setelah diskon dan potongan">
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">Setelah diskon & potongan</h3>
            <div className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">
              <SummaryRow label={`Harga setelah diskon (${formatPercent(marketplace.discountPct)})`} value={formatRupiah(marketplace.discountedPrice)} />
              <SummaryRow label="Potongan platform" term="platformFee" value={`− ${formatRupiah(marketplace.platformFees, { precise: true })}`} />
              <SummaryRow label="Pendapatan bersih" term="netRevenue" value={formatRupiah(marketplace.netRevenue, { precise: true })} />
            </div>
          </section>
        )}

        <section aria-label="Profit bersih" className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
          <SummaryRow label="Profit bersih / unit" term="netProfit" value={<ProfitValue value={metrics.netProfitPerUnit} precise />} strong />
          <SummaryRow label="Margin bersih" term="netMargin" value={<MarginValue value={metrics.netMarginPct} threshold={threshold} />} />
          {estimates.monthlyUnits > 0 && (
            <SummaryRow label={`Estimasi / bulan (${formatNumber(estimates.monthlyUnits)} ${unit})`} term="estimate" value={<ProfitValue value={estimates.monthlyNetProfit} />} />
          )}
        </section>

        {children}
      </div>
    </Card>
  );
}
