import { useMemo, useState } from 'react';

const collator = new Intl.Collator('id-ID', { numeric: true, sensitivity: 'base' });

/**
 * State urutan kolom: klik kolom yang sama membalik arah.
 * @returns {[sort, toggleSort, setSort]} setSort dipakai pilihan "Urutkan" di tampilan kartu (mobile).
 */
export function useSort(initialSort) {
  const [sort, setSort] = useState(initialSort);
  const toggleSort = (key) =>
    setSort((current) => (current.key === key ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' }));
  return [sort, toggleSort, setSort];
}

/**
 * Urutkan data dengan accessor per kolom.
 * @param {Array} items
 * @param {{key: string, direction: 'asc'|'desc'}} sort
 * @param {Record<string, (item) => any>} accessors
 */
export function sortItems(items, sort, accessors) {
  const accessor = accessors[sort?.key];
  if (!accessor) return items;
  const factor = sort.direction === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    const left = accessor(a);
    const right = accessor(b);
    if (left === right) return 0;
    if (left === null || left === undefined || Number.isNaN(left)) return 1;
    if (right === null || right === undefined || Number.isNaN(right)) return -1;
    if (typeof left === 'number' && typeof right === 'number') return (left - right) * factor;
    return collator.compare(String(left), String(right)) * factor;
  });
}

/** Paginasi sederhana; halaman otomatis dijepit bila jumlah data berkurang. */
export function usePagination(items, initialPageSize = 10) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageItems = useMemo(() => items.slice((currentPage - 1) * pageSize, currentPage * pageSize), [items, currentPage, pageSize]);
  return {
    page: currentPage,
    pageCount,
    pageSize,
    total,
    pageItems,
    setPage: (next) => setPage(Math.min(Math.max(1, next), pageCount)),
    setPageSize: (size) => {
      setPageSize(size);
      setPage(1);
    },
    resetPage: () => setPage(1),
  };
}
