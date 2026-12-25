import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleCheck, Droplets } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useConfirm } from '../../context/ConfirmContext.jsx';
import { useLock } from '../../context/LockContext.jsx';
import { Card, CardBody, CardHeader } from '../common/Card.jsx';
import { Button } from '../common/Button.jsx';
import { Badge } from '../common/Badge.jsx';
import { STEAM_WASH_FIGURES, createSteamWashTemplate } from '../../data/templates/steamWashTemplate.js';
import { formatRupiah } from '../../utils/currency.js';

/**
 * Kartu "Template usaha: Cuci Steam Motor" — memasang paket & chemical dari catatan HPP pemilik.
 * hideWhenInstalled: dipakai di Dashboard agar kartu hilang setelah template terpasang.
 */
export function SteamWashTemplateCard({ hideWhenInstalled = false }) {
  const appData = useAppData();
  const { products, settings, actions } = appData;
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [removeSamples, setRemoveSamples] = useState(true);
  const { isAdmin } = useLock();

  // ID template tetap, jadi cukup dibangun sekali untuk mengecek status terpasang.
  const templateIds = useMemo(() => createSteamWashTemplate().products.map((product) => product.id), []);
  const installedCount = templateIds.filter((id) => products.some((product) => product.id === id)).length;
  const installed = installedCount === templateIds.length;
  const sampleTotal = ['products', 'ingredients', 'fixedCosts', 'transactions', 'cashEntries'].reduce(
    (sum, key) => sum + appData[key].filter((item) => item.isSample).length,
    0,
  );
  const willRemoveSamples = removeSamples && sampleTotal > 0;

  // Memasang template bisa menghapus data contoh → hanya admin.
  if (!isAdmin || (hideWhenInstalled && installed)) return null;

  const handleApply = async () => {
    if (willRemoveSamples) {
      const ok = await confirm({
        title: 'Pasang template & hapus data contoh?',
        message: `${sampleTotal} data contoh (produk makanan/minuman/chemical, transaksi, dan catatan kas contoh) akan dihapus, lalu paket cuci steam ditambahkan. Data yang Anda buat sendiri tidak terhapus.`,
        confirmText: 'Pasang template',
        tone: 'primary',
      });
      if (!ok) return;
    }
    const result = actions.applyTemplate(createSteamWashTemplate(new Date(), settings), { removeSamples: willRemoveSamples, name: 'Cuci Steam Motor' });
    toast.success(`Template Cuci Steam Motor terpasang: ${result.added.products} paket & ${result.added.ingredients} chemical ditambahkan.`);
    navigate('/produk');
  };

  return (
    <Card>
      <CardHeader
        icon={Droplets}
        title="Template usaha: Cuci Steam Motor"
        description="Isi otomatis dari catatan HPP Anda. Semua angka bisa diubah lagi di kalkulator."
        actions={installed ? <Badge tone="green" icon={CircleCheck}>Terpasang</Badge> : null}
      />
      <CardBody className="space-y-4">
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-400">
          <li>11 paket: Reguler S/M/L, Premium coating 1× dan 2× (Small, Medium, Large 45rb & 50rb).</li>
          <li>6 chemical Automova & Zerone dengan harga beli dari catatan.</li>
          <li>
            HPP per motor: sabun reguler {formatRupiah(STEAM_WASH_FIGURES.regularSoapPerMotor)}, coating 1 set ÷ {STEAM_WASH_FIGURES.motorsPerCoatingSet} motor, komisi premium{' '}
            {formatRupiah(STEAM_WASH_FIGURES.premiumCommission)}
            {settings.includeOverhead
              ? `, biaya tetap ${formatRupiah(STEAM_WASH_FIGURES.fixedCostPerMotor)}.`
              : '. Biaya tetap tidak ikut HPP (overhead nonaktif di Pengaturan).'}
          </li>
        </ul>
        {!installed && sampleTotal > 0 && (
          <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
            <input type="checkbox" className="mt-0.5 size-4 accent-blue-600" checked={removeSamples} onChange={(event) => setRemoveSamples(event.target.checked)} />
            <span>
              Hapus data contoh sekaligus <span className="text-slate-500 dark:text-slate-400">({sampleTotal} data: produk makanan, minuman, chemical, transaksi & kas contoh)</span>
            </span>
          </label>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button icon={installed ? CircleCheck : Droplets} onClick={handleApply} disabled={installed}>
            {installed ? 'Sudah terpasang' : installedCount > 0 ? 'Pasang paket yang belum ada' : 'Pasang template cuci steam'}
          </Button>
          {installed && (
            <Button variant="secondary" onClick={() => navigate('/produk')}>
              Lihat paket
            </Button>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
