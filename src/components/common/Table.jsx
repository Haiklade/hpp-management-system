import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';

/** Wadah tabel yang bisa digulir horizontal di layar kecil. */
export function TableContainer({ children, className = '', label }) {
  return (
    <div className={`overflow-x-auto ${className}`} role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}

/** Header kolom yang bisa diurutkan. sort = { key, direction: 'asc'|'desc' }. */
export function SortableHeader({ label, sortKey, sort, onSort, align = 'left', className = '' }) {
  const active = sort?.key === sortKey;
  const direction = active ? sort.direction : null;
  const Icon = !active ? ArrowUpDown : direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'} className={className}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 uppercase transition-colors hover:text-slate-900 dark:hover:text-slate-100 ${align === 'right' ? 'flex-row-reverse' : ''} ${active ? 'text-slate-900 dark:text-slate-100' : ''}`}
      >
        {label}
        <Icon className="size-3.5" aria-hidden="true" />
      </button>
    </th>
  );
}

/** Navigasi halaman tabel. */
export function Pagination({ page, pageCount, total, pageSize, onPageChange, onPageSizeChange, pageSizeOptions = [10, 25, 50] }) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
      <p className="num text-slate-600 dark:text-slate-400">
        Menampilkan <span className="font-medium text-slate-900 dark:text-slate-100">{from}–{to}</span> dari{' '}
        <span className="font-medium text-slate-900 dark:text-slate-100">{total}</span> data
      </p>
      <div className="flex items-center gap-2">
        {onPageSizeChange && (
          <label className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
            <span className="sr-only sm:not-sr-only">Per halaman</span>
            <select value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))} className="form-control h-8 w-auto py-0 pr-7 text-xs">
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-300 text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label="Halaman sebelumnya"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <span className="num min-w-16 text-center text-slate-700 dark:text-slate-300">
          {page} / {pageCount}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
          className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-300 text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label="Halaman berikutnya"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** Input pencarian dengan tombol hapus. */
export function SearchInput({ value, onChange, placeholder = 'Cari…', label = 'Cari', className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="form-control pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          aria-label="Hapus pencarian"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
