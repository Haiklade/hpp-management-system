import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import { Boxes, ChartNoAxesColumn, Package, RotateCcw, Save, Scale, Tag, TriangleAlert, Undo2, Wheat } from 'lucide-react';
import { useAppData } from '../context/AppDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { useDocumentTitle, useUnsavedChangesGuard } from '../hooks/usePageHelpers.js';
import { computeProductMetrics } from '../services/calculationService.js';
import { createEmptyProduct } from '../services/productService.js';
import { DRAFT_STORAGE_KEY } from '../config/constants.js';
import { PageHeader, Card, CardBody, CardHeader } from '../components/common/Card.jsx';
import { Button, ButtonLink } from '../components/common/Button.jsx';
import { Alert, ErrorState } from '../components/common/Feedback.jsx';
import { Badge } from '../components/common/Badge.jsx';
import { NumberInput } from '../components/common/FormControls.jsx';
import { ProfitValue } from '../components/common/DataDisplay.jsx';
import { ProductInfoSection } from '../components/calculator/ProductInfoSection.jsx';
import { CostLinesSection } from '../components/calculator/CostLinesSection.jsx';
import { LaborSection, OverheadSection } from '../components/calculator/LaborOverheadSections.jsx';
import { MarketplaceControls, PricingControls } from '../components/calculator/PricingControls.jsx';
import { HppSummaryPanel } from '../components/calculator/HppSummaryPanel.jsx';
import { formatRupiah } from '../utils/currency.js';

function readStoredDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' && Array.isArray(parsed.materials) ? parsed : null;
  } catch {
    return null;
  }
}

function clearStoredDraft() {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    /* abaikan */
  }
}

/** Halaman kalkulator: /kalkulator (baru) dan /kalkulator/:productId (edit). */
export default function CalculatorPage() {
  const { productId } = useParams();
  return <CalculatorEditor key={productId || 'new'} productId={productId} />;
}

function CalculatorEditor({ productId }) {
  const { settings, lookups, ingredients, products, actions } = useAppData();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const summaryRef = useRef(null);
  const productCategories = lookups.categoriesOf('product');
  const isEditing = Boolean(productId);
  const existing = isEditing ? lookups.productById.get(productId) : null;

  // Inisialisasi sekali per produk (komponen di-remount saat productId berubah).
  const [initial] = useState(() => {
    if (isEditing) return existing ? { draft: structuredClone(existing), restored: false } : null;
    const empty = createEmptyProduct(settings, productCategories[0]?.id || '');
    const stored = readStoredDraft();
    return stored ? { draft: { ...empty, ...stored, id: null }, restored: true, empty } : { draft: empty, restored: false, empty };
  });
  const [draft, setDraft] = useState(initial?.draft ?? null);
  const [baseline, setBaseline] = useState(() => (initial ? JSON.stringify(isEditing ? initial.draft : initial.empty) : ''));
  const [restored, setRestored] = useState(initial?.restored ?? false);
  const [errors, setErrors] = useState({});

  const isDirty = useMemo(() => (draft ? JSON.stringify(draft) !== baseline : false), [draft, baseline]);
  const { allowNavigation } = useUnsavedChangesGuard(isEditing && isDirty);
  useDocumentTitle(isEditing ? `Edit ${existing?.name || 'produk'}` : 'Kalkulator HPP');

  // Draf produk baru disimpan otomatis agar tidak hilang saat pindah halaman / refresh.
  useEffect(() => {
    if (isEditing || !draft) return undefined;
    const handle = setTimeout(() => {
      try {
        if (isDirty) localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
        else localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        /* kapasitas penuh: draf tidak disimpan */
      }
    }, 500);
    return () => clearTimeout(handle);
  }, [draft, isDirty, isEditing]);

  const metrics = useMemo(() => (draft ? computeProductMetrics(draft, settings) : null), [draft, settings]);
  // Huruf bagian tetap berurutan (A, B, C…) walau bagian E. Overhead disembunyikan.
  const [pricingLetter, marketplaceLetter] = settings.includeOverhead ? ['F', 'G'] : ['E', 'F'];

  if (!draft) {
    return (
      <ErrorState
        title="Produk tidak ditemukan"
        description="Produk mungkin sudah dihapus. Pilih produk lain dari daftar produk."
        action={<ButtonLink to="/produk" icon={Package}>Ke Data Produk</ButtonLink>}
      />
    );
  }

  const clearErrors = (keys) =>
    setErrors((current) => {
      if (!Object.keys(current).length) return current;
      const next = { ...current };
      keys.forEach((key) => delete next[key]);
      return next;
    });

  const update = (patch) => {
    setDraft((current) => ({ ...current, ...patch }));
    clearErrors(Object.keys(patch));
  };
  const updateNested = (key) => (patch) => {
    setDraft((current) => ({ ...current, [key]: { ...current[key], ...patch } }));
    clearErrors(Object.keys(patch).map((field) => `${key}.${field}`).concat(key === 'marketplace' ? ['marketplace.total'] : []));
  };

  const handleSave = () => {
    const result = actions.saveProduct(draft);
    if (!result.ok) {
      setErrors(result.errors);
      toast.error(`Produk belum bisa disimpan. ${Object.values(result.errors)[0]}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setErrors({});
    toast.success(`Produk "${result.product.name}" tersimpan. HPP per unit ${formatRupiah(computeProductMetrics(result.product, settings).hppPerUnit, { precise: true })}.`);
    if (!isEditing) {
      clearStoredDraft();
      allowNavigation();
      navigate(`/kalkulator/${result.product.id}`, { replace: true });
    } else {
      setDraft(structuredClone(result.product));
      setBaseline(JSON.stringify(result.product));
    }
  };

  const handleReset = async () => {
    if (isEditing) {
      const ok = await confirm({ title: 'Batalkan perubahan?', message: 'Semua perubahan sejak terakhir disimpan akan dikembalikan.', confirmText: 'Batalkan perubahan' });
      if (ok) {
        setDraft(JSON.parse(baseline));
        setErrors({});
      }
      return;
    }
    const ok = await confirm({ title: 'Kosongkan formulir?', message: 'Semua isian produk baru ini akan dihapus.', confirmText: 'Kosongkan' });
    if (!ok) return;
    const empty = createEmptyProduct(settings, productCategories[0]?.id || '');
    clearStoredDraft();
    setDraft(empty);
    setBaseline(JSON.stringify(empty));
    setErrors({});
    setRestored(false);
  };

  const errorMessages = Object.values(errors);
  const threshold = settings.lowMarginThreshold;
  const scrollToSummary = () => summaryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="pb-20 xl:pb-0">
      <PageHeader
        title={isEditing ? `Edit: ${existing.name}` : 'Kalkulator HPP'}
        description={
          isEditing
            ? 'Data kalkulasi produk dimuat ulang. Perubahan HPP atau harga dicatat ke riwayat saat disimpan.'
            : `Hitung Harga Pokok Produksi secara real-time dari ${settings.includeOverhead ? 'bahan, kemasan, tenaga kerja, dan overhead' : 'bahan, kemasan, dan tenaga kerja'}.`
        }
        badge={isEditing && isDirty ? <Badge tone="amber">Belum disimpan</Badge> : !isEditing && isDirty ? <Badge tone="blue">Draf tersimpan otomatis</Badge> : null}
        actions={
          <>
            <Button variant="ghost" icon={isEditing ? Undo2 : RotateCcw} onClick={handleReset} disabled={!isDirty}>
              {isEditing ? 'Batalkan' : 'Kosongkan'}
            </Button>
            {isEditing && (
              <ButtonLink to={`/simulasi?produk=${productId}`} variant="secondary" icon={Scale}>
                Simulasi harga
              </ButtonLink>
            )}
            <Button icon={Save} onClick={handleSave}>
              Simpan Produk
            </Button>
          </>
        }
      />

      {restored && (
        <Alert
          tone="info"
          className="mb-4"
          title="Draf produk dipulihkan"
          action={
            <Button variant="secondary" size="sm" onClick={handleReset}>
              Mulai dari kosong
            </Button>
          }
        >
          Isian produk baru dari sesi sebelumnya dimuat kembali.
        </Alert>
      )}

      {errorMessages.length > 0 && (
        <Alert tone="danger" icon={TriangleAlert} className="mb-4" title="Periksa kembali isian berikut">
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {errorMessages.slice(0, 8).map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <ProductInfoSection
            draft={draft}
            onChange={update}
            errors={errors}
            categories={productCategories}
            existingSkus={products.filter((item) => item.id !== draft.id).map((item) => item.sku)}
          />
          <CostLinesSection
            kind="material"
            icon={Wheat}
            title="B. Biaya Bahan Baku"
            description="Harga per satuan = harga beli ÷ isi bersih. Biaya = harga per satuan × pemakaian."
            lines={draft.materials}
            lineResults={metrics.production.materials.items}
            total={metrics.production.materials.total}
            errors={errors}
            onChange={(materials) => update({ materials })}
            ingredients={ingredients}
            ingredientById={lookups.ingredientById}
            categoryName={lookups.categoryName}
            batchYield={draft.batchYield}
            yieldUnit={draft.yieldUnit}
          />
          <CostLinesSection
            kind="packaging"
            icon={Boxes}
            title="C. Biaya Kemasan & Pelengkap"
            description="Stiker, plastik, box, label, segel, sendok, dan pelengkap lain."
            lines={draft.packaging}
            lineResults={metrics.production.packaging.items}
            total={metrics.production.packaging.total}
            errors={errors}
            onChange={(packaging) => update({ packaging })}
            ingredients={ingredients}
            ingredientById={lookups.ingredientById}
            categoryName={lookups.categoryName}
            batchYield={draft.batchYield}
            yieldUnit={draft.yieldUnit}
          />
          <LaborSection
            labor={draft.labor}
            onChange={updateNested('labor')}
            laborCost={metrics.production.laborCost}
            batchYield={draft.batchYield}
            yieldUnit={draft.yieldUnit}
            error={errors.labor}
          />
          {settings.includeOverhead && (
            <OverheadSection
              items={draft.overhead}
              onChange={(overhead) => update({ overhead })}
              breakdown={metrics.production.overhead}
              directCost={metrics.production.directCost}
              errors={errors}
            />
          )}
          <Card>
            <CardHeader icon={Tag} title={`${pricingLetter}. Harga Jual & Target Penjualan`} description="Tentukan harga dari target margin atau markup, lalu bulatkan." />
            <CardBody className="space-y-5">
              <PricingControls pricing={draft.pricing} onChange={updateNested('pricing')} errors={errors} />
              <NumberInput
                label="Target penjualan per bulan"
                suffix={draft.yieldUnit}
                value={draft.monthlyTargetUnits}
                onChange={(monthlyTargetUnits) => update({ monthlyTargetUnits })}
                error={errors.monthlyTargetUnits}
                hint="Dipakai untuk estimasi keuntungan, target omzet, dan BEP. Bukan data penjualan aktual."
                maxFractionDigits={0}
                className="max-w-xs"
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader icon={ChartNoAxesColumn} title={`${marketplaceLetter}. Diskon & Biaya Marketplace`} description="Potongan dihitung dari harga setelah diskon." term="platformFee" />
            <CardBody>
              <MarketplaceControls
                marketplace={draft.marketplace}
                onChange={updateNested('marketplace')}
                errors={errors}
                onUseDefaults={() => updateNested('marketplace')({ ...settings.defaultMarketplace, enabled: true })}
              />
            </CardBody>
          </Card>
        </div>

        <div ref={summaryRef} className="scroll-mt-20 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:self-start xl:overflow-y-auto">
          <HppSummaryPanel metrics={metrics} product={draft} threshold={threshold}>
            <Button icon={Save} onClick={handleSave} className="w-full">
              Simpan Produk
            </Button>
          </HppSummaryPanel>
        </div>
      </div>

      {/* Bilah ringkasan untuk layar kecil. Dirender ke <body> (portal) agar selalu menempel ke layar,
          tidak terpengaruh transform/animasi pada pembungkus halaman. */}
      {createPortal(
        <div className="no-print fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 border-t border-slate-200 bg-white/95 px-4 py-2 backdrop-blur-md lg:bottom-0 lg:left-64 xl:hidden dark:border-slate-800 dark:bg-slate-900/95">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <button type="button" onClick={scrollToSummary} className="grid min-w-0 flex-1 grid-cols-3 gap-2 text-left" aria-label="Lihat ringkasan HPP lengkap">
              <span className="min-w-0">
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">HPP / {draft.yieldUnit || 'unit'}</span>
                <span className="num block truncate text-sm font-semibold text-slate-900 dark:text-slate-50">{formatRupiah(metrics.hppPerUnit)}</span>
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">Harga jual</span>
                <span className="num block truncate text-sm font-semibold text-slate-900 dark:text-slate-50">{formatRupiah(metrics.sellingPrice)}</span>
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">Profit / unit</span>
                <ProfitValue value={metrics.netProfitPerUnit} className="block truncate text-sm font-semibold" />
              </span>
            </button>
            <Button size="md" icon={Save} onClick={handleSave}>
              Simpan
            </Button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
