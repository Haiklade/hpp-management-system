import { Factory, Plus, Trash, Users } from 'lucide-react';
import { Card, CardBody, CardHeader } from '../common/Card.jsx';
import { NumberInput, SegmentedControl } from '../common/FormControls.jsx';
import { Button } from '../common/Button.jsx';
import { LABOR_METHODS, OVERHEAD_METHODS } from '../../config/constants.js';
import { formatNumber, formatRupiah } from '../../utils/currency.js';
import { generateId } from '../../utils/id.js';

/** D. Biaya tenaga kerja: per batch, per unit, atau berdasarkan jam kerja. */
export function LaborSection({ labor, onChange, laborCost, batchYield, yieldUnit, error }) {
  return (
    <Card>
      <CardHeader icon={Users} title="D. Biaya Tenaga Kerja" description="Upah yang dibayar untuk memproduksi satu batch." />
      <CardBody className="space-y-4">
        <SegmentedControl label="Metode biaya tenaga kerja" value={labor.method} onChange={(method) => onChange({ method })} options={LABOR_METHODS} />
        {labor.method === 'batch' && (
          <NumberInput label="Biaya tenaga kerja per batch" prefix="Rp" value={labor.amountPerBatch} onChange={(amountPerBatch) => onChange({ amountPerBatch })} error={error} className="max-w-sm" />
        )}
        {labor.method === 'unit' && (
          <NumberInput
            label={`Biaya per ${yieldUnit || 'unit'}`}
            prefix="Rp"
            value={labor.ratePerUnit}
            onChange={(ratePerUnit) => onChange({ ratePerUnit })}
            hint={`Dikali ${formatNumber(batchYield || 0)} ${yieldUnit} per batch.`}
            error={error}
            className="max-w-sm"
          />
        )}
        {labor.method === 'hourly' && (
          <div className="grid gap-4 sm:grid-cols-3">
            <NumberInput label="Jam kerja per batch" suffix="jam" value={labor.hours} onChange={(hours) => onChange({ hours })} maxFractionDigits={2} error={error} />
            <NumberInput label="Upah per jam" prefix="Rp" value={labor.hourlyRate} onChange={(hourlyRate) => onChange({ hourlyRate })} />
            <NumberInput label="Jumlah pekerja" suffix="orang" value={labor.workers} onChange={(workers) => onChange({ workers })} maxFractionDigits={0} />
          </div>
        )}
        <p className="num text-sm text-slate-600 dark:text-slate-400">
          Total tenaga kerja per batch: <span className="font-semibold text-slate-900 dark:text-slate-100">{formatRupiah(laborCost)}</span>
        </p>
      </CardBody>
    </Card>
  );
}

/** E. Overhead: tiap item punya metode alokasi sendiri. */
export function OverheadSection({ items, onChange, breakdown, directCost, errors }) {
  const costById = new Map(breakdown.items.map((item) => [item.id, item.cost]));
  const updateItem = (id, patch) => onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  return (
    <Card>
      <CardHeader
        icon={Factory}
        title="E. Biaya Overhead"
        term="overhead"
        description={`Metode "% biaya produksi" dihitung dari biaya langsung (${formatRupiah(directCost)}).`}
        actions={
          <Button size="sm" variant="secondary" icon={Plus} onClick={() => onChange([...items, { id: generateId('ovh'), name: '', method: 'batch', value: 0 }])}>
            Tambah item
          </Button>
        }
      />
      <CardBody className="space-y-3">
        {items.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">Tidak ada overhead. Tambahkan item bila ada.</p>}
        {items.map((item) => (
          // Mobile: baris 1 = nama + hapus, baris 2 = metode + nilai + hasil. Desktop: satu baris.
          <div
            key={item.id}
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-slate-200 p-2.5 sm:grid-cols-[1.4fr_1fr_1fr_auto_auto] sm:items-end sm:border-0 sm:p-0 dark:border-slate-800"
          >
            <label className="block max-sm:col-span-2">
              <span className="sr-only">Nama overhead</span>
              <input
                className="form-control"
                value={item.name}
                onChange={(event) => updateItem(item.id, { name: event.target.value })}
                placeholder="Nama overhead"
                aria-label="Nama overhead"
                maxLength={80}
              />
            </label>
            <label className="block">
              <span className="sr-only">Metode alokasi</span>
              <select className="form-control" value={item.method} onChange={(event) => updateItem(item.id, { method: event.target.value })} aria-label={`Metode alokasi ${item.name}`}>
                {OVERHEAD_METHODS.map((method) => (
                  <option key={method.value} value={method.value}>
                    {method.label}
                  </option>
                ))}
              </select>
            </label>
            <NumberInput
              value={item.value}
              onChange={(value) => updateItem(item.id, { value })}
              prefix={item.method === 'percent' ? undefined : 'Rp'}
              suffix={item.method === 'percent' ? '%' : undefined}
              aria-label={`Nilai ${item.name || 'overhead'}`}
              error={errors[`overhead.${item.id}`]}
            />
            <p className="num text-right text-sm whitespace-nowrap text-slate-600 sm:min-w-28 sm:pb-2 dark:text-slate-400">
              = {formatRupiah(costById.get(item.id) ?? 0, { precise: true })}
            </p>
            <Button
              variant="ghost"
              size="icon-sm"
              icon={Trash}
              onClick={() => onChange(items.filter((current) => current.id !== item.id))}
              aria-label={`Hapus overhead ${item.name}`}
              className="justify-self-end text-red-600 hover:bg-red-50 max-sm:col-start-3 max-sm:row-start-1 sm:mb-1 dark:text-red-400 dark:hover:bg-red-950/50"
            />
          </div>
        ))}
        <p className="num border-t border-slate-200 pt-3 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
          Total overhead per batch: <span className="font-semibold text-slate-900 dark:text-slate-100">{formatRupiah(breakdown.total, { precise: true })}</span>
        </p>
      </CardBody>
    </Card>
  );
}
