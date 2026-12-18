import { useRef, useState } from 'react';
import { ImagePlus, Info, Trash, Wand } from 'lucide-react';
import { Card, CardBody, CardHeader } from '../common/Card.jsx';
import { NumberInput, Select, TextArea, TextInput } from '../common/FormControls.jsx';
import { Button } from '../common/Button.jsx';
import { ProductThumb } from '../common/DataDisplay.jsx';
import { YIELD_UNITS } from '../../config/constants.js';
import { compressImageFile } from '../../utils/image.js';
import { generateSku } from '../../utils/sku.js';
import { useToast } from '../../context/ToastContext.jsx';

/** A. Informasi produk: identitas, foto, dan hasil produksi per batch. */
export function ProductInfoSection({ draft, onChange, errors, categories, existingSkus }) {
  const fileRef = useRef(null);
  const [processing, setProcessing] = useState(false);
  const toast = useToast();
  const yieldOptions = Array.from(new Set([...YIELD_UNITS, draft.yieldUnit].filter(Boolean))).map((unit) => ({ value: unit, label: unit }));

  const handlePhoto = async (file) => {
    if (!file) return;
    setProcessing(true);
    try {
      const photo = await compressImageFile(file);
      onChange({ photo });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setProcessing(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleGenerateSku = () => {
    const category = categories.find((item) => item.id === draft.categoryId);
    onChange({ sku: generateSku(category?.name || 'PRD', existingSkus) });
  };

  return (
    <Card>
      <CardHeader icon={Info} title="A. Informasi Produk" description="Identitas produk dan jumlah hasil per satu kali produksi (batch)." />
      <CardBody className="grid gap-4 md:grid-cols-[auto_1fr]">
        <div className="flex flex-row items-center gap-3 md:flex-col md:items-start">
          <ProductThumb product={{ name: draft.name, photo: draft.photo }} size="lg" />
          <div className="flex flex-wrap gap-1.5">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" id="product-photo" onChange={(event) => handlePhoto(event.target.files?.[0])} />
            <Button variant="secondary" size="sm" icon={ImagePlus} loading={processing} onClick={() => fileRef.current?.click()}>
              {draft.photo ? 'Ganti foto' : 'Unggah foto'}
            </Button>
            {draft.photo && (
              <Button variant="ghost" size="sm" icon={Trash} onClick={() => onChange({ photo: null })} aria-label="Hapus foto produk">
                Hapus
              </Button>
            )}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            label="Nama produk"
            required
            value={draft.name}
            onChange={(name) => onChange({ name })}
            error={errors.name}
            placeholder="mis. Brownies Cokelat"
            maxLength={120}
            className="sm:col-span-2"
          />
          <TextInput
            label="SKU / kode produk"
            value={draft.sku}
            onChange={(sku) => onChange({ sku: sku.toUpperCase() })}
            error={errors.sku}
            placeholder="mis. BAK-001"
            maxLength={40}
            hint="Kosongkan bila tidak perlu. Harus unik."
            labelAction={
              <button type="button" onClick={handleGenerateSku} className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400">
                <Wand className="size-3.5" aria-hidden="true" />
                Buat otomatis
              </button>
            }
          />
          <Select
            label="Kategori"
            value={draft.categoryId}
            onChange={(categoryId) => onChange({ categoryId })}
            options={categories.map((category) => ({ value: category.id, label: category.name }))}
            placeholder="Tanpa kategori"
          />
          <NumberInput
            label="Jumlah hasil per batch"
            required
            term="batch"
            value={draft.batchYield}
            onChange={(batchYield) => onChange({ batchYield })}
            error={errors.batchYield}
            maxFractionDigits={3}
            placeholder="mis. 20"
          />
          <Select label="Satuan hasil produksi" value={draft.yieldUnit} onChange={(yieldUnit) => onChange({ yieldUnit })} options={yieldOptions} />
          <TextArea
            label="Deskripsi"
            value={draft.description}
            onChange={(description) => onChange({ description })}
            rows={2}
            maxLength={500}
            placeholder="Catatan singkat produk (opsional)"
            className="sm:col-span-2"
          />
        </div>
      </CardBody>
    </Card>
  );
}
