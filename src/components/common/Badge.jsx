import { CircleCheck, CircleHelp, TrendingDown, TriangleAlert } from 'lucide-react';
import { PROFIT_STATUS_LABELS } from '../../config/constants.js';

const TONES = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-900',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900',
  red: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-900',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:ring-violet-900',
};

export function Badge({ tone = 'neutral', icon: Icon, children, className = '', ...props }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${TONES[tone] || TONES.neutral} ${className}`}
      {...props}
    >
      {Icon && <Icon className="size-3" aria-hidden="true" />}
      {children}
    </span>
  );
}

const STATUS_CONFIG = {
  loss: { tone: 'red', icon: TrendingDown },
  thin: { tone: 'amber', icon: TriangleAlert },
  healthy: { tone: 'green', icon: CircleCheck },
  unknown: { tone: 'neutral', icon: CircleHelp },
};

/** Badge status profitabilitas — warna selalu disertai ikon + label (tidak hanya warna). */
export function StatusBadge({ status }) {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.unknown;
  return (
    <Badge tone={config.tone} icon={config.icon}>
      {PROFIT_STATUS_LABELS[status] || PROFIT_STATUS_LABELS.unknown}
    </Badge>
  );
}
