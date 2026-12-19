import { useMemo, useState } from 'react';
import { Pencil, Plus, RefreshCw, Trash } from 'lucide-react';
import { Card, CardHeader } from '../common/Card.jsx';
import { Button } from '../common/Button.jsx';
import { Badge } from '../common/Badge.jsx';
import { EmptyState } from '../common/Feedback.jsx';
import { TableContainer } from '../common/Table.jsx';
import { MobileCard, MobileCardList } from '../common/MobileList.jsx';
import { LineItemModal } from './LineItemModal.jsx';
import { getSnapshotStatus } from '../../services/productService.js';
import { defaultUsageUnitFor } from '../../services/productService.js';
import { areUnitsCompatible, getUnitShortLabel, normalizeUnitKey } from '../../utils/unitConversion.js';
import { formatNumber, formatRupiah } from '../../utils/currency.js';
import { formatDate } from '../../utils/date.js';
import { useConfirm } from '../../context/ConfirmContext.jsx';

/**
 * B/C. Tabel biaya bahan baku atau kemasan dengan tombol tambah, edit, hapus.
 * lineResults: hasil calculateLineCost per baris (dari mesin perhitungan).
 */
export function CostLinesSection({
  kind,
  title,
  description,
  icon,
  lines,
  lineResults,
  total,
  errors,
  onChange,
  ingredients,
  ingredientById,
  categoryName,
  batchYield,
  yieldUnit,
}) {
  const [modal, setModal] = useState(null); // { line?: object }
  const confirm = useConfirm();
  const resultById = useMemo(() => new Map(lineResults.map((item) => [item.id, item])), [lineResults]);

  const saveLine = (line) => {
    const exists = lines.some((item) => item.id === line.id);
    onChange(exists ? lines.map((item) => (item.id === line.id ? line : item)) : [...lines, line]);
  };

  const removeLine = async (line) => {
    const ok = await confirm({
      title: `Hapus "${line.name}"?`,
      message: 'Baris ini akan dihapus dari perhitungan produk. Perubahan baru tersimpan permanen setelah Anda menekan Simpan Produk.',
      confirmText: 'Hapus baris',
    });
    if (ok) onChange(lines.filter((item) => item.id !== line.id));
  };

  const syncWithMaster = (line, master) => {
    const purchaseUnit = normalizeUnitKey(master.unit) || line.purchaseUnit;
    saveLine({
      ...line,
      name: master.name,
      purchasePrice: master.purchasePrice,
      packageSize: master.packageSize,
      purchaseUnit,
      usageUnit: areUnitsCompatible(line.usageUnit, purchaseUnit) ? line.usageUnit : defaultUsageUnitFor(purchaseUnit),
      priceSnapshotAt: master.updatedAt,
    });
  };

  const errorKey = kind === 'packaging' ? 'packaging' : 'materials';
  const totalLabel = `Total ${kind === 'packaging' ? 'kemasan' : 'bahan baku'} per batch`;

  /** Badge basis, status snapshot harga, dan tombol perbarui (sama untuk tabel & kartu). */
  const renderLineMeta = (line, snapshot) => (
    <>
      {line.basis === 'unit' && <Badge tone="blue">per unit produk</Badge>}
      {snapshot?.type === 'synced' && <span className="text-xs text-slate-500 dark:text-slate-400">Snapshot {formatDate(line.priceSnapshotAt, 'short')}</span>}
      {snapshot?.type === 'outdated' && (
        <button
          type="button"
          onClick={() => syncWithMaster(line, snapshot.master)}
          className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-left text-xs font-medium text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900"
          title="Harga master berbeda dari snapshot produk ini"
        >
          <RefreshCw className="size-3 shrink-0" aria-hidden="true" />
          Master kini {formatRupiah(snapshot.master.purchasePrice)} — perbarui
        </button>
      )}
      {snapshot?.type === 'missing' && <Badge tone="neutral">Master dihapus</Badge>}
    </>
  );

  return (
    <Card>
      <CardHeader
        icon={icon}
        title={title}
        description={description}
        actions={
          <Button size="sm" icon={Plus} onClick={() => setModal({})}>
            Tambah
          </Button>
        }
      />
      {lines.length === 0 ? (
        <EmptyState
          compact
          icon={icon}
          title={`Belum ada ${kind === 'packaging' ? 'kemasan' : 'bahan'}`}
          description="Tambahkan dari master bahan baku atau isi manual."
          action={
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => setModal({})}>
              Tambah {kind === 'packaging' ? 'kemasan' : 'bahan'}
            </Button>
          }
        />
      ) : (
        <>
        <MobileCardList label={title}>
          {lines.map((line) => {
            const result = resultById.get(line.id);
            const snapshot = getSnapshotStatus(line, ingredientById);
            const error = errors[`${errorKey}.${line.id}`] || (result && !result.ok ? result.error : null);
            const hasMeta = line.basis === 'unit' || snapshot;
            return (
              <MobileCard
                key={line.id}
                title={line.name || 'Tanpa nama'}
                aside={formatRupiah(result?.cost ?? 0, { precise: true })}
                subtitle={`${formatRupiah(line.purchasePrice)} / ${formatNumber(line.packageSize, { maximumFractionDigits: 3 })} ${getUnitShortLabel(line.purchaseUnit)} · pakai ${formatNumber(line.usageQty, { maximumFractionDigits: 3 })} ${getUnitShortLabel(line.usageUnit)}`}
                badges={hasMeta ? renderLineMeta(line, snapshot) : null}
                actions={
                  <>
                    <Button variant="ghost" size="icon" icon={Trash} onClick={() => removeLine(line)} aria-label={`Hapus ${line.name}`} className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50" />
                    <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setModal({ line })} className="h-9">
                      Edit
                    </Button>
                  </>
                }
              >
                {error && <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
              </MobileCard>
            );
          })}
          <li className="num flex items-center justify-between gap-3 bg-slate-50/70 px-4 py-3 text-sm dark:bg-slate-800/40">
            <span className="text-slate-600 dark:text-slate-400">{totalLabel}</span>
            <span className="font-semibold text-slate-900 dark:text-slate-50">{formatRupiah(total, { precise: true })}</span>
          </li>
        </MobileCardList>
        <TableContainer label={title} className="hidden md:block">
          <table className="table-base min-w-[760px]">
            <thead>
              <tr>
                <th scope="col">Nama</th>
                <th scope="col" className="text-right">
                  Harga / kemasan
                </th>
                <th scope="col" className="text-right">
                  Isi
                </th>
                <th scope="col" className="text-right">
                  Pemakaian
                </th>
                <th scope="col" className="text-right">
                  Harga / satuan
                </th>
                <th scope="col" className="text-right">
                  Biaya / batch
                </th>
                <th scope="col" className="w-24 text-right">
                  <span className="sr-only">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                const result = resultById.get(line.id);
                const snapshot = getSnapshotStatus(line, ingredientById);
                const error = errors[`${errorKey}.${line.id}`] || (result && !result.ok ? result.error : null);
                return (
                  <tr key={line.id}>
                    <td>
                      <div className="font-medium text-slate-900 dark:text-slate-100">{line.name || 'Tanpa nama'}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">{renderLineMeta(line, snapshot)}</div>
                      {error && <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
                    </td>
                    <td className="num text-right">{formatRupiah(line.purchasePrice)}</td>
                    <td className="num text-right whitespace-nowrap">
                      {formatNumber(line.packageSize, { maximumFractionDigits: 3 })} {getUnitShortLabel(line.purchaseUnit)}
                    </td>
                    <td className="num text-right whitespace-nowrap">
                      {formatNumber(line.usageQty, { maximumFractionDigits: 3 })} {getUnitShortLabel(line.usageUnit)}
                    </td>
                    <td className="num text-right whitespace-nowrap text-slate-600 dark:text-slate-400">
                      {result?.ok ? `${formatRupiah(result.pricePerUsageUnit, { precise: true })}/${getUnitShortLabel(line.usageUnit)}` : '—'}
                    </td>
                    <td className="num text-right font-semibold whitespace-nowrap">{formatRupiah(result?.cost ?? 0, { precise: true })}</td>
                    <td className="text-right whitespace-nowrap">
                      <Button variant="ghost" size="icon-sm" icon={Pencil} onClick={() => setModal({ line })} aria-label={`Edit ${line.name}`} />
                      <Button variant="ghost" size="icon-sm" icon={Trash} onClick={() => removeLine(line)} aria-label={`Hapus ${line.name}`} className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5} className="px-3 py-3 text-right text-sm font-medium text-slate-600 dark:text-slate-400">
                  {totalLabel}
                </td>
                <td className="num px-3 py-3 text-right text-sm font-semibold text-slate-900 dark:text-slate-50">{formatRupiah(total, { precise: true })}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </TableContainer>
        </>
      )}

      {modal && (
        <LineItemModal
          open
          kind={kind}
          initialLine={modal.line}
          ingredients={ingredients}
          categoryName={categoryName}
          batchYield={batchYield}
          yieldUnit={yieldUnit}
          onClose={() => setModal(null)}
          onSave={(line, { addAnother }) => {
            saveLine(line);
            if (!addAnother) setModal(null);
          }}
        />
      )}
    </Card>
  );
}
