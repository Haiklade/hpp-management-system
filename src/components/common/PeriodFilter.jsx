import { useMemo, useState } from 'react';
import { CalendarRange } from 'lucide-react';
import { PERIOD_PRESETS } from '../../config/constants.js';
import { getPeriodRange, startOfMonth, toDateInputValue } from '../../utils/date.js';

/**
 * State filter periode (preset + rentang khusus) yang dipakai Analisis, Kas, dan Laporan.
 * range = null berarti "semua waktu" (atau rentang khusus belum valid → lihat customInvalid).
 */
export function usePeriodFilter(initialPreset = 'month') {
  const [preset, setPreset] = useState(initialPreset);
  const [custom, setCustom] = useState(() => ({
    start: toDateInputValue(startOfMonth(new Date())),
    end: toDateInputValue(new Date()),
  }));
  const range = useMemo(() => getPeriodRange(preset, custom), [preset, custom]);
  const customInvalid = preset === 'custom' && !range;
  return { preset, setPreset, custom, setCustom, range, customInvalid };
}

/**
 * Kontrol filter periode: pilihan preset + dua input tanggal untuk rentang khusus.
 * allowAll menambahkan opsi "Semua waktu".
 */
export function PeriodFilter({ filter, allowAll = false, className = '', label = 'Periode' }) {
  const options = allowAll ? [...PERIOD_PRESETS, { value: 'all', label: 'Semua waktu' }] : PERIOD_PRESETS;
  return (
    <div className={`flex flex-wrap items-end gap-2 ${className}`}>
      <label className="flex min-w-40 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
        <span className="flex items-center gap-1">
          <CalendarRange className="size-3.5" aria-hidden="true" />
          {label}
        </span>
        <select className="form-control" value={filter.preset} onChange={(event) => filter.setPreset(event.target.value)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {filter.preset === 'custom' && (
        <>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
            Dari
            <input
              type="date"
              className="form-control"
              value={filter.custom.start}
              max={filter.custom.end || undefined}
              aria-invalid={filter.customInvalid || undefined}
              onChange={(event) => filter.setCustom((current) => ({ ...current, start: event.target.value }))}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
            Sampai
            <input
              type="date"
              className="form-control"
              value={filter.custom.end}
              min={filter.custom.start || undefined}
              aria-invalid={filter.customInvalid || undefined}
              onChange={(event) => filter.setCustom((current) => ({ ...current, end: event.target.value }))}
            />
          </label>
          {filter.customInvalid && (
            <p role="alert" className="basis-full text-xs font-medium text-red-600 dark:text-red-400">
              Rentang tanggal tidak valid: isi kedua tanggal dan pastikan tanggal awal ≤ tanggal akhir.
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** Teks ringkas rentang periode, mis. "1 Des 2026 – 31 Des 2026". */
export function describeRange(range, formatter) {
  if (!range) return 'Semua waktu';
  return `${formatter(range.start)} – ${formatter(range.end)}`;
}
