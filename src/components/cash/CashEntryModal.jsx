import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Save, Wallet } from 'lucide-react';
import { Modal } from '../common/Modal.jsx';
import { Button } from '../common/Button.jsx';
import { NumberInput, SegmentedControl, Select, TextArea, TextInput } from '../common/FormControls.jsx';
import { PAYMENT_METHODS } from '../../config/constants.js';
import { toDateInputValue } from '../../utils/date.js';

/** Isian cepat yang sering dipakai usaha kecil (mengisi keterangan + kategori sekaligus). */
const QUICK_PICKS = {
  expense: [
    { label: 'Gaji karyawan', categoryId: 'cat-out-gaji' },
    { label: 'Listrik', categoryId: 'cat-out-listrik' },
    { label: 'Wifi / internet', categoryId: 'cat-out-wifi' },
    { label: 'Belanja bahan kimia', categoryId: 'cat-out-bahan' },
    { label: 'Belanja kemasan', categoryId: 'cat-out-kemasan' },
    { label: 'Bensin & ongkir', categoryId: 'cat-out-transport' },
    { label: 'Sewa tempat', categoryId: 'cat-out-sewa' },
  ],
  income: [
    { label: 'Penjualan grosir', categoryId: 'cat-in-grosir' },
    { label: 'Penjualan eceran', categoryId: 'cat-in-penjualan' },
    { label: 'Jasa cuci / servis', categoryId: 'cat-in-jasa' },
    { label: 'Modal tambahan', categoryId: 'cat-in-lainnya' },
  ],
};

function createDraft(entry, defaultType, categoriesOf) {
  if (entry) return { ...entry };
  const type = defaultType || 'expense';
  return {
    id: null,
    type,
    date: toDateInputValue(new Date()),
    categoryId: categoriesOf(type)[0]?.id || '',
    description: '',
    amount: 0,
    paymentMethod: 'cash',
    notes: '',
  };
}

/**
 * Modal tambah/edit pemasukan & pengeluaran.
 * @param {{entry?: object|null, defaultType?: 'income'|'expense', categoriesOf: Function, onSave: Function, onClose: Function}} props
 */
export function CashEntryModal({ entry = null, defaultType = 'expense', categoriesOf, onSave, onClose }) {
  const [draft, setDraft] = useState(() => createDraft(entry, defaultType, categoriesOf));
  const [errors, setErrors] = useState({});
  const isEdit = Boolean(entry?.id);
  const categories = categoriesOf(draft.type);
  const categoryIds = new Set(categories.map((category) => category.id));

  const update = (patch) => {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      Object.keys(patch).forEach((key) => delete next[key]);
      return next;
    });
  };

  const changeType = (type) => {
    if (type === draft.type) return;
    update({ type, categoryId: categoriesOf(type)[0]?.id || '' });
  };

  /** Simpan; bila again=true form dikosongkan lagi untuk entri berikutnya. */
  const submit = (again = false) => {
    const result = onSave(draft);
    if (!result?.ok) {
      setErrors(result?.errors || {});
      return;
    }
    if (again) {
      setDraft((current) => ({ ...createDraft(null, current.type, categoriesOf), date: current.date, paymentMethod: current.paymentMethod }));
      setErrors({});
    } else {
      onClose();
    }
  };

  const isIncome = draft.type === 'income';

  return (
    <Modal
      open
      onClose={onClose}
      icon={Wallet}
      title={isEdit ? 'Edit catatan kas' : isIncome ? 'Catat pemasukan' : 'Catat pengeluaran'}
      description="Pemasukan & pengeluaran di luar perhitungan HPP: gaji, listrik, wifi, belanja bahan, penjualan grosir, dll."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          {!isEdit && (
            <Button variant="secondary" onClick={() => submit(true)}>
              Simpan & tambah lagi
            </Button>
          )}
          <Button icon={Save} variant={isIncome ? 'success' : 'primary'} onClick={() => submit(false)}>
            {isEdit ? 'Simpan perubahan' : 'Simpan'}
          </Button>
        </>
      }
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit(false);
        }}
      >
        <div className="sm:col-span-2">
          <SegmentedControl
            label="Jenis catatan"
            value={draft.type}
            onChange={changeType}
            options={[
              { value: 'income', label: 'Pemasukan', icon: ArrowDownLeft },
              { value: 'expense', label: 'Pengeluaran', icon: ArrowUpRight },
            ]}
          />
          {errors.type && <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{errors.type}</p>}
        </div>

        <div className="sm:col-span-2">
          <p className="mb-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">Isi cepat</p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PICKS[draft.type].map((pick) => (
              <button
                key={pick.label}
                type="button"
                onClick={() => update({ description: pick.label, categoryId: categoryIds.has(pick.categoryId) ? pick.categoryId : draft.categoryId })}
                className="rounded-full border border-slate-300 px-2.5 py-1 text-xs text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-blue-700 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
              >
                {pick.label}
              </button>
            ))}
          </div>
        </div>

        <TextInput
          label="Keterangan"
          required
          className="sm:col-span-2"
          value={draft.description}
          onChange={(value) => update({ description: value })}
          error={errors.description}
          maxLength={120}
          placeholder={isIncome ? 'Mis. Penjualan grosir ke Bengkel Maju' : 'Mis. Gaji Budi bulan Desember'}
        />
        <NumberInput label="Nominal" required prefix="Rp" value={draft.amount} onChange={(value) => update({ amount: value })} error={errors.amount} maxFractionDigits={0} />
        <TextInput label="Tanggal" required type="date" value={draft.date} onChange={(value) => update({ date: value })} error={errors.date} />
        <Select
          label="Kategori"
          value={draft.categoryId}
          onChange={(value) => update({ categoryId: value })}
          options={categories.map((category) => ({ value: category.id, label: category.name }))}
          placeholder={categories.length ? undefined : 'Belum ada kategori'}
          hint="Kelola kategori di Pengaturan."
        />
        <Select
          label="Metode pembayaran"
          value={draft.paymentMethod}
          onChange={(value) => update({ paymentMethod: value })}
          options={PAYMENT_METHODS}
        />
        <TextArea label="Catatan" className="sm:col-span-2" rows={2} value={draft.notes} onChange={(value) => update({ notes: value })} maxLength={300} />
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}
