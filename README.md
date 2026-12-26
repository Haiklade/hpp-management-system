# HPP Management System

Aplikasi web internal untuk menghitung **HPP (Harga Pokok Produksi)**, menentukan harga jual, menganalisis keuntungan produk, dan mencatat **pemasukan & pengeluaran** usaha. Cocok untuk usaha kecil: makanan/minuman, bakery, maupun **chemical** (sabun cuci mobil, semir ban, sabun cuci piring, dll).

Semua data tersimpan di **browser (localStorage)**, tanpa server. Aplikasi dikunci dengan login perangkat (lihat bagian Login). Data bisa dipindah antar perangkat lewat **Backup & Restore (JSON)**.

---

## Daftar isi

1. [Fitur](#fitur)
2. [Teknologi](#teknologi)
3. [Menjalankan di Windows](#menjalankan-di-windows)
4. [Perintah npm](#perintah-npm)
5. [Hosting gratis](#hosting-gratis)
6. [Rumus perhitungan](#rumus-perhitungan)
7. [Asumsi penting](#asumsi-penting)
8. [Penyimpanan data](#penyimpanan-data)
9. [Struktur folder](#struktur-folder)
10. [Pengujian](#pengujian)

---

## Fitur

| Menu | Isi |
| --- | --- |
| **Dashboard** | 8 KPI (jumlah produk, rata-rata HPP & margin, estimasi laba, HPP tertinggi, produk paling untung, omzet aktual vs target, saldo kas bulan ini), grafik HPP vs harga, tren laba 6 bulan (estimasi vs aktual), komposisi biaya, margin per produk, daftar produk rugi, dan aktivitas terbaru. |
| **Kalkulator HPP** | Bahan baku, kemasan, tenaga kerja (per batch/unit/jam), overhead (per batch/unit/% biaya langsung), konversi satuan otomatis, harga jual (margin/markup + pembulatan), diskon & potongan marketplace, target penjualan. Draf otomatis tersimpan. |
| **Simulasi Harga Jual** | Tab Harga & Margin (tabel 20–60%), Biaya Marketplace (rincian potongan + harga minimal agar margin tercapai), BEP (+ sensitivitas harga), dan 5 Skenario harga. Hasil bisa diterapkan ke produk. |
| **Data Produk** | Cari, filter kategori & margin, urutkan, paginasi, detail + riwayat harga, edit (dimuat ulang ke kalkulator), duplikasi (ID & SKU baru), hapus. |
| **Master Bahan Baku** | CRUD bahan & kemasan (termasuk bahan kimia: SLES, garam industri, pewangi, silikon, gliserin), update harga, riwayat harga, info produk yang masih memakai harga lama (snapshot). |
| **Biaya Operasional** | Biaya tetap (gaji, sewa, listrik, wifi, penyusutan) harian/mingguan/bulanan/tahunan, ekuivalen bulanan, aktif/nonaktif. Dipakai untuk BEP. |
| **Pemasukan & Pengeluaran** | Catat uang masuk/keluar (gaji karyawan, listrik, wifi, belanja bahan, penjualan grosir…), isi cepat, **catat biaya rutin bulanan sekali klik**, saldo periode, grafik 6 bulan, pengeluaran terbesar per kategori. |
| **Analisis Keuntungan** | Filter periode (hari ini, minggu, bulan, bulan lalu, tahun, rentang khusus). **Estimasi** (dari target) dan **Aktual** (dari transaksi) ditampilkan terpisah. Catat penjualan. |
| **Laporan** | 7 laporan: HPP, bahan baku, biaya operasional, simulasi harga, margin, BEP, arus kas. Ekspor **CSV / Excel (XLSX) / JSON**, atau semua laporan sekaligus dalam 1 workbook. |
| **Backup & Restore** | Unduh backup JSON, restore dengan validasi (ganti semua / gabungkan), hapus data contoh, muat data contoh, reset total (ketik `RESET`). |
| **Pengaturan** | Nama usaha, format tanggal, tema terang/gelap/sistem, default margin/markup/pembulatan/marketplace/satuan, ambang margin tipis, kelola kategori (produk, bahan, biaya, pemasukan, pengeluaran). |

Lainnya: mode gelap, responsif (sidebar di desktop, bottom navigation di HP; di HP tabel berubah menjadi daftar kartu dan ringkasan HPP kalkulator menempel di bawah layar), tooltip istilah keuangan, konfirmasi sebelum hapus, toast notifikasi, skeleton loading, tampilan tabel untuk setiap grafik (aksesibilitas).

## Teknologi

- **React 19** + **Vite 8**, JavaScript ES2022
- **Tailwind CSS 4**, font **Inter**, ikon **Lucide**
- **Recharts** (grafik), **React Router 7** (hash router agar bisa di hosting statis mana pun)
- **SheetJS xlsx 0.20.3** dari CDN resmi SheetJS (versi npm 0.18.5 memiliki CVE), dimuat hanya saat ekspor Excel
- **Vitest** untuk unit test

`npm audit` saat dibuat: **0 vulnerability**.

## Menjalankan di Windows

1. Install **Node.js 20 LTS atau lebih baru** dari <https://nodejs.org> (pilih installer `.msi`, centang “Add to PATH”).
2. Buka folder project di **VS Code** → menu *Terminal → New Terminal* (atau buka PowerShell di folder ini).
3. Cek instalasi:
   ```powershell
   node -v
   npm -v
   ```
4. Install dependency (sekali saja, butuh internet):
   ```powershell
   npm install
   ```
5. Jalankan mode pengembangan:
   ```powershell
   npm run dev
   ```
6. Buka <http://localhost:5173/?admin> di browser untuk membuat akun admin (link tanpa `?admin` hanya menampilkan login pengguna). Pertama kali dibuka, aplikasi otomatis berisi **data contoh** (bertanda “Contoh”). Hapus lewat *Backup & Restore → Hapus Semua Data Contoh*.

> Jika PowerShell menolak menjalankan `npm` (pesan *running scripts is disabled*), jalankan sekali:
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

## Perintah npm

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan (hot reload) |
| `npm run build` | Build produksi ke folder `dist/` |
| `npm run preview` | Jalankan hasil build secara lokal |
| `npm test` | Jalankan semua unit test |
| `npm run deploy` | Build + publikasi ke GitHub Pages (lihat di bawah) |

## Hosting gratis

Aplikasi ini 100% statis (tanpa server), jadi bisa di-hosting gratis. Build memakai path relatif (`base: './'`) dan hash router (`#/produk`), sehingga **tidak perlu konfigurasi rewrite**.

### Opsi A — GitHub Pages (otomatis lewat script)

1. Buat repository di GitHub lalu hubungkan:
   ```powershell
   git remote add origin https://github.com/<username>/hpp-management-system.git
   git push -u origin main
   ```
2. Deploy:
   ```powershell
   npm run deploy
   ```
3. Sekali saja: di GitHub buka **Settings → Pages → Build and deployment → Source: Deploy from a branch → `gh-pages` / `(root)`**.
4. Aplikasi tersedia di `https://<username>.github.io/hpp-management-system/`. Setiap ada perubahan, cukup jalankan `npm run deploy` lagi.

> GitHub Pages gratis untuk repository **public**. Kode aplikasi terlihat publik, tetapi **data usaha Anda tidak**, karena data hanya tersimpan di browser masing-masing pengguna.

### Opsi B — Netlify Drop (tanpa Git)

1. `npm run build`
2. Buka <https://app.netlify.com/drop>, lalu seret folder `dist/` ke halaman tersebut.
3. Daftar/login gratis agar situs tidak kedaluwarsa. Untuk update, seret folder `dist/` yang baru.

Opsi lain yang juga gratis: **Cloudflare Pages** atau **Vercel** (build command `npm run build`, output `dist`).

## Rumus perhitungan

Semua perhitungan ada di satu tempat: [`src/services/calculationService.js`](src/services/calculationService.js). Persentase disimpan sebagai angka persen (40 = 40%).

### 1. Bahan baku & kemasan
```
Harga per satuan beli  = Harga beli ÷ Isi kemasan
Pemakaian (satuan beli) = Pemakaian dikonversi ke satuan beli   (g→kg, ml→liter, lusin=12 pcs, kodi=20 pcs)
Biaya baris            = Harga per satuan beli × Pemakaian (satuan beli)
Basis "per unit"       → Biaya baris × Hasil per batch
```
Satuan beda jenis (mis. kg ke pcs) **tidak dikonversi** dan ditandai error.

### 2. Tenaga kerja
```
Per batch : nominal per batch
Per unit  : tarif per unit × hasil per batch
Jam kerja : jam × tarif per jam × jumlah pekerja
```

### 3. Overhead (opsional, **nonaktif secara bawaan**)
Aktifkan di *Pengaturan → Perhitungan HPP & harga jual → Hitung biaya overhead di HPP*. Saat nonaktif, bagian overhead disembunyikan di kalkulator dan dianggap 0; data overhead yang sudah tersimpan tidak dihapus. Biaya tetap (gaji, listrik, sewa, wifi) cukup dicatat di **Biaya Operasional** dan masuk ke BEP.
```
Per batch : nominal
Per unit  : nominal × hasil per batch
Persentase: % × biaya langsung   (biaya langsung = bahan + kemasan + tenaga kerja)
```

### 4. HPP
```
Total biaya per batch = Bahan + Kemasan + Tenaga kerja (+ Overhead bila diaktifkan)
HPP per unit          = Total biaya per batch ÷ Hasil per batch
```

### 5. Harga jual
```
Metode margin : Harga = HPP ÷ (1 − margin)      (margin harus < 100%)
Metode markup : Harga = HPP × (1 + markup)
Pembulatan    : ke kelipatan Rp 100 / 500 / 1.000 / 5.000 (ke atas, terdekat, atau ke bawah)
Laba kotor    = Harga jual − HPP
```

### 6. Diskon & marketplace
```
Harga setelah diskon = Harga normal × (1 − diskon)
Potongan platform    = Harga setelah diskon × (admin% + pembayaran% + layanan%)
                       + Biaya tetap per transaksi ÷ Rata-rata unit per transaksi
Pendapatan bersih    = Harga setelah diskon − Potongan platform
Profit bersih / unit = Pendapatan bersih − HPP
Margin bersih        = Profit bersih ÷ Harga setelah diskon
Harga minimal agar margin bersih tercapai:
  Harga diskon = (HPP + biaya tetap per unit) ÷ (1 − potongan% − target margin)
  Harga normal = Harga diskon ÷ (1 − diskon)
```

### 7. BEP (Break-Even Point)
```
Biaya variabel / unit = HPP + Potongan platform per unit
Margin kontribusi     = Harga setelah diskon − Biaya variabel
BEP (unit)            = PEMBULATAN KE ATAS (Biaya tetap per bulan ÷ Margin kontribusi)
BEP (Rupiah)          = BEP unit × Harga setelah diskon
Jika harga ≤ biaya variabel → BEP "tidak dapat dicapai".
```
Laporan BEP per produk membagi biaya tetap berdasarkan porsi target omzet bulanan masing-masing produk.

### 8. Biaya operasional, estimasi, dan arus kas
```
Ekuivalen bulanan : harian × 365 ÷ 12, mingguan × 52 ÷ 12, bulanan × 1, tahunan ÷ 12
Estimasi periode  : nilai bulanan × (jumlah hari periode ÷ 30)
Saldo kas         = Pemasukan manual + Pendapatan bersih penjualan tercatat − Pengeluaran
```
HPP **tidak** dikurangkan lagi pada arus kas karena pembelian bahan sudah dicatat sebagai pengeluaran (agar biaya tidak terhitung dua kali).

### Contoh: Sabun Cuci Mobil 1 Liter (data contoh)
| Komponen | Perhitungan | Biaya / batch |
| --- | --- | ---: |
| SLES | 2,4 kg × Rp 32.000 | Rp 76.800 |
| Garam industri | 0,6 kg × Rp 6.000 | Rp 3.600 |
| Pewangi | 0,1 L × Rp 180.000 | Rp 18.000 |
| Pewarna | 0,01 kg × Rp 120.000 | Rp 1.200 |
| Air | 17 L × (Rp 7.000 ÷ 19 L) | Rp 6.263 |
| Botol HDPE + stiker | 20 × (Rp 3.500 + Rp 250) | Rp 75.000 |
| Tenaga kerja | per batch | Rp 30.000 |
| **Total** | | **Rp 210.863** |
| **HPP / botol** | Rp 210.863 ÷ 20 | **Rp 10.543** |
| Overhead (bila diaktifkan) | listrik + penyusutan Rp 5.000 / batch | HPP jadi **Rp 10.793** |

### Template: Cuci Steam Motor
Dipasang admin dari *Panel Admin → Template usaha: Cuci Steam Motor* (11 paket, 6 chemical, 2 kategori); paketnya dipakai lewat akun pengguna. Hitungan per 1 motor:

| Komponen | Reguler | Premium 1× | Premium 2× |
| --- | ---: | ---: | ---: |
| Sabun (touchless + pre wash + semir ban) | Rp 1.475 | Rp 1.475 | Rp 1.475 |
| Coating (Instan + Glass + Back To Black, 1 set Rp 401.000 ÷ 100 motor × lapis) | – | Rp 4.010 | Rp 8.020 |
| Komisi premium | – | Rp 5.000 | Rp 5.000 |
| **HPP (bawaan, tanpa overhead)** | **Rp 1.475** | **Rp 10.485** | **Rp 14.495** |
| Biaya tetap per motor (overhead) | Rp 13.058 | Rp 13.058 | Rp 13.058 |
| HPP all-in (bila overhead diaktifkan) | Rp 14.533 | Rp 23.543 | Rp 27.553 |

Angka sabun Rp 1.475, biaya tetap Rp 13.058, dan asumsi 1 set coating = 100 motor berasal dari catatan pemilik; ubah di kalkulator bila pemakaian nyata berbeda. Biaya tetap disimpan sebagai overhead dan hanya ikut HPP bila overhead diaktifkan.

## Asumsi penting

- **Snapshot harga**: harga bahan disalin ke produk saat dihitung. Mengubah harga di master **tidak** mengubah HPP produk lama; tombol “perbarui” di kalkulator menerapkan harga terbaru.
- **Estimasi vs aktual**: estimasi berasal dari *target penjualan bulanan* produk; aktual dari transaksi yang dicatat. Keduanya selalu diberi label terpisah. “Pencapaian vs estimasi” hanya membandingkan dengan estimasi sampai hari ini untuk periode yang masih berjalan.
- **HPP transaksi** disalin saat transaksi dicatat, sehingga laba transaksi lama tidak berubah bila resep diubah.
- **Penyusutan** termasuk biaya tetap untuk BEP, tetapi **tidak** dicentang otomatis saat “Catat biaya rutin” karena bukan uang yang benar-benar keluar.
- Mata uang Rupiah, format `Rp 1.250.000` (`Intl.NumberFormat('id-ID')`). Minggu dimulai hari Senin.
- Produk contoh yang diedit dianggap milik pengguna dan tidak ikut terhapus oleh “Hapus Semua Data Contoh”.
- **Overhead nonaktif (bawaan)**: HPP hanya biaya variabel (bahan, kemasan, tenaga kerja). Biaya tetap dicatat di *Biaya Operasional* dan ditutup lewat BEP. Bila overhead diaktifkan, jangan masukkan biaya tetap yang sama di kedua tempat, supaya tidak dihitung dua kali. Memasang ulang template hanya menambah paket yang belum ada (ID tetap `tpl-steam-*`).

## Login (kunci perangkat)

- **Dua pintu login:** link biasa hanya menampilkan login *Pengguna*. Login *Admin* dibuka dengan menambahkan `?admin` sebelum tanda `#` (contoh `…/hpp-management-system/?admin`). Ini hanya menyembunyikan form admin dari pengguna; pengamannya tetap password + pembatasan percobaan.
- Perangkat yang masih kosong, bila dibuka lewat link admin, meminta **membuat akun admin** (ID + password minimal 8 karakter, logo opsional); lewat link pengguna hanya muncul pesan "Belum disiapkan". Setelah itu setiap kali tab/browser dibuka harus login. Tombol 🔒 di header mengunci aplikasi dan selalu kembali ke login pengguna.
- **Peran:** akun hanya bisa masuk lewat pintu perannya. *Admin* hanya melihat **Panel Admin** (kelola akun, logo login, template data) dan **Backup & data** (backup, pulihkan, data contoh, reset), tanpa halaman usaha. *Pengguna* (password minimal 5 karakter) memakai halaman usaha (HPP, produk, kas, laporan, pengaturan) dan hanya bisa membuat backup.
- Akun pengguna dibuat admin dari *Panel Admin → Kelola akun*, **tidak pernah ditulis di kode** (repo publik).
- Password tidak pernah ditulis di kode. Yang disimpan hanya hash **PBKDF2-SHA256 (600.000 iterasi) + salt acak** di `localStorage` key `hpp-lock:v1`, di luar prefix `hpp:` sehingga tidak ikut backup JSON dan tidak terhapus oleh "Reset semua data".
- 5× salah → dikunci 30 detik, berlipat sampai maks. 15 menit.
- **Lupa password pengguna** → admin mengatur ulang dari *Panel Admin → Kelola akun*. **Lupa password admin** → satu-satunya jalan adalah menghapus semua data di perangkat (ketik `RESET`, hanya ada di pintu admin), lalu restore dari backup.
- Pengguna mengganti password sendiri di *Pengaturan → Keamanan & login*. Admin mengganti password, logo login, dan mengelola akun di *Panel Admin*.
- Batasan: ini kunci tingkat perangkat untuk aplikasi statis, **bukan** keamanan server. Peran admin/pengguna hanya membatasi tampilan menu; orang yang menguasai perangkat dan paham DevTools tetap bisa membaca/mengubah data dan kunci di localStorage. Fitur superadmin yang memantau banyak pengguna membutuhkan backend (rencana tahap berikutnya).

## Penyimpanan data

- Disimpan di **localStorage** browser dengan prefix `hpp:` (koleksi: `products`, `ingredients`, `fixedCosts`, `categories`, `transactions`, `cashEntries`, `settings`, `activityLogs`, `appMetadata`).
- Kapasitas sekitar **5 MB** per situs. Peringatan muncul saat >80%. Foto produk dikompres otomatis (maks. 480 px).
- **Skema berversi** + migrasi otomatis. JSON rusak tidak membuat aplikasi crash: salinannya disimpan sebagai `hpp:corrupt:<koleksi>:<waktu>`.
- Data di **laptop dan HP terpisah**, dan **mode incognito tidak menyimpan permanen**. Gunakan backup/restore untuk memindahkan data, dan buat backup rutin (aplikasi mengingatkan bila >7 hari).
- Lapisan penyimpanan (`storageService.createRepository`) dibuat terpisah agar kelak bisa diganti ke REST API / PHP + MySQL tanpa mengubah halaman.

## Struktur folder

```
src/
├─ config/        konstanta, glosarium istilah
├─ data/          data contoh (seed) + templates/ (template usaha, mis. cuci steam motor)
├─ services/      calculationService (mesin hitung), product/entity, storage, migrations,
│                 backup, export (CSV/XLSX/JSON), analytics, report
├─ utils/         currency, date, unitConversion, validation, sku, image, id
├─ context/       AppDataContext (store + auto-save), LockContext (login & peran), Toast, Confirm
├─ hooks/         tema, tabel (sort/paginasi), judul halaman & guard perubahan
├─ components/    common (UI kit), layout, charts, calculator, products, cash, analytics, templates, auth (layar login, keamanan)
└─ pages/         satu file per menu
scripts/deploy-gh-pages.mjs   deploy ke GitHub Pages
```

## Pengujian

```powershell
npm test
```

Hasil terakhir (19 Des 2026):

```
Test Files  4 passed (4)
     Tests  120 passed (120)
```

Cakupan: konversi satuan, format Rupiah & parsing angka Indonesia, validasi, semua rumus HPP/harga/marketplace/BEP/skenario, contoh perhitungan manual (termasuk sabun cuci mobil), template cuci steam motor (HPP & laba tiap paket sesuai catatan), data contoh, bootstrap tanpa seed ulang, JSON rusak, migrasi skema, backup/restore/merge, duplikasi produk & SKU, laporan, CSV (titik koma, koma desimal, anti CSV-injection), estimasi vs aktual, dan ringkasan arus kas.
