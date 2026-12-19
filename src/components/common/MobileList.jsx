import { ArrowDownUp } from 'lucide-react';

/**
 * Tampilan daftar kartu untuk layar kecil (< md). Dipasang berdampingan dengan tabel
 * yang diberi kelas "hidden md:block", sehingga tiap ukuran layar hanya menampilkan satu.
 */
export function MobileCardList({ label, children, className = '' }) {
  return (
    <ul aria-label={label} className={`divide-y divide-slate-200 md:hidden dark:divide-slate-800 ${className}`}>
      {children}
    </ul>
  );
}

/**
 * Satu kartu data.
 * @param {object} props
 * @param {React.ReactNode} [props.leading]  elemen kiri (foto/ikon)
 * @param {React.ReactNode} props.title      judul utama
 * @param {React.ReactNode} [props.subtitle] baris kecil di bawah judul
 * @param {React.ReactNode} [props.aside]    nilai penting di kanan judul (mis. nominal)
 * @param {React.ReactNode} [props.badges]   badge status
 * @param {{label: string, value: React.ReactNode, wide?: boolean}[]} [props.facts] pasangan label–nilai
 * @param {React.ReactNode} [props.actions]  tombol aksi (baris bawah, rata kanan)
 * @param {React.ReactNode} [props.children] konten tambahan (mis. peringatan)
 */
export function MobileCard({ leading, title, subtitle, aside, badges, facts = [], actions, children }) {
  return (
    <li className="px-4 py-3.5">
      <div className="flex items-start gap-3">
        {leading}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 font-medium break-words text-slate-900 dark:text-slate-100">{title}</div>
            {aside && <div className="num shrink-0 text-right font-semibold">{aside}</div>}
          </div>
          {subtitle && <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</div>}
          {badges && <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{badges}</div>}
        </div>
      </div>
      {facts.length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg bg-slate-50 px-3 py-2.5 text-sm dark:bg-slate-800/50">
          {facts.map((fact) => (
            <div key={fact.label} className={`min-w-0 ${fact.wide ? 'col-span-2' : ''}`}>
              <dt className="text-xs text-slate-500 dark:text-slate-400">{fact.label}</dt>
              <dd className="num mt-0.5 font-medium break-words text-slate-900 dark:text-slate-100">{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {children}
      {actions && <div className="mt-2.5 -mb-1 flex flex-wrap items-center justify-end gap-1">{actions}</div>}
    </li>
  );
}

/**
 * Pilihan "Urutkan" pengganti header tabel yang bisa diklik (hanya tampil di layar kecil).
 * options: [{ key, direction: 'asc'|'desc', label }]
 */
export function MobileSortSelect({ sort, onChange, options, className = '' }) {
  const current = `${sort.key}:${sort.direction}`;
  const matched = options.some((option) => `${option.key}:${option.direction}` === current);
  return (
    <label className={`relative block md:hidden ${className}`}>
      <span className="sr-only">Urutkan</span>
      <ArrowDownUp className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <select
        className="form-control pl-9"
        value={current}
        onChange={(event) => {
          const [key, direction] = event.target.value.split(':');
          onChange({ key, direction });
        }}
      >
        {!matched && <option value={current}>Urutan dari tabel</option>}
        {options.map((option) => (
          <option key={`${option.key}:${option.direction}`} value={`${option.key}:${option.direction}`}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
