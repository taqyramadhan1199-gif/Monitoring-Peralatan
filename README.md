# Dashboard Monitoring Operasional Peralatan

BMKG · Stasiun Meteorologi Djalaluddin Gorontalo

Proyek JavaScript (Node.js) untuk memantau status 19 peralatan meteorologi, mencatat log kejadian dan pemeliharaan beserta foto, menghitung ketersediaan alat setiap bulan, dan mengunduh laporan (PDF, Excel, CSV). Tanpa paket tambahan: cukup Node.js 18 atau lebih baru, tidak perlu `npm install`.

## Struktur folder

```
monitoring-stamet/
├── server.js              ← server Node.js: API, login, izin, penyimpanan data & foto
├── package.json           ← perintah npm start / npm run dev / npm test
├── public/                ← semua file tampilan yang dikirim ke browser
│   ├── index.html         ← kerangka halaman
│   ├── css/style.css      ← tampilan (warna BMKG, motif karawo)
│   ├── js/app.js          ← logika dashboard
│   ├── sw.js, manifest.webmanifest, icons/   ← aplikasi di HP
│   └── vendor/            ← jsPDF, jsPDF-AutoTable, ExcelJS (lisensi MIT)
├── data/
│   └── seed.json          ← data awal (state.json & photos/ dibuat otomatis, tidak ikut ke GitHub)
├── test/smoke.test.js     ← uji otomatis
├── .github/workflows/     ← GitHub menjalankan uji setiap kali ada push
├── Dockerfile             ← untuk hosting yang mengambil kode dari GitHub
├── online-mac.command     ← jalankan + buat link publik (Cloudflare) di Mac
└── jalankan-windows.bat   ← jalankan di Windows
```

Hanya isi folder `public/` dan API yang bisa dibuka dari browser; `data/`, `server.js`, dan file lain tidak pernah disajikan.

## Menjalankan

```bash
npm start          # atau: node server.js
```

Buka `http://localhost:3000`. PIN awal: Admin `1234`, teknisi `0000`. Segera ganti lewat **Kelola Akses**.

| Perintah | Fungsi |
|---|---|
| `npm start` | Menjalankan server |
| `npm run dev` | Menjalankan server dan memuat ulang otomatis saat `server.js` diubah |
| `npm test` | Uji otomatis (memakai folder data sementara, data asli tidak tersentuh) |

Pengaturan lewat environment variable: `PORT` (bawaan 3000), `HOST` (bawaan 0.0.0.0), `DATA_DIR` (bawaan `./data`).

## Mengubah tampilan

- Warna dan tata letak: `public/css/style.css`
- Perilaku dan teks: `public/js/app.js`
- Setelah mengubah file di `public/`, naikkan angka `CACHE` di `public/sw.js` (mis. `stamet-ops-v8` → `v9`) agar HP yang memasang aplikasi ikut memperbarui tampilan.

## GitHub dan hosting

GitHub menyimpan kode dan menjalankan `npm test` setiap kali ada push (lihat tab **Actions**). GitHub Pages **tidak bisa** menjalankan dashboard ini karena butuh server; jangan aktifkan Pages.

Agar online 24 jam, hubungkan repository ke Railway: **New Project → Deploy from GitHub repo**, tambahkan **Volume** dengan mount path `/data`, lalu **Generate Domain**. Setiap `git push` otomatis memperbarui dashboard.

## Backup

Salin seluruh folder `data` (berisi `state.json` dan `photos/`), atau dari dashboard: **Log & Kalender → Cadangan Data → Salin JSON**.

Jangan mengunggah `data/state.json` atau `data/photos/` ke GitHub (sudah dicegah `.gitignore`), karena berisi data log, PIN, dan foto.

## Laporan bulanan resmi

Tab **Log & Kalender → Laporan Bulanan** (atau menu Statistik) membuat file sesuai format laporan resmi:

- **Laporan Peralatan (.xlsx)** dari `templates/laporan-peralatan.xlsx`
- **Laporan AWOS Kat III (.docx)** dari `templates/laporan-awos.docx`

Kondisi diambil dari data dashboard pada akhir bulan yang dipilih. Keterangan Januari–November 2026 memakai isi laporan asli (`templates/riwayat-laporan.json`); bulan sesudahnya ditambah kejadian (kalibrasi/PM/CM/gangguan) dari log. File tidak memuat tanda tangan. Semua pengguna boleh mengunduh laporan dan data log; foto hanya ikut untuk Admin/teknisi.
