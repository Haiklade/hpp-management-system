import { useMemo, useState } from 'react';
import { PackagePlus } from 'lucide-react';
import { Modal } from '../common/Modal.jsx';
import { Button } from '../common/Button.jsx';
import { NumberInput, Select, TextInput } from '../common/FormControls.jsx';
import { Alert } from '../common/Feedback.jsx';
import { calculateLineCost } from '../../services/calculationService.js';
import { createLineItem, defaultUsageUnitFor, lineItemFromIngredient } from '../../services/productService.js';
import { areUnitsCompatible, getCompatibleUnits, getGroupedUnitOptions, getUnitShortLabel } from '../../utils/unitConversion.js';
import { validateLineItem } from '../../utils/validation.js';
import { formatNumber, formatRupiah } from '../../utils/currency.js';
import { LINE_BASIS_OPTIONS } from '../../config/constants.js';

/**
 * Modal tambah/edit baris bahan atau kemasan.
 * kind: "material" | "packaging"
 */
export function LineItemModal({ open, kind, initialLine, ingredients, categoryName, batchYield, yieldUnit, onSave, onClose }) {
  const isEdit = Boolean(initialLine);
  const [line, setLine] = useState(() => initialLine || createLineItem(kind));
  const [errors, setErrors] = useState({});
  const title = kind === 'packaging' ? 'Kemasan & Pelengkap' : 'Bahan Baku';

  const ingredientOptions = useMemo(() => {
    const groups = new Map();
    ingredients.forEach((ingredient) => {
      const group = categoryName(ingredient.categoryId);
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push({ value: ingredient.id, label: `${ingredient.name} — ${formatRupiah(ingredient.purchasePrice)} / ${formatNumber(ingredient.packageSize)} ${getUnitShortLabel(ingredient.unit)}` });
    });
    const entries = Array.from(groups.entries()).map(([label, options]) => ({ label, options }));
    // Untuk kemasan tampilkan grup Kemasan/Pelengkap lebih dulu.
    if (kind === 'packaging') {
      const rank = (group) => (/kemasan|pelengkap/i.test(group.label) ? 0 : 1);
      entries.sort((a, b) => rank(a) - rank(b));
    }
    return entries;
  }, [ingredients, categoryName, kind]);

  const preview = calculateLineCost(line, batchYield || 0);
  const usageUnitOptions = getGroupedUnitOptions(getCompatibleUnits(line.purchaseUnit));

  const update = (patch) => {
    setLine((current) => {
      const next = { ...current, ...patch };
      if (patch.purchaseUnit && !areUnitsCompatible(next.usageUnit, patch.purchaseUnit)) {
        next.usageUnit = defaultUsageUnitFor(patch.purchaseUnit);
      }
      return next;
    });
  };

  const pickIngredient = (ingredientId) => {
    const ingredient = ingredients.find((item) => item.id === ingredientId);
    if (!ingredient) return;
    setLine((current) => lineItemFromIngredient(ingredient, kind, { id: current.id, usageQty: current.usageQty, basis: current.basis }));
    setErrors({});
  };

  const submit = (addAnother) => {
    const validation = validateLineItem(line);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }
    onSave({ ...line, name: line.name.trim() }, { addAnother });
    if (addAnother) {
      setLine(createLineItem(kind, { basis: line.basis }));
      setErrors({});
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={PackagePlus}
      title={`${isEdit ? 'Edit' : 'Tambah'} ${title}`}
      description="Pilih dari master bahan atau isi manual. Harga disalin sebagai snapshot ke produk."
      size="lg"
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
          <Button onClick={() => submit(false)}>{isEdit ? 'Simpan perubahan' : 'Tambahkan'}</Button>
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
        <Select
          label="Ambil dari Master Bahan Baku"
          className="sm:col-span-2"
          value={line.ingredientId || ''}
          onChange={pickIngredient}
          options={ingredientOptions}
          placeholder={ingredients.length ? '— Pilih bahan tersimpan (opsional) —' : 'Master bahan masih kosong'}
          disabled={ingredients.length === 0}
          hint="Data master tidak berubah saat Anda mengedit angka di sini."
        />
        <TextInput label="Nama" required value={line.name} onChange={(name) => update({ name })} error={errors.name} className="sm:col-span-2" maxLength={120} autoFocus />
        <NumberInput label="Harga beli per kemasan" required prefix="Rp" value={line.purchasePrice} onChange={(purchasePrice) => update({ purchasePrice })} error={errors.purchasePrice} />
        <div className="grid grid-cols-2 gap-3">
          <NumberInput label="Isi bersih" required value={line.packageSize} onChange={(packageSize) => update({ packageSize })} error={errors.packageSize} maxFractionDigits={3} />
          <Select label="Satuan beli" value={line.purchaseUnit} onChange={(purchaseUnit) => update({ purchaseUnit })} options={getGroupedUnitOptions()} error={errors.purchaseUnit} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <NumberInput label="Jumlah pemakaian" required value={line.usageQty} onChange={(usageQty) => update({ usageQty })} error={errors.usageQty} maxFractionDigits={3} />
          <Select label="Satuan pakai" value={line.usageUnit} onChange={(usageUnit) => update({ usageUnit })} options={usageUnitOptions} error={errors.usageUnit} />
        </div>
        <Select
          label="Dasar pemakaian"
          value={line.basis}
          onChange={(basis) => update({ basis })}
          options={LINE_BASIS_OPTIONS}
          hint={line.basis === 'unit' ? `Pemakaian dikali ${formatNumber(batchYield || 0)} ${yieldUnit} per batch.` : 'Pemakaian untuk satu batch produksi.'}
        />
        <div className="sm:col-span-2">
          {preview.ok ? (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-800/40">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Harga per {getUnitShortLabel(line.usageUnit)}</p>
                <p className="num font-semibold">{formatRupiah(preview.pricePerUsageUnit, { precise: true })}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Total pemakaian / batch</p>
                <p className="num font-semibold">
                  {formatNumber(preview.totalUsage, { maximumFractionDigits: 3 })} {getUnitShortLabel(line.usageUnit)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Biaya per batch</p>
                <p className="num font-semibold text-blue-700 dark:text-blue-300">{formatRupiah(preview.cost, { precise: true })}</p>
              </div>
            </div>
          ) : (
            <Alert tone="warning">{preview.error}</Alert>
          )}
        </div>
        <button type="submit" className="sr-only">
          Simpan
        </button>
      </form>
    </Modal>
  );
}
