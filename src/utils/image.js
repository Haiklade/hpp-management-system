/**
 * Kompresi foto produk di browser sebelum disimpan ke localStorage.
 * Foto diperkecil (maks 480px) dan dikonversi ke WebP/JPEG agar hemat kapasitas.
 */

export const MAX_IMAGE_INPUT_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('File gambar rusak atau tidak didukung.'));
    image.src = source;
  });
}

/**
 * @param {File} file
 * @returns {Promise<string>} data URL gambar terkompresi
 */
export async function compressImageFile(file, { maxSize = 480, quality = 0.82 } = {}) {
  if (!file) throw new Error('Tidak ada file yang dipilih.');
  if (!ALLOWED_TYPES.includes(file.type)) throw new Error('Format gambar harus JPG, PNG, WebP, atau GIF.');
  if (file.size > MAX_IMAGE_INPUT_BYTES) throw new Error('Ukuran gambar maksimal 5 MB.');

  const source = await readFileAsDataUrl(file);
  const image = await loadImage(source);
  const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Browser tidak mendukung pemrosesan gambar.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);

  const webp = canvas.toDataURL('image/webp', quality);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality);
}
