# DESIGN.md — hpp-management-system

> **Status: DRAFT** — diekstrak otomatis dari kode pada 2026-12-21, belum direview Eda.
> Sumber token: `src/index.css:6-34` (blok `@theme`) dan `src/components/charts/chartTheme.js:7-36`. Acuan aturan: `RULES AND PERSONA/rules/02-STANDAR-WEB.md` §3.
> Semua halaman dan revisi wajib memakai token di bawah. Ubah file ini hanya dengan persetujuan Eda.

Stack (dari `package.json`): React 19, Vite 8, Tailwind 4.3 (`@tailwindcss/vite`, CSS-first). Tidak ada `tailwind.config.*`. Mode gelap lewat kelas `.dark` (`index.css:4`).

## Warna
Blok `@theme` tidak mendefinisikan satu pun token warna (0). Warna aplikasi memakai kelas default Tailwind langsung di komponen; satu-satunya palet bernama ada di `chartTheme.js` (15 nilai per mode, 30 nilai total).

| Nama token | Nilai (terang / gelap) | Peran | Sumber |
|---|---|---|---|
| `series[0..3]` | `#257de0`,`#f47230`,`#00b894`,`#f2a600` / `#338ced`,`#e76624`,`#00a888`,`#d28e05` | seri grafik, urutan kategorikal tetap | `chartTheme.js:9,23` |
| `good` | `#059669` / `#34d399` | status sehat | `chartTheme.js:10,24` |
| `warning` | `#d97706` / `#fbbf24` | status tipis | `chartTheme.js:11,25` |
| `critical` | `#dc2626` / `#f87171` | status rugi | `chartTheme.js:12,26` |
| `grid`, `axis` | `#e2e8f0`,`#cbd5e1` / `#1e293b`,`#334155` | garis grid dan sumbu grafik (disimpulkan) | `chartTheme.js:13-14,27-28` |
| `text` | `#475569` / `#94a3b8` | teks grafik | `chartTheme.js:15,29` |
| `surface` | `#ffffff` / `#0f172a` | latar grafik | `chartTheme.js:20,34` |
| `tooltipBg/Border/Text`, `cursor` | lihat file | tooltip grafik | `chartTheme.js:16-19,30-33` |
| `slate-50` / `slate-950` | default Tailwind | background halaman terang / gelap | `index.css:47` |
| `slate-900` / `slate-100` | default Tailwind | teks terang / gelap | `index.css:47` |
| `white` / `slate-900` | default Tailwind | surface kartu (`.card`) | `index.css:78` |
| `slate-500/600` | default Tailwind | teks muted (disimpulkan) | `Dashboard.jsx:302`, `index.css:94` |
| `blue-600` (`blue-500` gelap) | default Tailwind | primary: tombol, fokus, link | `Button.jsx:7`, `index.css:52` |
| `red-600`, `emerald-600`, `amber-*` | default Tailwind | danger, success, warning | `Button.jsx:11,14`, `Badge.jsx:7-8` |

Badge punya tone `neutral, blue, green, amber, red, violet` (`Badge.jsx:4-11`). Warna aksen kedua dan `violet` tidak punya peran yang tertulis.

## Tipografi
| Peran | Font | Sumber |
|---|---|---|
| Heading dan body (satu font) | Inter Variable, fallback system-ui | `index.css:7`; dimuat `src/main.jsx:3` (`@fontsource-variable/inter`) |
| Mono | Belum ditentukan (tidak ditemukan di kode) | — |

Type scale: Belum ditentukan (tidak ditemukan di kode). Komponen memakai kelas default Tailwind, mis. h1 `text-xl sm:text-2xl font-semibold` (`Card.jsx:44`), tabel `text-sm`/`text-xs` (`index.css:90,94`). Angka memakai `.num` tabular (`index.css:109`). Line-height body dan panjang baris: Belum ditentukan (tidak ditemukan di kode).

## Spacing
Belum ditentukan (tidak ditemukan di kode): tidak ada token spacing. Memakai skala default Tailwind. Lebar container `max-w-[1440px]` (`Header.jsx:21`, `AppLayout.jsx:39`).

## Radius
Belum ditentukan sebagai token. Pola yang dipakai: tombol/input/tab `rounded-lg` (`Button.jsx:18-22`, `index.css:82`), kartu `rounded-xl` (`index.css:78`), badge `rounded-md` (`Badge.jsx:16`), modal `rounded-2xl` (`Modal.jsx:43`), toggle/pill `rounded-full`, swatch legenda `rounded-sm` (`HppSummaryPanel.jsx:76`).

## Shadow
Belum ditentukan sebagai token. Pola yang dipakai: `shadow-sm` + warna kustom `shadow-slate-900/[0.03]` (`.card` `index.css:78`, `.form-control` `index.css:82`, `Button.jsx:7,9`), `shadow` (`FormControls.jsx:233`), `shadow-lg` (tooltip grafik `ChartCard.jsx:83`), `shadow-2xl` (modal `Modal.jsx:43`).

## Motion (durasi, easing, prefers-reduced-motion)
- `--animate-enter`: 180ms `ease-out`, opacity + `translateY(4px)` (`index.css:10,13-22`) — dipakai Modal (`Modal.jsx:43`), InfoTip (`InfoTip.jsx:59`).
- `--animate-toast`: 220ms `ease-out`, opacity + `translateY(8px) scale(0.98)` (`index.css:11,24-33`) — Toast (`ToastContext.jsx:81`).
- Tombol: `transition-colors duration-150` (`Button.jsx:27`). Sidebar `duration-150` (`Sidebar.jsx:75`). Toggle `duration-200` (`FormControls.jsx:228,233`).
- Skeleton `animate-pulse` (`Feedback.jsx:40`); spinner `animate-spin` (`Button.jsx:45`).
- `prefers-reduced-motion: reduce` ditangani global: durasi animasi/transisi 0.01ms (`index.css:114-124`).

## Komponen inti
- `src/components/common/`: `Button.jsx` (varian `primary`, `secondary`, `ghost`, `danger`, `danger-outline`, `success`; ukuran `sm`, `md`, `lg`, `icon`, `icon-sm`; state `loading`), `Badge.jsx` (+ `StatusBadge`), `Card.jsx` (+ `CardHeader`), `DataDisplay.jsx`, `ErrorBoundary.jsx`, `Feedback.jsx` (skeleton), `FormControls.jsx`, `InfoTip.jsx`, `MobileList.jsx`, `Modal.jsx` (`<dialog>` native), `PeriodFilter.jsx`, `Table.jsx`, `Tabs.jsx`.
- `src/components/charts/ChartCard.jsx` + `chartTheme.js`.
- `src/components/layout/`: `AppLayout.jsx`, `Header.jsx`, `Sidebar.jsx`, `MobileNav.jsx`.
- Kelas komponen CSS: `.card`, `.form-control`, `.table-base`, `.num` (`index.css:77-111`).
- Toast: `src/context/ToastContext.jsx`; konfirmasi: `src/context/ConfirmContext.jsx`.

## Temuan yang belum sesuai 02 §3/§4
1. Radius lebih dari 3 nilai: `sm`, `md`, `lg`, `xl`, `2xl`, `full` (6): `HppSummaryPanel.jsx:76`, `Badge.jsx:16`, `Button.jsx:18`, `index.css:78`, `Modal.jsx:43`.
2. Shadow lebih dari 3 level: `sm`, base, `lg`, `2xl` (4): `index.css:78`, `FormControls.jsx:233`, `ChartCard.jsx:83`, `Modal.jsx:43`.
3. Tidak ada token warna di `@theme`; komponen memakai warna default Tailwind langsung, dan palet grafik hidup terpisah di JS (`chartTheme.js:7-36`), tidak terhubung ke CSS.
4. Warna di luar palet utama: `orange-500`, `teal-500` (`HppSummaryPanel.jsx:10-11`), `violet` (`Badge.jsx:10`).
5. Hex acak di komponen: `stroke="#6ee7b7"` (`Sidebar.jsx:13`).
6. Nilai px acak di komponen: `text-[11px]` (`Calculator.jsx:318,322,326`, `Sidebar.jsx:44,64`, `MobileNav.jsx:24,39`); `grid-cols-[...380px]` (`PriceSimulator.jsx:268,350,408`); `min-w-[900px]`/`[1100px]` dll. (`Reports.jsx:207`, `Products.jsx:227`, `Ingredients.jsx:376`); `z-[60]` (`ToastContext.jsx:70`).
7. Spacing di luar kelipatan 4/8: `px-2.5`, `py-2.5`, `px-1.5`, `py-0.5`, `py-3.5` (`Button.jsx:18`, `index.css:94`, `Badge.jsx:16`, `Card.jsx:14`).
8. Animasi masuk 180ms (`index.css:10`) di bawah rentang modal 200–500ms (02 §3); `Modal.jsx:43` memakainya.
9. (§2, catatan) Inter dipakai sebagai satu-satunya font (`index.css:7`, `main.jsx:3`); 02 §2 menyebut "Inter di mana-mana" sebagai pola yang dihindari.

Hasil Grep: tidak ditemukan `transition-all` / `transition: all`, dan tidak ada font kedua.

## Perlu keputusan Eda
- Token warna di CSS (`@theme`): background, surface, text, text-muted, primary, accent, success, warning, danger; sambungkan dengan `chartTheme.js` atau tetapkan sumber tunggal.
- Peran warna aksen kedua dan `violet`/`orange`/`teal`.
- Type scale, line-height body, panjang baris, font mono.
- Skala spacing dan lebar container.
- Skala radius (maksimal 3) dan level shadow (maksimal 3).
- Durasi animasi modal dan easing standar per komponen.
- Keputusan soal Inter (02 §2).
