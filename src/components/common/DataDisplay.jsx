import { Package } from 'lucide-react';
import { formatPercent, formatRupiah } from '../../utils/currency.js';
import { InfoTip } from './InfoTip.jsx';

const STAT_TONES = {
  neutral: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  blue: 'bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-400',
  green: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400',
  red: 'bg-red-50 text-red-600 dark:bg-red-950 dark:text-red-400',
};

/** Kartu statistik ringkas. */
export function StatCard({ label, value, hint, icon: Icon, tone = 'neutral', term, valueClassName = '', children }) {
  return (
    <div className="card flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
          {label}
          {term && <InfoTip term={term} />}
        </p>
        {Icon && (
          <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${STAT_TONES[tone]}`}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="min-w-0">
        {/* Nominal tidak dipotong (truncate) agar angka selalu terbaca utuh di layar HP. */}
        <p
          className={`num text-base font-semibold tracking-tight break-words text-slate-900 min-[400px]:text-lg sm:text-xl dark:text-slate-50 ${valueClassName}`}
          title={typeof value === 'string' ? value : undefined}
        >
          {value}
        </p>
        {hint && <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
        {children}
      </div>
    </div>
  );
}

/** Nominal Rupiah berwarna sesuai untung (emerald) / rugi (merah). */
export function ProfitValue({ value, precise = false, className = '', showSign = false }) {
  const number = Number(value);
  const tone =
    !Number.isFinite(number) || Math.abs(number) < 0.005
      ? 'text-slate-700 dark:text-slate-300'
      : number > 0
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-red-600 dark:text-red-400';
  const sign = showSign && number > 0.005 ? '+' : '';
  return <span className={`num font-medium ${tone} ${className}`}>{sign}{formatRupiah(value, { precise })}</span>;
}

/** Persentase margin berwarna. threshold = ambang margin tipis. */
export function MarginValue({ value, threshold = 15, className = '' }) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return <span className={`num text-slate-500 ${className}`}>—</span>;
  }
  const tone = value < 0 ? 'text-red-600 dark:text-red-400' : value < threshold ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400';
  return <span className={`num font-medium ${tone} ${className}`}>{formatPercent(value)}</span>;
}

/** Baris label–nilai untuk ringkasan. */
export function SummaryRow({ label, value, term, strong = false, muted = false, className = '' }) {
  return (
    <div className={`flex items-center justify-between gap-3 py-1.5 text-sm ${className}`}>
      <span className={`flex items-center gap-1 ${muted ? 'text-slate-500 dark:text-slate-400' : 'text-slate-600 dark:text-slate-300'}`}>
        {label}
        {term && <InfoTip term={term} />}
      </span>
      <span className={`num text-right ${strong ? 'font-semibold text-slate-900 dark:text-slate-50' : 'text-slate-800 dark:text-slate-200'}`}>{value}</span>
    </div>
  );
}

/** Foto produk atau inisial bila tidak ada foto. */
export function ProductThumb({ product, size = 'md' }) {
  const sizes = { sm: 'size-8 text-[11px]', md: 'size-10 text-xs', lg: 'size-20 text-base' };
  if (product?.photo) {
    return <img src={product.photo} alt={`Foto ${product.name}`} loading="lazy" className={`${sizes[size]} shrink-0 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-700`} />;
  }
  const initials = String(product?.name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
  return (
    <span aria-hidden="true" className={`${sizes[size]} flex shrink-0 items-center justify-center rounded-lg bg-slate-100 font-semibold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700`}>
      {initials || <Package className="size-4" />}
    </span>
  );
}
