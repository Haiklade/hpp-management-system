/**
 * Glosarium istilah keuangan untuk tooltip.
 * Dipakai oleh komponen <InfoTip term="..."/>.
 */
export const GLOSSARY = {
  hpp: 'Harga Pokok Produksi: total biaya untuk menghasilkan satu unit produk (bahan, kemasan, tenaga kerja, overhead).',
  batch: 'Satu kali proses produksi. HPP per unit = total biaya per batch ÷ jumlah hasil per batch.',
  overhead: 'Biaya produksi tidak langsung seperti listrik, gas, air, dan penyusutan alat yang dibagi ke setiap batch.',
  directCost: 'Biaya langsung = bahan baku + kemasan + tenaga kerja. Dipakai sebagai dasar overhead berbasis persentase.',
  margin: 'Margin = laba ÷ harga jual. Margin 40% berarti 40% dari harga jual adalah laba.',
  markup: 'Markup = laba ÷ HPP. Markup 40% berarti harga jual = HPP + 40% dari HPP. Markup selalu lebih besar dari margin untuk laba yang sama.',
  grossProfit: 'Laba kotor per unit = harga jual − HPP, sebelum potongan marketplace.',
  netProfit: 'Profit bersih per unit = harga setelah diskon − potongan platform − HPP.',
  netMargin: 'Margin bersih = profit bersih ÷ harga setelah diskon.',
  platformFee: 'Potongan platform = (biaya admin + pembayaran + layanan lain) × harga setelah diskon + biaya tetap per transaksi ÷ unit per transaksi.',
  netRevenue: 'Pendapatan bersih = harga setelah diskon − seluruh potongan platform. Uang yang benar-benar Anda terima.',
  bep: 'Break-Even Point: jumlah penjualan minimal agar seluruh biaya tetap tertutup (laba = 0).',
  contributionMargin: 'Margin kontribusi = harga jual − biaya variabel per unit. Bagian yang menutup biaya tetap.',
  variableCost: 'Biaya variabel per unit: biaya yang naik seiring jumlah produksi (HPP + potongan marketplace per unit).',
  fixedCost: 'Biaya tetap: biaya yang tetap dibayar berapa pun jumlah produksi (sewa, gaji tetap, internet).',
  rounding: 'Pembulatan harga jual ke kelipatan tertentu agar harga mudah dibaca pelanggan.',
  estimate: 'Estimasi dihitung dari target penjualan bulanan setiap produk, bukan dari transaksi nyata.',
  actual: 'Aktual dihitung dari transaksi penjualan yang Anda catat sendiri.',
  snapshot: 'Snapshot harga: harga bahan disalin ke produk saat dihitung sehingga HPP lama tidak berubah ketika harga master berubah.',
  unitsPerTransaction: 'Rata-rata jumlah unit per transaksi. Biaya tetap per transaksi dibagi angka ini untuk mendapatkan biaya per unit.',
  monthlyEquivalent: 'Ekuivalen bulanan: biaya harian × 365 ÷ 12, mingguan × 52 ÷ 12, tahunan ÷ 12. Dipakai untuk BEP dan pencatatan biaya rutin.',
  cashBalance: 'Saldo kas periode = pemasukan (catatan manual + pendapatan bersih penjualan) − pengeluaran (gaji, listrik, wifi, belanja bahan, dll).',
};
