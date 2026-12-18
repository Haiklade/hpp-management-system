import { useState } from 'react';
import { Receipt, Save } from 'lucide-react';
import { Modal } from '../common/Modal.jsx';
import { Button } from '../common/Button.jsx';
import { NumberInput, SegmentedControl, Select, TextArea, TextInput } from '../common/FormControls.jsx';
import { ProfitValue, SummaryRow } from '../common/DataDisplay.jsx';
import { calculateTransaction } from '../../services/calculationService.js';
import { formatRupiah } from '../../utils/currency.js';
import { toDateInputValue } from '../../utils/date.js';

const CHANNELS = [
  { value: 'direct', label: 'Langsung / offline' },
  { value: 'marketplace', label: 'Marketplace' },
];

/** Potongan default dari pengaturan marketplace produk. */
function feesFor(channel, marketplace, quantity) {
  if (channel !== 'marketplace') return { feePct: 0, fixedFee: 0 };
  const units = Math.max(1, Number(marketplace.unitsPerTransaction) || 1);
  return {
    feePct: Number(marketplace.adminFeePct || 0) + Number(marketplace.paymentFeePct || 0) + Number(marketplace.otherFeePct || 0),
    fixedFee: Number(marketplace.fixedFeePerTransaction || 0) * Math.ceil(Math.max(1, quantity) / units),
  };
}

/** Isi form dari produk terpilih (harga, diskon, HPP snapshot, potongan). */
function fromProduct(item, current, defaultMarketplace) {
  if (!item) return current;
  const { product, metrics } = item;
  const marketplace = product.marketplace.enabled ? product.marketplace : defaultMarketplace;
  const channel = product.marketplace.enabled ? 'marketplace' : 'direct';
  return {
    ...current,
    productId: product.id,
    channel,
    unitPrice: metrics.sellingPrice,
    discountPct: product.marketplace.discountPct || 0,
    hppPerUnit: metrics.hppPerUnit,
    ...feesFor(channel, marketplace, current.quantity),
  };
}

/**
 * Modal "Catat Penjualan" — transaksi aktual untuk dibandingkan dengan estimasi.
 * HPP per unit disalin dari produk saat transaksi dicatat (snapshot).
 */
export function TransactionFormModal({ enrichedProducts, defaultMarketplace, initialProductId, onSave, onClose }) {
  const [draft, setDraft] = useState(() => {
    const base = { productId: '', date: toDateInputValue(new Date()), channel: 'direct', quantity: 1, unitPrice: 0, discountPct: 0, feePct: 0, fixedFee: 0, hppPerUnit: 0, notes: '' };
    const item = enrichedProducts.find((entry) => entry.product.id === initialProductId) || enrichedProducts[0];
    return fromProduct(item, base, defaultMarketplace);
  });
  const [errors, setErrors] = useState({});
  const selected = enrichedProducts.find((entry) => entry.product.id === draft.productId);
  const result = calculateTransaction(draft);

  const update = (patch) => {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      Object.keys(patch).forEach((key) => delete next[key]);
      return next;
    });
  };

  const marketplaceSource = selected?.product.marketplace.enabled ? selected.product.marketplace : defaultMarketplace;

  const submit = () => {
    const response = onSave(draft);
    if (response.ok) onClose();
    else setErrors(response.errors || {});
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={Receipt}
      title="Catat penjualan"
      description="Transaksi nyata dipakai sebagai data AKTUAL dan dibandingkan dengan estimasi dari target produk."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button icon={Save} onClick={submit} disabled={enrichedProducts.length === 0}>
            Simpan transaksi
          </Button>
        </>
      }
    >
      <form
        className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Produk"
            required
            className="sm:col-span-2"
            value={draft.productId}
            onChange={(productId) => setDraft((current) => fromProduct(enrichedProducts.find((entry) => entry.product.id === productId), current, defaultMarketplace))}
            options={enrichedProducts.map(({ product }) => ({ value: product.id, label: product.name }))}
            error={errors.productId}
            placeholder={enrichedProducts.length ? undefined : 'Belum ada produk'}
          />
          <TextInput label="Tanggal" required type="date" value={draft.date} onChange={(date) => update({ date })} error={errors.date} />
          <NumberInput
            label="Jumlah terjual"
            required
            suffix={selected?.product.yieldUnit || 'unit'}
            value={draft.quantity}
            onChange={(quantity) => update({ quantity, ...(draft.channel === 'marketplace' ? { fixedFee: feesFor('marketplace', marketplaceSource, quantity).fixedFee } : {}) })}
            error={errors.quantity}
            maxFractionDigits={2}
          />
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Saluran penjualan</p>
            <SegmentedControl label="Saluran penjualan" value={draft.channel} options={CHANNELS} onChange={(channel) => update({ channel, ...feesFor(channel, marketplaceSource, draft.quantity) })} />
          </div>
          <NumberInput label="Harga jual / unit" required prefix="Rp" value={draft.unitPrice} onChange={(unitPrice) => update({ unitPrice })} error={errors.unitPrice} maxFractionDigits={0} />
          <NumberInput label="Diskon" suffix="%" value={draft.discountPct} onChange={(discountPct) => update({ discountPct })} error={errors.discountPct} />
          {draft.channel === 'marketplace' && (
            <>
              <NumberInput label="Potongan platform" suffix="%" value={draft.feePct} onChange={(feePct) => update({ feePct })} error={errors.feePct} hint="Admin + pembayaran + layanan" />
              <NumberInput label="Biaya tetap (total transaksi)" prefix="Rp" value={draft.fixedFee} onChange={(fixedFee) => update({ fixedFee })} error={errors.fixedFee} maxFractionDigits={0} />
            </>
          )}
          <NumberInput label="HPP / unit (snapshot)" term="snapshot" prefix="Rp" value={draft.hppPerUnit} onChange={(hppPerUnit) => update({ hppPerUnit })} hint="Diambil dari HPP produk saat ini." />
          <TextArea label="Catatan" className="sm:col-span-2" rows={2} value={draft.notes} onChange={(notes) => update({ notes })} maxLength={300} />
        </div>
        <div className="h-fit rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="mb-2 text-sm font-semibold text-slate-900 dark:text-slate-100">Ringkasan transaksi</p>
          <SummaryRow label="Penjualan kotor" value={formatRupiah(result.grossSales)} />
          <SummaryRow label="Diskon" value={`− ${formatRupiah(result.discountAmount)}`} muted />
          <SummaryRow label="Omzet" value={formatRupiah(result.revenue)} strong />
          <SummaryRow label="Potongan platform" value={`− ${formatRupiah(result.platformFees)}`} muted />
          <SummaryRow label="HPP terjual" value={`− ${formatRupiah(result.cogs)}`} muted />
          <SummaryRow label="Profit bersih" value={<ProfitValue value={result.netProfit} />} strong className="border-t border-slate-200 pt-2 dark:border-slate-800" />
        </div>
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}
