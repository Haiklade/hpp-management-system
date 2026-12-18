import { useMemo, useState } from 'react';
import { FileJson, FileSpreadsheet, FileText, Files, Info } from 'lucide-react';
import { useAppData } from '../context/AppDataContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useDocumentTitle } from '../hooks/usePageHelpers.js';
import { Card, CardBody, CardHeader, PageHeader } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { Alert, EmptyState } from '../components/common/Feedback.jsx';
import { TableContainer } from '../components/common/Table.jsx';
import { PeriodFilter, describeRange, usePeriodFilter } from '../components/common/PeriodFilter.jsx';
import { REPORT_TYPES, buildReport } from '../services/reportService.js';
import { exportJson, exportReportCsv, exportReportsXlsx } from '../services/exportService.js';
import { ACTIVITY_CATEGORIES, APP_VERSION } from '../config/constants.js';
import { formatNumber, formatPercent, formatRupiah } from '../utils/currency.js';
import { formatDate, formatDateTime } from '../utils/date.js';

const PREVIEW_LIMIT = 50;

/** Format nilai sel pratinjau sesuai tipe kolom. */
function formatCell(value, type, dateFormat) {
  if (value === null || value === undefined || value === '') return '—';
  switch (type) {
    case 'currency':
      return formatRupiah(value);
    case 'currencyPrecise':
      return formatRupiah(value, { precise: true });
    case 'percent':
      return formatPercent(value);
    case 'number':
      return formatNumber(value);
    case 'date':
      return formatDate(value, dateFormat);
    case 'datetime':
      return formatDateTime(value, dateFormat);
    default:
      return String(value);
  }
}

const isNumericType = (type) => ['currency', 'currencyPrecise', 'percent', 'number'].includes(type);

export default function Reports() {
  useDocumentTitle('Laporan');
  const appData = useAppData();
  const { lookups, settings, actions } = appData;
  const toast = useToast();
  const period = usePeriodFilter('all');
  const [typeId, setTypeId] = useState(REPORT_TYPES[0].id);
  const [categoryId, setCategoryId] = useState('all');
  const [delimiter, setDelimiter] = useState(';');
  const [exporting, setExporting] = useState(null);
  const type = REPORT_TYPES.find((item) => item.id === typeId) || REPORT_TYPES[0];
  const categoryTypes = Array.isArray(type.categoryType) ? type.categoryType : [type.categoryType];
  const categoryOptions = categoryTypes.flatMap((categoryType) => lookups.categoriesOf(categoryType));

  const report = useMemo(
    () => buildReport(typeId, appData, { range: period.range, categoryId }),
    [typeId, appData, period.range, categoryId],
  );
  const periodText = describeRange(period.range, (date) => formatDate(date, settings.dateFormat));

  const selectType = (id) => {
    setTypeId(id);
    setCategoryId('all');
  };

  const log = (message) => actions.logActivity(ACTIVITY_CATEGORIES.DATA, 'EXPORT', message);

  const handleCsv = () => {
    try {
      exportReportCsv(report, { delimiter });
      log(`Ekspor CSV: ${report.title}`);
      toast.success('File CSV diunduh.');
    } catch (error) {
      toast.error(error.message || 'Gagal membuat CSV.');
    }
  };

  const handleJson = () => {
    try {
      exportJson(
        {
          app: 'hpp-management-system',
          appVersion: APP_VERSION,
          report: report.title,
          period: periodText,
          category: categoryId === 'all' ? 'Semua' : lookups.categoryName(categoryId),
          exportedAt: new Date().toISOString(),
          summary: report.summary,
          columns: report.columns,
          rows: report.rows,
        },
        report.title,
      );
      log(`Ekspor JSON: ${report.title}`);
      toast.success('File JSON diunduh.');
    } catch (error) {
      toast.error(error.message || 'Gagal membuat JSON.');
    }
  };

  const handleXlsx = async (all = false) => {
    setExporting(all ? 'all' : 'xlsx');
    try {
      const reports = all ? REPORT_TYPES.map((item) => buildReport(item.id, appData, { range: period.range })) : [report];
      await exportReportsXlsx(reports, all ? `laporan-lengkap-${settings.businessName}` : report.title);
      log(all ? 'Ekspor XLSX semua laporan' : `Ekspor XLSX: ${report.title}`);
      toast.success(all ? `Workbook berisi ${reports.length} laporan diunduh.` : 'File Excel diunduh.');
    } catch (error) {
      toast.error(error.message || 'Gagal membuat file Excel.');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Laporan"
        description="Pilih jenis laporan, atur filter, lalu ekspor ke CSV, Excel (XLSX), atau JSON."
        actions={
          <Button variant="secondary" icon={Files} loading={exporting === 'all'} onClick={() => handleXlsx(true)}>
            Ekspor semua (XLSX)
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card as="nav" aria-label="Jenis laporan" className="h-fit">
          <CardHeader title="Jenis laporan" icon={FileText} />
          <ul className="p-2">
            {REPORT_TYPES.map((item) => {
              const active = item.id === typeId;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => selectType(item.id)}
                    aria-current={active ? 'true' : undefined}
                    className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${
                      active ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="block text-sm font-medium">{item.title}</span>
                    <span className={`mt-0.5 block text-xs ${active ? 'text-blue-700/80 dark:text-blue-300/80' : 'text-slate-500 dark:text-slate-400'}`}>{item.description}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardBody className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
              <div className="flex flex-wrap items-end gap-3">
                <PeriodFilter filter={period} allowAll />
                <label className="flex min-w-48 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                  Kategori
                  <select className="form-control" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                    <option value="all">Semua kategori</option>
                    {categoryOptions.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                  Pemisah CSV
                  <select className="form-control" value={delimiter} onChange={(event) => setDelimiter(event.target.value)}>
                    <option value=";">Titik koma (Excel Indonesia)</option>
                    <option value=",">Koma (standar internasional)</option>
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" icon={FileText} onClick={handleCsv} disabled={report.rows.length === 0}>
                  CSV
                </Button>
                <Button variant="secondary" icon={FileSpreadsheet} loading={exporting === 'xlsx'} onClick={() => handleXlsx(false)} disabled={report.rows.length === 0}>
                  Excel
                </Button>
                <Button variant="secondary" icon={FileJson} onClick={handleJson} disabled={report.rows.length === 0}>
                  JSON
                </Button>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={report.title} description={`${periodText} · ${report.rows.length} baris`} icon={FileSpreadsheet} />
            {report.summary?.length > 0 && (
              <dl className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 xl:grid-cols-4 dark:border-slate-800">
                {report.summary.map((item) => (
                  <div key={item.label} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                    <dt className="text-xs text-slate-600 dark:text-slate-400">{item.label}</dt>
                    <dd className="num mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">{formatCell(item.value, item.type, settings.dateFormat)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {report.rows.length === 0 ? (
              <EmptyState compact title="Tidak ada data untuk filter ini" description="Ubah periode atau kategori untuk melihat data." />
            ) : (
              <TableContainer label={`Pratinjau ${report.title}`}>
                <table className="table-base min-w-[900px]">
                  <thead>
                    <tr>
                      {report.columns.map((column) => (
                        <th key={column.key} scope="col" className={isNumericType(column.type) ? 'text-right' : ''}>
                          {column.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.slice(0, PREVIEW_LIMIT).map((row, index) => (
                      <tr key={index}>
                        {report.columns.map((column) => (
                          <td key={column.key} className={`whitespace-nowrap ${isNumericType(column.type) ? 'num text-right' : 'max-w-72 truncate'}`}>
                            {formatCell(row[column.key], column.type, settings.dateFormat)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableContainer>
            )}
            {report.rows.length > PREVIEW_LIMIT && (
              <p className="border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Pratinjau menampilkan {PREVIEW_LIMIT} dari {report.rows.length} baris. File ekspor berisi seluruh baris.
              </p>
            )}
          </Card>

          <Alert tone="info" icon={Info}>
            Filter periode: laporan produk & bahan memakai tanggal terakhir diperbarui, biaya operasional memakai tanggal biaya, dan arus kas memakai tanggal
            transaksi. CSV memakai UTF-8 + BOM agar huruf terbaca benar di Excel.
          </Alert>
        </div>
      </div>
    </div>
  );
}
