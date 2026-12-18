import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, Receipt } from 'lucide-react';
import { Modal } from '../common/Modal.jsx';
import { Button } from '../common/Button.jsx';
import { Badge } from '../common/Badge.jsx';
import { Alert, EmptyState } from '../common/Feedback.jsx';
import { toMonthlyAmount } from '../../services/calculationService.js';
import { formatRupiah } from '../../utils/currency.js';
import { toDateInputValue } from '../../utils/date.js';

/** Kata kunci → kategori pengeluaran default. */
const KEYWORD_CATEGORY = [
  [/gaji|upah|karyawan|honor/i, 'cat-out-gaji'],
  [/listrik|pln|token/i, 'cat-out-listrik'],
  [/wifi|internet|indihome|pulsa|kuota/i, 'cat-out-wifi'],
  [/sewa|kontrak/i, 'cat-out-sewa'],
  [/bensin|transport|ongkir|kirim/i, 'cat-out-transport'],
  [/alat|perawatan|servis/i, 'cat-out-alat'],
];

/** Penyusutan bukan uang keluar — default tidak dicentang. */
const isNonCash = (cost, categoryName) => /penyusutan|depresiasi/i.test(`${cost.name} ${categoryName}`);

function guessCategory(cost, categoryName, validIds, fallbackId) {
  const text = `${cost.name} ${categoryName}`;
  const match = KEYWORD_CATEGORY.find(([pattern, id]) => pattern.test(text) && validIds.has(id));
  return match ? match[1] : fallbackId;
}

/**
 * Catat biaya operasional aktif (gaji, listrik, wifi, sewa…) sebagai pengeluaran bulan ini sekaligus.
 * Biaya yang sudah dicatat pada bulan yang sama ditandai dan tidak dicatat dua kali.
 */
export function RecordFixedCostsModal({ fixedCosts, cashEntries, categoriesOf, categoryName, onRecord, onClose }) {
  const [date, setDate] = useState(() => toDateInputValue(new Date()));
  const expenseCategories = categoriesOf('expense');
  const validIds = useMemo(() => new Set(expenseCategories.map((category) => category.id)), [expenseCategories]);
  const fallbackId = expenseCategories.find((category) => category.id === 'cat-out-lainnya')?.id || expenseCategories[0]?.id || '';
  const activeCosts = fixedCosts.filter((cost) => cost.isActive);
  const month = date.slice(0, 7);
  const recordedIds = useMemo(
    () => new Set(cashEntries.filter((entry) => entry.sourceFixedCostId && entry.date.startsWith(month)).map((entry) => entry.sourceFixedCostId)),
    [cashEntries, month],
  );

  const [selected, setSelected] = useState(
    () => new Set(activeCosts.filter((cost) => !isNonCash(cost, categoryName(cost.categoryId))).map((cost) => cost.id)),
  );
  const [categoryMap, setCategoryMap] = useState(() =>
    Object.fromEntries(activeCosts.map((cost) => [cost.id, guessCategory(cost, categoryName(cost.categoryId), validIds, fallbackId)])),
  );

  const toRecord = activeCosts.filter((cost) => selected.has(cost.id) && !recordedIds.has(cost.id));
  const total = toRecord.reduce((sum, cost) => sum + Math.round(toMonthlyAmount(cost.amount, cost.period)), 0);

  const toggle = (id) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = () => {
    onRecord(
      toRecord.map((cost) => cost.id),
      date,
      categoryMap,
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={CalendarCheck}
      title="Catat biaya rutin bulanan"
      description="Ubah biaya operasional aktif (gaji, listrik, wifi, sewa…) menjadi catatan pengeluaran dalam sekali klik."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button icon={CalendarCheck} onClick={submit} disabled={toRecord.length === 0 || !date}>
            Catat {toRecord.length} pengeluaran · {formatRupiah(total)}
          </Button>
        </>
      }
    >
      {activeCosts.length === 0 ? (
        <EmptyState
          compact
          icon={Receipt}
          title="Belum ada biaya operasional aktif"
          description="Tambahkan gaji, listrik, wifi, atau sewa di halaman Biaya Operasional terlebih dahulu."
          action={
            <Link to="/biaya-operasional" onClick={onClose} className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
              Buka Biaya Operasional
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          <label className="flex max-w-xs flex-col gap-1 text-sm font-medium text-slate-700 dark:text-slate-300">
            Tanggal pencatatan
            <input type="date" className="form-control" value={date} onChange={(event) => setDate(event.target.value)} required />
          </label>
          <Alert tone="info">
            Nominal memakai <strong>ekuivalen bulanan</strong> (biaya tahunan ÷ 12, mingguan × 52 ÷ 12). Penyusutan peralatan tidak dicentang karena
            bukan uang yang benar-benar keluar.
          </Alert>
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {activeCosts.map((cost) => {
              const recorded = recordedIds.has(cost.id);
              const checked = selected.has(cost.id) && !recorded;
              return (
                <li key={cost.id} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center">
                  <label className="flex min-w-0 flex-1 items-start gap-2.5">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 accent-blue-600"
                      checked={checked}
                      disabled={recorded}
                      onChange={() => toggle(cost.id)}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{cost.name}</span>
                      <span className="num block text-xs text-slate-500 dark:text-slate-400">
                        {formatRupiah(Math.round(toMonthlyAmount(cost.amount, cost.period)))} / bulan
                        {cost.period !== 'monthly' && ` (dari ${formatRupiah(cost.amount)} ${cost.period === 'yearly' ? 'per tahun' : cost.period === 'weekly' ? 'per minggu' : 'per hari'})`}
                      </span>
                    </span>
                  </label>
                  {recorded ? (
                    <Badge tone="green">Sudah dicatat bulan ini</Badge>
                  ) : (
                    <select
                      className="form-control h-8 py-0 text-xs sm:w-52"
                      aria-label={`Kategori pengeluaran untuk ${cost.name}`}
                      value={categoryMap[cost.id] || fallbackId}
                      onChange={(event) => setCategoryMap((current) => ({ ...current, [cost.id]: event.target.value }))}
                      disabled={!checked}
                    >
                      {expenseCategories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Modal>
  );
}
