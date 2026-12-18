import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  CircleCheck,
  Info,
  Layers,
  RotateCcw,
  Save,
  Scale,
  ShoppingBag,
  Tag,
  Target,
  TriangleAlert,
  TrendingUp,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { useDocumentTitle } from '../hooks/usePageHelpers.js';
import { Card, CardBody, CardHeader, PageHeader } from '../components/common/Card.jsx';
import { Button, ButtonLink } from '../components/common/Button.jsx';
import { Alert, EmptyState } from '../components/common/Feedback.jsx';
import { NumberInput, Select, TextInput } from '../components/common/FormControls.jsx';
import { Tabs } from '../components/common/Tabs.jsx';
import { MarginValue, ProfitValue, StatCard, SummaryRow } from '../components/common/DataDisplay.jsx';
import { ChartCard, ChartLegend, ChartTooltip } from '../components/charts/ChartCard.jsx';
import { useChartTheme } from '../components/charts/chartTheme.js';
import { MarketplaceControls, PricingControls } from '../components/calculator/PricingControls.jsx';
import {
  bepSensitivity,
  calculateBep,
  calculateMarketplace,
  calculatePricing,
  calculateScenario,
  computeProductMetrics,
  estimateBepTime,
  priceForTargetNetMargin,
  priceFromMargin,
  projectMonthlyProfit,
  roundPrice,
  summarizeFixedCosts,
} from '../services/calculationService.js';
import { createDefaultScenarios } from '../services/productService.js';
import { formatCompactRupiah, formatNumber, formatPercent, formatRupiah } from '../utils/currency.js';

const TABS = [
  { value: 'price', label: 'Harga & Margin', icon: Tag },
  { value: 'marketplace', label: 'Biaya Marketplace', icon: ShoppingBag },
  { value: 'bep', label: 'BEP', icon: Target },
  { value: 'scenario', label: 'Skenario', icon: Layers },
];

const MARGIN_LADDER = [20, 30, 40, 50, 60];

/** Nilai awal simulasi dari produk, atau dari pengaturan default untuk HPP manual. */
function initialState(product, metrics, settings, totalFixedMonthly) {
  const pricing = product
    ? { ...product.pricing }
    : {
        method: settings.defaultPricingMethod,
        targetMarginPct: settings.defaultTargetMarginPct,
        markupPct: settings.defaultMarkupPct,
        roundingStep: settings.roundingStep,
        roundingMode: settings.roundingMode,
        priceMode: 'auto',
        manualPrice: 0,
      };
  const marketplace = product ? { ...product.marketplace } : { ...settings.defaultMarketplace };
  const monthlyUnits = product ? product.monthlyTargetUnits || 0 : 100;
  return {
    manualName: '',
    manualHpp: 0,
    pricing,
    marketplace,
    monthlyUnits,
    fixedCost: Math.round(totalFixedMonthly),
    scenarios: product?.scenarios?.length ? product.scenarios.map((scenario) => ({ ...scenario })) : product ? createDefaultScenarios(product, metrics, settings) : [],
  };
}

export default function PriceSimulator() {
  useDocumentTitle('Simulasi Harga Jual');
  const { enrichedProducts, fixedCosts, settings } = useAppData();
  const [params, setParams] = useSearchParams();
  const productId = params.get('produk') || '';
  const selected = enrichedProducts.find((item) => item.product.id === productId) || null;
  const totalFixedMonthly = useMemo(() => summarizeFixedCosts(fixedCosts).totalMonthly, [fixedCosts]);

  const productOptions = enrichedProducts
    .map(({ product }) => ({ value: product.id, label: `${product.name}${product.sku ? ` (${product.sku})` : ''}` }))
    .sort((a, b) => a.label.localeCompare(b.label, 'id-ID'));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Simulasi Harga Jual"
        description="Uji harga jual, margin, potongan marketplace, BEP, dan skenario harga — tanpa mengubah data sampai Anda menerapkannya."
      />
      <Card>
        <CardBody className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <Select
            label="Sumber HPP"
            value={productId}
            onChange={(value) => setParams(value ? { produk: value } : {})}
            options={[{ value: '', label: 'Input HPP manual (tanpa produk)' }, ...productOptions]}
          />
          {selected && (
            <ButtonLink to={`/kalkulator/${selected.product.id}`} variant="secondary">
              Buka di kalkulator
            </ButtonLink>
          )}
        </CardBody>
      </Card>
      {productId && !selected ? (
        <EmptyState
          icon={Scale}
          title="Produk tidak ditemukan"
          description="Produk mungkin sudah dihapus. Pilih produk lain atau gunakan input HPP manual."
          action={
            <Button variant="secondary" onClick={() => setParams({})}>
              Gunakan HPP manual
            </Button>
          }
        />
      ) : (
        <SimulatorWorkspace
          key={productId || 'manual'}
          item={selected}
          settings={settings}
          totalFixedMonthly={totalFixedMonthly}
        />
      )}
    </div>
  );
}

function SimulatorWorkspace({ item, settings, totalFixedMonthly }) {
  const { actions } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();
  const theme = useChartTheme();
  const product = item?.product || null;
  const [state, setState] = useState(() => initialState(product, item?.metrics, settings, totalFixedMonthly));
  const [tab, setTab] = useState('price');

  const patch = (changes) => setState((current) => ({ ...current, ...changes }));
  const patchPricing = (changes) => setState((current) => ({ ...current, pricing: { ...current.pricing, ...changes } }));
  const patchMarketplace = (changes) => setState((current) => ({ ...current, marketplace: { ...current.marketplace, ...changes } }));

  const hpp = product ? item.metrics.hppPerUnit : state.manualHpp;
  const pricing = calculatePricing({ hppPerUnit: hpp, ...state.pricing, batchYield: product?.batchYield || 0 });
  const market = calculateMarketplace({ ...state.marketplace, price: pricing.sellingPrice, hppPerUnit: hpp });
  const variableCost = hpp + market.platformFees;
  const bep = calculateBep({ fixedCost: state.fixedCost, pricePerUnit: market.discountedPrice, variableCostPerUnit: variableCost });
  const bepTime = estimateBepTime({ bepUnits: bep.units, monthlySalesTarget: state.monthlyUnits });
  const projectedProfit = projectMonthlyProfit({ units: state.monthlyUnits, contributionMargin: bep.contributionMargin, fixedCost: state.fixedCost });
  const targetNetPrice = priceForTargetNetMargin({ hppPerUnit: hpp, targetMarginPct: state.pricing.targetMarginPct, ...state.marketplace });
  const priceBelowVariable = market.discountedPrice > 0 && market.discountedPrice <= variableCost;

  const ladder = MARGIN_LADDER.map((marginPct) => {
    const raw = priceFromMargin(hpp, marginPct);
    const rounded = raw === null ? null : roundPrice(raw, state.pricing.roundingStep, state.pricing.roundingMode);
    const result = calculateMarketplace({ ...state.marketplace, price: rounded ?? 0, hppPerUnit: hpp });
    return { marginPct, raw, rounded, netProfit: result.netProfit, netMarginPct: result.netMarginPct };
  });

  const sensitivity = bepSensitivity({
    fixedCost: state.fixedCost,
    basePrice: market.discountedPrice,
    baseVariableCost: variableCost,
    variableFeePct: market.percentageFeePct,
  }).map((row) => ({ ...row, label: `${row.changePct > 0 ? '+' : ''}${row.changePct}%` }));

  const scenarioResults = state.scenarios.map((scenario) => {
    const result = calculateScenario({ hppPerUnit: hpp, price: scenario.price, discountPct: scenario.discountPct, monthlyUnits: scenario.monthlyUnits, marketplace: state.marketplace });
    return { ...scenario, result, profitAfterFixed: result.monthlyNetProfit - state.fixedCost };
  });

  const resetAll = () => setState(initialState(product, item?.metrics, settings, totalFixedMonthly));

  const applyToProduct = async (pricingPatch, marketplacePatch, note) => {
    if (!product) return;
    const ok = await confirm({
      title: `Terapkan harga ke "${product.name}"?`,
      message: 'Pengaturan harga produk akan diperbarui dan perubahan dicatat di riwayat harga.',
      confirmText: 'Terapkan',
      tone: 'primary',
    });
    if (!ok) return;
    const result = actions.applyPricingToProduct(product.id, { pricing: pricingPatch, marketplace: marketplacePatch, note });
    if (result.ok) {
      const updated = computeProductMetrics(result.product, settings);
      toast.success(`Harga "${product.name}" diperbarui menjadi ${formatRupiah(updated.sellingPrice)}.`);
    }
    else toast.error(Object.values(result.errors || {})[0] || 'Gagal menerapkan harga.');
  };

  const saveScenarios = () => {
    if (!product) return;
    actions.saveProductScenarios(product.id, state.scenarios);
    toast.success('Skenario harga disimpan ke produk.');
  };

  const updateScenario = (id, changes) =>
    setState((current) => ({ ...current, scenarios: current.scenarios.map((scenario) => (scenario.id === id ? { ...scenario, ...changes } : scenario)) }));

  const generateScenarios = () => {
    const base = product || { pricing: state.pricing, monthlyTargetUnits: state.monthlyUnits };
    patch({ scenarios: createDefaultScenarios(base, { hppPerUnit: hpp, sellingPrice: pricing.sellingPrice }, settings) });
  };

  const noHpp = !(hpp > 0);

  return (
    <div className="space-y-6">
      {!product && (
        <Card>
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Nama produk (opsional)" value={state.manualName} onChange={(manualName) => patch({ manualName })} placeholder="Mis. Sabun cuci mobil 1 L" />
            <NumberInput label="HPP per unit" required term="hpp" prefix="Rp" value={state.manualHpp} onChange={(manualHpp) => patch({ manualHpp })} />
          </CardBody>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="HPP / unit" term="hpp" icon={Layers} value={formatRupiah(hpp, { precise: true })} hint={product ? product.name : state.manualName || 'Input manual'} />
        <StatCard label="Harga jual" icon={Tag} tone="blue" value={formatRupiah(pricing.sellingPrice)} hint={market.discountPct > 0 ? `Setelah diskon ${formatRupiah(market.discountedPrice)}` : pricing.priceMode === 'manual' ? 'Harga manual' : 'Harga rekomendasi dibulatkan'} />
        <StatCard
          label="Profit bersih / unit"
          term="netProfit"
          icon={TrendingUp}
          tone={market.netProfit < 0 ? 'red' : 'green'}
          value={<ProfitValue value={market.netProfit} precise className="font-semibold" />}
          hint={<>Margin bersih <MarginValue value={market.netMarginPct} threshold={settings.lowMarginThreshold} /></>}
        />
        <StatCard
          label="BEP / bulan"
          term="bep"
          icon={Target}
          tone={bep.achievable ? 'neutral' : 'red'}
          value={bep.achievable ? `${formatNumber(bep.units, { maximumFractionDigits: 0 })} unit` : 'Tidak tercapai'}
          hint={bep.achievable ? formatRupiah(bep.revenue) : 'Harga ≤ biaya variabel'}
        />
      </div>

      {noHpp && (
        <Alert tone="info" icon={Info}>
          {product ? 'HPP produk ini masih 0. Lengkapi biaya di kalkulator terlebih dahulu.' : 'Isi HPP per unit untuk mulai simulasi. Belum tahu HPP-nya? Hitung di '}
          {!product && (
            <Link to="/kalkulator" className="font-medium underline">
              Kalkulator HPP
            </Link>
          )}
        </Alert>
      )}
      {market.netProfit < 0 && pricing.sellingPrice > 0 && (
        <Alert tone="danger" icon={TriangleAlert} title="Harga ini membuat rugi">
          Setiap unit rugi {formatRupiah(Math.abs(market.netProfit), { precise: true })} setelah diskon & potongan platform.
          {targetNetPrice !== null && ` Agar margin bersih ${formatPercent(state.pricing.targetMarginPct)}, harga normal minimal ${formatRupiah(targetNetPrice)}.`}
        </Alert>
      )}

      <div>
        <Tabs tabs={TABS} value={tab} onChange={setTab} label="Bagian simulasi" />
        <div className="pt-5">
          {tab === 'price' && (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
              <Card>
                <CardHeader title="Pengaturan harga" icon={Tag} />
                <CardBody>
                  <PricingControls pricing={state.pricing} onChange={patchPricing} />
                </CardBody>
              </Card>
              <div className="space-y-4">
                <Card>
                  <CardHeader title="Hasil" icon={CircleCheck} />
                  <CardBody className="divide-y divide-slate-100 dark:divide-slate-800">
                    <SummaryRow label="Harga rekomendasi" value={formatRupiah(pricing.recommendedPrice, { precise: true })} />
                    <SummaryRow label="Setelah pembulatan" value={formatRupiah(pricing.roundedPrice)} />
                    <SummaryRow label="Harga jual final" value={formatRupiah(pricing.sellingPrice)} strong />
                    <SummaryRow label="Laba kotor / unit" term="grossProfit" value={<ProfitValue value={pricing.grossProfitPerUnit} precise />} />
                    <SummaryRow label="Margin kotor" term="margin" value={<MarginValue value={pricing.grossMarginPct} threshold={settings.lowMarginThreshold} />} />
                    <SummaryRow label="Markup" term="markup" value={formatPercent(pricing.grossMarkupPct)} />
                    {product && <SummaryRow label={`Laba kotor / batch (${product.batchYield} ${product.yieldUnit})`} value={<ProfitValue value={pricing.grossProfitPerBatch} />} />}
                  </CardBody>
                </Card>
                {product && (
                  <Button
                    className="w-full"
                    icon={Save}
                    disabled={!pricing.isValid}
                    onClick={() => applyToProduct(state.pricing, undefined, 'Harga diterapkan dari simulasi')}
                  >
                    Terapkan harga ke produk
                  </Button>
                )}
              </div>
              <Card className="xl:col-span-2">
                <CardHeader title="Perbandingan target margin" description="Harga dibulatkan sesuai pengaturan; profit bersih memperhitungkan diskon & marketplace." icon={Scale} />
                <div className="overflow-x-auto">
                  <table className="table-base min-w-[640px]">
                    <thead>
                      <tr>
                        <th scope="col">Target margin</th>
                        <th scope="col" className="text-right">
                          Harga rekomendasi
                        </th>
                        <th scope="col" className="text-right">
                          Dibulatkan
                        </th>
                        <th scope="col" className="text-right">
                          Profit bersih / unit
                        </th>
                        <th scope="col" className="text-right">
                          Margin bersih
                        </th>
                        <th scope="col" className="text-right">
                          <span className="sr-only">Aksi</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {ladder.map((row) => (
                        <tr key={row.marginPct}>
                          <td className="num font-medium">{formatPercent(row.marginPct, { digits: 0 })}</td>
                          <td className="num text-right">{formatRupiah(row.raw, { precise: true })}</td>
                          <td className="num text-right font-medium">{formatRupiah(row.rounded)}</td>
                          <td className="text-right">
                            <ProfitValue value={row.netProfit} precise />
                          </td>
                          <td className="text-right">
                            <MarginValue value={row.netMarginPct} threshold={settings.lowMarginThreshold} />
                          </td>
                          <td className="text-right">
                            <Button variant="ghost" size="sm" onClick={() => patchPricing({ method: 'margin', targetMarginPct: row.marginPct, priceMode: 'auto' })}>
                              Pakai
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {tab === 'marketplace' && (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
              <Card>
                <CardHeader title="Diskon & potongan platform" icon={ShoppingBag} term="platformFee" />
                <CardBody>
                  <MarketplaceControls marketplace={state.marketplace} onChange={patchMarketplace} onUseDefaults={() => patchMarketplace({ ...settings.defaultMarketplace, enabled: true })} />
                </CardBody>
              </Card>
              <div className="space-y-4">
                <Card>
                  <CardHeader title="Rincian per unit" icon={Layers} />
                  <CardBody>
                    <SummaryRow label="Harga normal" value={formatRupiah(market.normalPrice)} />
                    <SummaryRow label={`Diskon (${formatPercent(market.discountPct)})`} value={`− ${formatRupiah(market.discountAmount, { precise: true })}`} muted />
                    <SummaryRow label="Harga setelah diskon" value={formatRupiah(market.discountedPrice, { precise: true })} strong />
                    <SummaryRow label="Biaya admin" value={`− ${formatRupiah(market.adminFee, { precise: true })}`} muted />
                    <SummaryRow label="Biaya pembayaran" value={`− ${formatRupiah(market.paymentFee, { precise: true })}`} muted />
                    <SummaryRow label="Biaya layanan lain" value={`− ${formatRupiah(market.otherFee, { precise: true })}`} muted />
                    <SummaryRow label="Biaya tetap / unit" value={`− ${formatRupiah(market.fixedFeePerUnit, { precise: true })}`} muted />
                    <SummaryRow label="Pendapatan bersih" term="netRevenue" value={formatRupiah(market.netRevenue, { precise: true })} strong className="border-t border-slate-200 dark:border-slate-800" />
                    <SummaryRow label="HPP" value={`− ${formatRupiah(hpp, { precise: true })}`} muted />
                    <SummaryRow label="Profit bersih" term="netProfit" value={<ProfitValue value={market.netProfit} precise />} strong className="border-t border-slate-200 dark:border-slate-800" />
                    <SummaryRow label="Margin bersih" term="netMargin" value={<MarginValue value={market.netMarginPct} threshold={settings.lowMarginThreshold} />} />
                  </CardBody>
                </Card>
                <PriceComposition market={market} hpp={hpp} theme={theme} />
                {targetNetPrice !== null && (
                  <Alert tone="info" icon={Target}>
                    Harga normal minimal agar margin bersih tetap {formatPercent(state.pricing.targetMarginPct)}: <strong className="num">{formatRupiah(targetNetPrice)}</strong>
                    {state.pricing.roundingStep > 0 && <> (dibulatkan {formatRupiah(roundPrice(targetNetPrice, state.pricing.roundingStep, 'up'))})</>}.
                  </Alert>
                )}
                {product && (
                  <div className="flex flex-col gap-2">
                    <Button icon={Save} onClick={() => applyToProduct(undefined, state.marketplace, 'Pengaturan marketplace diperbarui dari simulasi')}>
                      Simpan pengaturan marketplace ke produk
                    </Button>
                    {targetNetPrice !== null && (
                      <Button
                        variant="secondary"
                        onClick={() =>
                          applyToProduct(
                            { priceMode: 'manual', manualPrice: roundPrice(targetNetPrice, state.pricing.roundingStep, 'up') },
                            state.marketplace,
                            'Harga disesuaikan agar margin bersih tercapai',
                          )
                        }
                      >
                        Pakai harga minimal target
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'bep' && (
            <div className="space-y-4">
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
                <Card>
                  <CardHeader title="Asumsi BEP" icon={Target} term="bep" description="Biaya variabel = HPP + potongan platform per unit." />
                  <CardBody className="grid gap-4 sm:grid-cols-2">
                    <NumberInput
                      label="Biaya tetap per bulan"
                      term="fixedCost"
                      prefix="Rp"
                      value={state.fixedCost}
                      onChange={(fixedCost) => patch({ fixedCost })}
                      maxFractionDigits={0}
                      hint={`Total biaya operasional aktif: ${formatRupiah(totalFixedMonthly)}`}
                    />
                    <NumberInput label="Target penjualan / bulan" suffix="unit" value={state.monthlyUnits} onChange={(monthlyUnits) => patch({ monthlyUnits })} maxFractionDigits={0} />
                    <div className="flex flex-wrap gap-2 sm:col-span-2">
                      <Button variant="secondary" size="sm" onClick={() => patch({ fixedCost: Math.round(totalFixedMonthly) })}>
                        Pakai total biaya operasional
                      </Button>
                      <ButtonLink to="/biaya-operasional" variant="ghost" size="sm">
                        Kelola biaya operasional
                      </ButtonLink>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                      <SummaryRow label="Harga setelah diskon" value={formatRupiah(market.discountedPrice, { precise: true })} />
                      <SummaryRow label="Biaya variabel / unit" term="variableCost" value={formatRupiah(variableCost, { precise: true })} />
                      <SummaryRow label="Margin kontribusi / unit" term="contributionMargin" value={<ProfitValue value={bep.contributionMargin} precise />} strong />
                      <SummaryRow label="Rasio margin kontribusi" value={formatPercent(bep.contributionMarginRatioPct)} />
                    </div>
                  </CardBody>
                </Card>
                <Card>
                  <CardHeader title="Hasil BEP" icon={CircleCheck} />
                  <CardBody>
                    {priceBelowVariable || !bep.achievable ? (
                      <Alert tone="danger" icon={TriangleAlert} title="BEP tidak dapat dicapai">
                        {bep.reason}
                      </Alert>
                    ) : (
                      <div className="space-y-1">
                        <SummaryRow label="BEP (unit)" value={`${formatNumber(bep.units, { maximumFractionDigits: 0 })} unit`} strong />
                        <SummaryRow label="Perhitungan tepat" value={`${formatNumber(bep.exactUnits)} unit`} muted />
                        <SummaryRow label="BEP (Rupiah)" value={formatRupiah(bep.revenue)} strong />
                        {bepTime && (
                          <>
                            <SummaryRow label="Penjualan / hari" value={`${formatNumber(bepTime.dailySales, { maximumFractionDigits: 1 })} unit`} muted />
                            <SummaryRow label="Waktu mencapai BEP" value={bepTime.daysToBep === null ? '—' : `${bepTime.daysToBep} hari`} />
                          </>
                        )}
                        <SummaryRow label="Proyeksi laba / bulan" value={<ProfitValue value={projectedProfit} />} strong className="border-t border-slate-200 pt-2 dark:border-slate-800" />
                        {bepTime && !bepTime.withinMonth && (
                          <Alert tone="warning" icon={TriangleAlert} className="mt-3">
                            Target {formatNumber(state.monthlyUnits)} unit/bulan masih kurang {formatNumber(bepTime.shortfallUnits, { maximumFractionDigits: 0 })} unit dari BEP.
                          </Alert>
                        )}
                        {bepTime?.withinMonth && (
                          <Alert tone="success" icon={CircleCheck} className="mt-3">
                            Target bulanan melampaui BEP sebanyak {formatNumber(bepTime.surplusUnits, { maximumFractionDigits: 0 })} unit.
                          </Alert>
                        )}
                      </div>
                    )}
                  </CardBody>
                </Card>
              </div>
              <ChartCard
                title="Sensitivitas BEP terhadap harga"
                description="Perubahan harga setelah diskon; potongan % platform ikut menyesuaikan."
                icon={TrendingUp}
                empty={!(market.discountedPrice > 0)}
                emptyDescription="Isi HPP dan harga jual untuk melihat sensitivitas."
                height={240}
                table={{
                  columns: [
                    { key: 'label', label: 'Perubahan' },
                    { key: 'price', label: 'Harga', align: 'right', format: (value) => formatRupiah(value) },
                    { key: 'contributionMargin', label: 'Margin kontribusi', align: 'right', format: (value) => <ProfitValue value={value} precise /> },
                    { key: 'units', label: 'BEP (unit)', align: 'right', format: (value, row) => (row.achievable ? formatNumber(value, { maximumFractionDigits: 0 }) : 'Tidak tercapai') },
                    { key: 'revenue', label: 'BEP (Rp)', align: 'right', format: (value, row) => (row.achievable ? formatRupiah(value) : '—') },
                  ],
                  rows: sensitivity,
                }}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={sensitivity.filter((row) => row.achievable)} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke={theme.grid} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} />
                    <YAxis tickFormatter={(value) => formatNumber(value, { maximumFractionDigits: 0 })} tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} axisLine={false} width={56} />
                    <Tooltip
                      cursor={{ stroke: theme.axis }}
                      content={<ChartTooltip formatter={(value) => `${formatNumber(value, { maximumFractionDigits: 0 })} unit`} labelFormatter={(label, payload) => `${label} · ${formatRupiah(payload?.[0]?.payload?.price)}`} />}
                    />
                    {state.monthlyUnits > 0 && <ReferenceLine y={state.monthlyUnits} stroke={theme.text} strokeDasharray="4 4" label={{ value: 'Target', fill: theme.text, fontSize: 11, position: 'insideTopRight' }} />}
                    <Line type="monotone" dataKey="units" name="BEP" stroke={theme.series[0]} strokeWidth={2} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>
          )}

          {tab === 'scenario' && (
            <div className="space-y-4">
              <Card>
                <CardHeader
                  title="Skenario harga"
                  description={`Ubah harga, diskon, dan perkiraan volume. Laba setelah biaya tetap memakai ${formatRupiah(state.fixedCost)} / bulan.`}
                  icon={Layers}
                  actions={
                    <>
                      <Button variant="secondary" size="sm" icon={RotateCcw} onClick={generateScenarios} disabled={noHpp}>
                        Buat ulang dari HPP
                      </Button>
                      {product && (
                        <Button size="sm" icon={Save} onClick={saveScenarios}>
                          Simpan ke produk
                        </Button>
                      )}
                    </>
                  }
                />
                {state.scenarios.length === 0 ? (
                  <EmptyState
                    compact
                    icon={Layers}
                    title="Belum ada skenario"
                    description="Buat 5 skenario otomatis: ekonomis, normal, premium, kompetitif, dan promo."
                    action={
                      <Button icon={Layers} onClick={generateScenarios} disabled={noHpp}>
                        Buat skenario
                      </Button>
                    }
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="table-base min-w-[1040px]">
                      <thead>
                        <tr>
                          <th scope="col">Skenario</th>
                          <th scope="col" className="w-36">
                            Harga normal
                          </th>
                          <th scope="col" className="w-24">
                            Diskon
                          </th>
                          <th scope="col" className="w-28">
                            Unit / bulan
                          </th>
                          <th scope="col" className="text-right">
                            Profit / unit
                          </th>
                          <th scope="col" className="text-right">
                            Margin bersih
                          </th>
                          <th scope="col" className="text-right">
                            Laba bersih / bulan
                          </th>
                          <th scope="col" className="text-right">
                            Setelah biaya tetap
                          </th>
                          {product && (
                            <th scope="col" className="text-right">
                              <span className="sr-only">Aksi</span>
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {scenarioResults.map((scenario) => (
                          <tr key={scenario.id}>
                            <td>
                              <input
                                className="form-control h-8 min-w-36 text-sm"
                                value={scenario.name}
                                maxLength={40}
                                onChange={(event) => updateScenario(scenario.id, { name: event.target.value })}
                                aria-label="Nama skenario"
                              />
                            </td>
                            <td>
                              <NumberInput value={scenario.price} onChange={(price) => updateScenario(scenario.id, { price })} prefix="Rp" maxFractionDigits={0} inputClassName="h-8" aria-label={`Harga ${scenario.name}`} />
                            </td>
                            <td>
                              <NumberInput value={scenario.discountPct} onChange={(discountPct) => updateScenario(scenario.id, { discountPct: Math.min(100, discountPct) })} suffix="%" inputClassName="h-8" aria-label={`Diskon ${scenario.name}`} />
                            </td>
                            <td>
                              <NumberInput value={scenario.monthlyUnits} onChange={(monthlyUnits) => updateScenario(scenario.id, { monthlyUnits })} maxFractionDigits={0} inputClassName="h-8" aria-label={`Unit per bulan ${scenario.name}`} />
                            </td>
                            <td className="text-right whitespace-nowrap">
                              <ProfitValue value={scenario.result.netProfit} precise />
                            </td>
                            <td className="text-right">
                              <MarginValue value={scenario.result.netMarginPct} threshold={settings.lowMarginThreshold} />
                            </td>
                            <td className="text-right whitespace-nowrap">
                              <ProfitValue value={scenario.result.monthlyNetProfit} />
                            </td>
                            <td className="text-right whitespace-nowrap">
                              <ProfitValue value={scenario.profitAfterFixed} />
                            </td>
                            {product && (
                              <td className="text-right">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    applyToProduct(
                                      { priceMode: 'manual', manualPrice: scenario.price },
                                      { discountPct: scenario.discountPct },
                                      `Harga dari skenario "${scenario.name}"`,
                                    )
                                  }
                                >
                                  Terapkan
                                </Button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
              {scenarioResults.length > 0 && (
                <ChartCard
                  title="Laba bersih per bulan per skenario"
                  description="Sebelum biaya tetap"
                  icon={TrendingUp}
                  height={240}
                  actions={
                    <ChartLegend
                      items={[
                        { label: 'Untung', color: theme.good },
                        { label: 'Rugi', color: theme.critical },
                      ]}
                    />
                  }
                  table={{
                    columns: [
                      { key: 'name', label: 'Skenario' },
                      { key: 'monthlyNetProfit', label: 'Laba bersih / bulan', align: 'right', format: (value) => <ProfitValue value={value} /> },
                    ],
                    rows: scenarioResults.map((scenario) => ({ id: scenario.id, name: scenario.name, monthlyNetProfit: scenario.result.monthlyNetProfit })),
                  }}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={scenarioResults.map((scenario) => ({ name: scenario.name, value: scenario.result.monthlyNetProfit }))} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid stroke={theme.grid} vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} interval={0} />
                      <YAxis tickFormatter={formatCompactRupiah} tick={{ fill: theme.text, fontSize: 11 }} stroke={theme.axis} tickLine={false} axisLine={false} width={80} />
                      <ReferenceLine y={0} stroke={theme.axis} />
                      <Tooltip cursor={{ fill: theme.cursor }} content={<ChartTooltip formatter={(value) => formatRupiah(value)} />} />
                      <Bar dataKey="value" name="Laba bersih / bulan" radius={[4, 4, 0, 0]} maxBarSize={48}>
                        {scenarioResults.map((scenario) => (
                          <Cell key={scenario.id} fill={scenario.result.monthlyNetProfit < 0 ? theme.critical : theme.good} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Button variant="ghost" icon={RotateCcw} onClick={resetAll}>
          Reset simulasi
        </Button>
      </div>
    </div>
  );
}

/** Komposisi harga setelah diskon: HPP, potongan platform, dan profit (bar bertumpuk horizontal). */
function PriceComposition({ market, hpp, theme }) {
  const total = market.discountedPrice;
  if (!(total > 0)) return null;
  const profit = Math.max(0, market.netProfit);
  const segments = [
    { key: 'hpp', label: 'HPP', value: Math.min(hpp, total), color: theme.series[0] },
    { key: 'fees', label: 'Potongan platform', value: Math.min(market.platformFees, Math.max(0, total - hpp)), color: theme.series[1] },
    { key: 'profit', label: 'Profit bersih', value: profit, color: theme.series[2] },
  ].filter((segment) => segment.value > 0);
  const sum = segments.reduce((acc, segment) => acc + segment.value, 0) || 1;
  return (
    <Card>
      <CardHeader title="Komposisi harga setelah diskon" icon={Layers} />
      <CardBody className="space-y-3">
        <div className="flex h-4 w-full gap-0.5 overflow-hidden rounded-md" role="img" aria-label={segments.map((segment) => `${segment.label} ${formatPercent((segment.value / total) * 100)}`).join(', ')}>
          {segments.map((segment) => (
            <div key={segment.key} style={{ width: `${(segment.value / sum) * 100}%`, background: segment.color }} className="first:rounded-l-md last:rounded-r-md" />
          ))}
        </div>
        <ul className="space-y-1 text-xs">
          {segments.map((segment) => (
            <li key={segment.key} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                <span className="size-2.5 rounded-sm" style={{ background: segment.color }} aria-hidden="true" />
                {segment.label}
              </span>
              <span className="num text-slate-800 dark:text-slate-200">
                {formatRupiah(segment.value, { precise: true })} · {formatPercent((segment.value / total) * 100)}
              </span>
            </li>
          ))}
        </ul>
        {market.netProfit < 0 && <p className="text-xs font-medium text-red-600 dark:text-red-400">Biaya melebihi harga: rugi {formatRupiah(Math.abs(market.netProfit), { precise: true })} per unit.</p>}
      </CardBody>
    </Card>
  );
}
