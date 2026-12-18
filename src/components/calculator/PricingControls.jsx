import { NumberInput, PercentSlider, SegmentedControl, Select, Toggle } from '../common/FormControls.jsx';
import { Alert } from '../common/Feedback.jsx';
import { PRICE_MODES, PRICING_METHODS, ROUNDING_MODES, ROUNDING_STEPS } from '../../config/constants.js';
import { formatPercent } from '../../utils/currency.js';
import { Info } from 'lucide-react';

/** Margin → markup ekuivalen dan sebaliknya (untuk edukasi pengguna). */
function equivalentText(method, value) {
  const ratio = Number(value) / 100;
  if (method === 'margin') {
    if (ratio >= 1) return null;
    return `Target margin ${formatPercent(value)} setara markup ${formatPercent((ratio / (1 - ratio)) * 100)} dari HPP.`;
  }
  return `Markup ${formatPercent(value)} setara margin ${formatPercent((ratio / (1 + ratio)) * 100)} dari harga jual.`;
}

/**
 * Kontrol harga jual (dipakai di Kalkulator & Simulasi).
 * pricing: { method, targetMarginPct, markupPct, roundingStep, roundingMode, priceMode, manualPrice }
 */
export function PricingControls({ pricing, onChange, errors = {}, showPriceMode = true }) {
  const equivalence = equivalentText(pricing.method, pricing.method === 'markup' ? pricing.markupPct : pricing.targetMarginPct);
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Metode perhitungan</p>
        <SegmentedControl label="Metode perhitungan harga" value={pricing.method} onChange={(method) => onChange({ method })} options={PRICING_METHODS} />
      </div>
      {pricing.method === 'margin' ? (
        <PercentSlider
          label="Target margin"
          term="margin"
          value={pricing.targetMarginPct}
          onChange={(targetMarginPct) => onChange({ targetMarginPct })}
          max={90}
          error={errors['pricing.targetMarginPct']}
          hint="Harga = HPP ÷ (1 − margin). Harus di bawah 100%."
        />
      ) : (
        <PercentSlider
          label="Markup"
          term="markup"
          value={pricing.markupPct}
          onChange={(markupPct) => onChange({ markupPct })}
          max={300}
          step={1}
          error={errors['pricing.markupPct']}
          hint="Harga = HPP × (1 + markup)."
        />
      )}
      {equivalence && (
        <Alert tone="info" icon={Info}>
          {equivalence}
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Pembulatan harga"
          term="rounding"
          value={String(pricing.roundingStep)}
          onChange={(value) => onChange({ roundingStep: Number(value) })}
          options={ROUNDING_STEPS.map((option) => ({ value: String(option.value), label: option.label }))}
        />
        <Select
          label="Arah pembulatan"
          value={pricing.roundingMode}
          onChange={(roundingMode) => onChange({ roundingMode })}
          options={ROUNDING_MODES}
          disabled={!Number(pricing.roundingStep)}
        />
      </div>
      {showPriceMode && (
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Harga jual final</p>
            <SegmentedControl label="Sumber harga jual final" value={pricing.priceMode} onChange={(priceMode) => onChange({ priceMode })} options={PRICE_MODES} />
          </div>
          {pricing.priceMode === 'manual' && (
            <NumberInput
              label="Harga jual manual"
              prefix="Rp"
              value={pricing.manualPrice}
              onChange={(manualPrice) => onChange({ manualPrice })}
              error={errors['pricing.manualPrice']}
              className="max-w-xs"
            />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Kontrol diskon & potongan marketplace (dipakai di Kalkulator & Simulasi).
 */
export function MarketplaceControls({ marketplace, onChange, errors = {}, onUseDefaults }) {
  return (
    <div className="space-y-4">
      <Toggle
        label="Jual via marketplace / aplikasi pesan-antar"
        description="Aktifkan untuk memperhitungkan biaya admin, pembayaran, dan layanan platform."
        checked={marketplace.enabled}
        onChange={(enabled) => onChange({ enabled })}
      />
      <NumberInput
        label="Diskon promo"
        suffix="%"
        value={marketplace.discountPct}
        onChange={(discountPct) => onChange({ discountPct })}
        error={errors['marketplace.discountPct']}
        hint="Berlaku untuk penjualan langsung maupun marketplace. Maksimal 100%."
        className="max-w-xs"
      />
      {marketplace.enabled && (
        <div className="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="grid gap-4 sm:grid-cols-3">
            <NumberInput label="Biaya admin" suffix="%" value={marketplace.adminFeePct} onChange={(adminFeePct) => onChange({ adminFeePct })} error={errors['marketplace.adminFeePct']} />
            <NumberInput label="Biaya pembayaran" suffix="%" value={marketplace.paymentFeePct} onChange={(paymentFeePct) => onChange({ paymentFeePct })} error={errors['marketplace.paymentFeePct']} />
            <NumberInput label="Biaya layanan lain" suffix="%" value={marketplace.otherFeePct} onChange={(otherFeePct) => onChange({ otherFeePct })} error={errors['marketplace.otherFeePct']} hint="mis. program gratis ongkir" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberInput
              label="Biaya tetap per transaksi"
              prefix="Rp"
              value={marketplace.fixedFeePerTransaction}
              onChange={(fixedFeePerTransaction) => onChange({ fixedFeePerTransaction })}
              error={errors['marketplace.fixedFeePerTransaction']}
            />
            <NumberInput
              label="Rata-rata unit per transaksi"
              term="unitsPerTransaction"
              value={marketplace.unitsPerTransaction}
              onChange={(unitsPerTransaction) => onChange({ unitsPerTransaction })}
              error={errors['marketplace.unitsPerTransaction']}
              maxFractionDigits={2}
            />
          </div>
          {errors['marketplace.total'] && <p className="text-xs font-medium text-red-600 dark:text-red-400">{errors['marketplace.total']}</p>}
          {onUseDefaults && (
            <button type="button" onClick={onUseDefaults} className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400">
              Gunakan nilai default dari Pengaturan
            </button>
          )}
        </div>
      )}
    </div>
  );
}
