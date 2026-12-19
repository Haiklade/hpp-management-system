import { useState } from 'react';
import { ChartColumn, Table2 } from 'lucide-react';
import { Card, CardHeader } from '../common/Card.jsx';
import { SegmentedControl } from '../common/FormControls.jsx';
import { EmptyState } from '../common/Feedback.jsx';
import { useChartTheme } from './chartTheme.js';

/**
 * Kartu grafik dengan alternatif tampilan tabel (aksesibilitas).
 * table: { columns: [{ key, label, format?, align? }], rows: [] }
 */
export function ChartCard({ title, description, icon, table, children, empty, emptyTitle = 'Belum ada data', emptyDescription, height = 280, actions, term }) {
  const [view, setView] = useState('chart');
  return (
    <Card className="flex flex-col">
      <CardHeader
        title={title}
        description={description}
        icon={icon}
        term={term}
        actions={
          <>
            {actions}
            {table && !empty && (
              <SegmentedControl
                size="sm"
                label={`Tampilan ${title}`}
                value={view}
                onChange={setView}
                options={[
                  { value: 'chart', label: 'Grafik', icon: ChartColumn },
                  { value: 'table', label: 'Tabel', icon: Table2 },
                ]}
              />
            )}
          </>
        }
      />
      <div className="flex-1 p-4 sm:px-5">
        {empty ? (
          <EmptyState compact title={emptyTitle} description={emptyDescription} icon={ChartColumn} />
        ) : view === 'table' && table ? (
          <div className="overflow-x-auto" style={{ maxHeight: height + 40 }}>
            <table className="table-base">
              <thead>
                <tr>
                  {table.columns.map((column) => (
                    <th key={column.key} scope="col" className={column.align === 'right' ? 'text-right' : ''}>
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, index) => (
                  <tr key={row.id || index}>
                    {table.columns.map((column) => (
                      <td key={column.key} className={`num ${column.align === 'right' ? 'text-right' : ''}`}>
                        {column.format ? column.format(row[column.key], row) : row[column.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ height }} className="w-full">
            {children}
          </div>
        )}
      </div>
    </Card>
  );
}

/** Tooltip kustom Recharts. formatter(value, entry) → string. */
export function ChartTooltip({ active, payload, label, formatter, labelFormatter }) {
  const theme = useChartTheme();
  if (!active || !payload?.length) return null;
  return (
    <div
      className="min-w-40 rounded-lg border px-3 py-2 text-xs shadow-lg"
      style={{ background: theme.tooltipBg, borderColor: theme.tooltipBorder, color: theme.tooltipText }}
    >
      {label !== undefined && <p className="mb-1.5 font-semibold">{labelFormatter ? labelFormatter(label, payload) : label}</p>}
      <ul className="space-y-1">
        {payload.map((entry) => (
          <li key={entry.dataKey || entry.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: entry.color || entry.payload?.fill }} aria-hidden="true" />
              {entry.name}
            </span>
            <span className="num font-medium">{formatter ? formatter(entry.value, entry) : entry.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Lebar sumbu kategori (px) untuk grafik batang horizontal; muat ±21 huruf pada font 11px. */
export const CATEGORY_AXIS_WIDTH = 140;

/**
 * Label sumbu kategori satu baris (tanpa pindah baris otomatis Recharts) dengan elipsis.
 * Nama lengkap tetap tersedia lewat <title> (tooltip browser) dan tampilan tabel.
 */
export function CategoryTick({ x, y, payload, fill, maxChars = 21 }) {
  const label = String(payload?.value ?? '');
  const text = label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;
  return (
    <text x={x} y={y} dy={4} textAnchor="end" fill={fill} fontSize={11}>
      <title>{label}</title>
      {text}
    </text>
  );
}

/** Legenda sederhana (warna + label teks). */
export function ChartLegend({ items }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span className={`size-2.5 ${item.line ? 'h-0.5 w-3 rounded-full' : 'rounded-sm'}`} style={{ background: item.color }} aria-hidden="true" />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
