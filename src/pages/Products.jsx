import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Eye, Package, Pencil, Plus, Scale, Trash } from 'lucide-react';
import { useAppData } from '../context/AppDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { useDocumentTitle } from '../hooks/usePageHelpers.js';
import { sortItems, usePagination, useSort } from '../hooks/useTableControls.js';
import { PageHeader } from '../components/common/Card.jsx';
import { Button, ButtonLink } from '../components/common/Button.jsx';
import { Badge, StatusBadge } from '../components/common/Badge.jsx';
import { EmptyState } from '../components/common/Feedback.jsx';
import { Pagination, SearchInput, SortableHeader, TableContainer } from '../components/common/Table.jsx';
import { MarginValue, ProductThumb, ProfitValue } from '../components/common/DataDisplay.jsx';
import { MobileCard, MobileCardList, MobileSortSelect } from '../components/common/MobileList.jsx';
import { ProductDetailModal } from '../components/products/ProductDetailModal.jsx';
import { MARGIN_FILTERS } from '../config/constants.js';
import { formatRupiah } from '../utils/currency.js';
import { formatDate } from '../utils/date.js';

const ACCESSORS = {
  name: (item) => item.product.name,
  sku: (item) => item.product.sku,
  category: (item) => item.categoryName,
  hpp: (item) => item.metrics.hppPerUnit,
  price: (item) => item.metrics.sellingPrice,
  profit: (item) => item.metrics.netProfitPerUnit,
  margin: (item) => item.metrics.netMarginPct,
  updatedAt: (item) => new Date(item.product.updatedAt).getTime(),
};

const MOBILE_SORT_OPTIONS = [
  { key: 'updatedAt', direction: 'desc', label: 'Terakhir diperbarui' },
  { key: 'name', direction: 'asc', label: 'Nama A–Z' },
  { key: 'hpp', direction: 'desc', label: 'HPP tertinggi' },
  { key: 'price', direction: 'desc', label: 'Harga jual tertinggi' },
  { key: 'profit', direction: 'desc', label: 'Profit bersih tertinggi' },
  { key: 'margin', direction: 'asc', label: 'Margin terendah' },
  { key: 'margin', direction: 'desc', label: 'Margin tertinggi' },
];

const DANGER_GHOST = 'text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50';

/** Tombol aksi produk: ikon kecil di tabel, tombol berlabel + ikon besar di kartu mobile. */
function ProductActions({ product, onDetail, onEdit, onSimulate, onDuplicate, onDelete, mobile = false }) {
  if (mobile) {
    return (
      <>
        <Button variant="ghost" size="icon" icon={Eye} onClick={onDetail} aria-label={`Detail ${product.name}`} />
        <Button variant="ghost" size="icon" icon={Copy} onClick={onDuplicate} aria-label={`Duplikasi ${product.name}`} />
        <Button variant="ghost" size="icon" icon={Trash} onClick={onDelete} aria-label={`Hapus ${product.name}`} className={DANGER_GHOST} />
        <Button variant="secondary" size="sm" icon={Scale} onClick={onSimulate} className="h-9">
          Simulasi
        </Button>
        <Button variant="secondary" size="sm" icon={Pencil} onClick={onEdit} className="h-9">
          Edit
        </Button>
      </>
    );
  }
  return (
    <>
      <Button variant="ghost" size="icon-sm" icon={Eye} onClick={onDetail} aria-label={`Detail ${product.name}`} title="Detail & riwayat harga" />
      <Button variant="ghost" size="icon-sm" icon={Pencil} onClick={onEdit} aria-label={`Edit ${product.name}`} title="Edit di kalkulator" />
      <Button variant="ghost" size="icon-sm" icon={Scale} onClick={onSimulate} aria-label={`Simulasi harga ${product.name}`} title="Simulasi harga" />
      <Button variant="ghost" size="icon-sm" icon={Copy} onClick={onDuplicate} aria-label={`Duplikasi ${product.name}`} title="Duplikasi" />
      <Button variant="ghost" size="icon-sm" icon={Trash} onClick={onDelete} aria-label={`Hapus ${product.name}`} title="Hapus" className={DANGER_GHOST} />
    </>
  );
}

export default function Products() {
  useDocumentTitle('Data Produk');
  const { enrichedProducts, lookups, settings, actions } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [marginFilter, setMarginFilter] = useState('all');
  const [sort, toggleSort, setSort] = useSort({ key: 'updatedAt', direction: 'desc' });
  const [detailId, setDetailId] = useState(null);
  const productCategories = lookups.categoriesOf('product');

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return enrichedProducts
      .map((item) => ({ ...item, categoryName: lookups.categoryName(item.product.categoryId) }))
      .filter(({ product, metrics, categoryName }) => {
        if (query && !`${product.name} ${product.sku} ${product.description} ${categoryName}`.toLowerCase().includes(query)) return false;
        if (categoryFilter !== 'all' && product.categoryId !== categoryFilter) return false;
        if (marginFilter !== 'all' && metrics.status !== marginFilter) return false;
        return true;
      });
  }, [enrichedProducts, lookups, search, categoryFilter, marginFilter]);

  const sorted = useMemo(() => sortItems(filtered, sort, ACCESSORS), [filtered, sort]);
  const pagination = usePagination(sorted, 10);
  const detailItem = detailId ? enrichedProducts.find((item) => item.product.id === detailId) : null;

  const handleDelete = async (product) => {
    const ok = await confirm({
      title: `Hapus produk "${product.name}"?`,
      message: 'Data kalkulasi, riwayat harga, dan skenario produk ini akan dihapus permanen. Transaksi penjualan yang sudah dicatat tetap tersimpan.',
      confirmText: 'Hapus produk',
    });
    if (!ok) return;
    actions.deleteProduct(product.id);
    toast.success(`Produk "${product.name}" dihapus.`);
  };

  const handleDuplicate = (product) => {
    const copy = actions.duplicateProduct(product.id);
    if (copy) toast.success(`Salinan dibuat: "${copy.name}" dengan SKU ${copy.sku}.`);
  };

  const resetTo = (setter) => (value) => {
    setter(value);
    pagination.resetPage();
  };

  const hasFilter = search || categoryFilter !== 'all' || marginFilter !== 'all';
  const actionHandlers = (product) => ({
    product,
    onDetail: () => setDetailId(product.id),
    onEdit: () => navigate(`/kalkulator/${product.id}`),
    onSimulate: () => navigate(`/simulasi?produk=${product.id}`),
    onDuplicate: () => handleDuplicate(product),
    onDelete: () => handleDelete(product),
  });

  return (
    <div>
      <PageHeader
        title="Data Produk"
        description="Semua produk yang sudah dihitung. Klik Edit untuk memuat ulang kalkulasi ke halaman kalkulator."
        actions={
          <ButtonLink to="/kalkulator" icon={Plus}>
            Tambah Produk
          </ButtonLink>
        }
      />

      <div className="card">
        <div className="grid grid-cols-2 gap-3 border-b border-slate-200 p-4 lg:grid-cols-[1fr_220px_220px] dark:border-slate-800">
          <SearchInput value={search} onChange={resetTo(setSearch)} placeholder="Cari nama, SKU, kategori…" label="Cari produk" className="col-span-2 lg:col-span-1" />
          <select className="form-control" value={categoryFilter} onChange={(event) => resetTo(setCategoryFilter)(event.target.value)} aria-label="Filter kategori">
            <option value="all">Semua kategori</option>
            {productCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
          <select className="form-control" value={marginFilter} onChange={(event) => resetTo(setMarginFilter)(event.target.value)} aria-label="Filter margin">
            {MARGIN_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.value === 'thin' ? `Tipis (< ${settings.lowMarginThreshold}%)` : option.value === 'healthy' ? `Sehat (≥ ${settings.lowMarginThreshold}%)` : option.label}
              </option>
            ))}
          </select>
          <MobileSortSelect sort={sort} onChange={setSort} options={MOBILE_SORT_OPTIONS} className="col-span-2" />
        </div>

        {enrichedProducts.length === 0 ? (
          <EmptyState
            icon={Package}
            title="Belum ada produk"
            description="Mulai dengan menghitung HPP produk pertama Anda."
            action={
              <ButtonLink to="/kalkulator" icon={Plus}>
                Hitung HPP produk
              </ButtonLink>
            }
          />
        ) : sorted.length === 0 ? (
          <EmptyState
            compact
            title="Tidak ada produk yang cocok"
            description="Ubah kata kunci atau filter pencarian."
            action={
              hasFilter && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('all');
                    setMarginFilter('all');
                  }}
                >
                  Reset filter
                </Button>
              )
            }
          />
        ) : (
          <>
            <MobileCardList label="Daftar produk">
              {pagination.pageItems.map(({ product, metrics, categoryName }) => (
                <MobileCard
                  key={product.id}
                  leading={<ProductThumb product={product} />}
                  title={
                    <button type="button" onClick={() => setDetailId(product.id)} className="text-left hover:text-blue-700 dark:hover:text-blue-300">
                      {product.name}
                    </button>
                  }
                  subtitle={[product.sku, categoryName].filter(Boolean).join(' · ')}
                  badges={
                    <>
                      <StatusBadge status={metrics.status} />
                      {product.isSample && <Badge tone="violet">Contoh</Badge>}
                    </>
                  }
                  facts={[
                    { label: 'HPP / unit', value: formatRupiah(metrics.hppPerUnit, { precise: true }) },
                    { label: 'Harga jual', value: formatRupiah(metrics.sellingPrice) },
                    { label: 'Profit bersih / unit', value: <ProfitValue value={metrics.netProfitPerUnit} /> },
                    { label: 'Margin bersih', value: <MarginValue value={metrics.netMarginPct} threshold={settings.lowMarginThreshold} /> },
                  ]}
                  actions={<ProductActions {...actionHandlers(product)} mobile />}
                />
              ))}
            </MobileCardList>
            <TableContainer label="Tabel produk" className="hidden md:block">
              <table className="table-base min-w-[1100px]">
                <thead>
                  <tr>
                    <th scope="col" className="w-14">
                      <span className="sr-only">Foto</span>
                    </th>
                    <SortableHeader label="Produk" sortKey="name" sort={sort} onSort={toggleSort} />
                    <SortableHeader label="SKU" sortKey="sku" sort={sort} onSort={toggleSort} />
                    <SortableHeader label="Kategori" sortKey="category" sort={sort} onSort={toggleSort} />
                    <SortableHeader label="HPP / unit" sortKey="hpp" sort={sort} onSort={toggleSort} className="text-right" align="right" />
                    <SortableHeader label="Harga jual" sortKey="price" sort={sort} onSort={toggleSort} className="text-right" align="right" />
                    <SortableHeader label="Profit bersih" sortKey="profit" sort={sort} onSort={toggleSort} className="text-right" align="right" />
                    <SortableHeader label="Margin" sortKey="margin" sort={sort} onSort={toggleSort} className="text-right" align="right" />
                    <SortableHeader label="Diperbarui" sortKey="updatedAt" sort={sort} onSort={toggleSort} />
                    <th scope="col">Status</th>
                    <th scope="col" className="text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagination.pageItems.map(({ product, metrics, categoryName }) => (
                    <tr key={product.id}>
                      <td>
                        <ProductThumb product={product} size="sm" />
                      </td>
                      <td className="max-w-64 min-w-48">
                        <button type="button" onClick={() => setDetailId(product.id)} className="text-left font-medium text-slate-900 hover:text-blue-700 hover:underline dark:text-slate-100 dark:hover:text-blue-300">
                          {product.name}
                        </button>
                        {product.isSample && (
                          <Badge tone="violet" className="ml-1.5">
                            Contoh
                          </Badge>
                        )}
                      </td>
                      <td className="font-mono text-xs whitespace-nowrap text-slate-600 dark:text-slate-400">{product.sku || '—'}</td>
                      <td className="whitespace-nowrap">{categoryName}</td>
                      <td className="num text-right whitespace-nowrap">{formatRupiah(metrics.hppPerUnit, { precise: true })}</td>
                      <td className="num text-right font-medium whitespace-nowrap">{formatRupiah(metrics.sellingPrice)}</td>
                      <td className="text-right whitespace-nowrap">
                        <ProfitValue value={metrics.netProfitPerUnit} />
                      </td>
                      <td className="text-right">
                        <MarginValue value={metrics.netMarginPct} threshold={settings.lowMarginThreshold} />
                      </td>
                      <td className="num whitespace-nowrap text-slate-600 dark:text-slate-400">{formatDate(product.updatedAt, settings.dateFormat)}</td>
                      <td>
                        <StatusBadge status={metrics.status} />
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <ProductActions {...actionHandlers(product)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableContainer>
            <Pagination
              page={pagination.page}
              pageCount={pagination.pageCount}
              total={pagination.total}
              pageSize={pagination.pageSize}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
            />
          </>
        )}
      </div>

      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
        Profit & margin bersih sudah memperhitungkan diskon dan potongan marketplace. Atur ambang margin tipis di{' '}
        <Link to="/pengaturan" className="font-medium text-blue-600 hover:underline dark:text-blue-400">
          Pengaturan
        </Link>
        .
      </p>

      {detailItem && <ProductDetailModal item={detailItem} categoryName={lookups.categoryName} threshold={settings.lowMarginThreshold} onClose={() => setDetailId(null)} />}
    </div>
  );
}
