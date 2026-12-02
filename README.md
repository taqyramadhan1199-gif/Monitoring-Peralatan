# Dashboard Monitoring Operasional Peralatan

BMKG · Stasiun Meteorologi Djalaluddin Gorontalo

Dashboard untuk memantau status 19 peralatan meteorologi, mencatat log kejadian dan pemeliharaan beserta foto, menghitung ketersediaan alat setiap bulan, dan mengunduh laporan (PDF, Excel, CSV).

## Isi repository

| File / folder | Fungsi |
|---|---|
| `index.html` | Tampilan dashboard |
| `server.js` | Server Node.js (tanpa paket tambahan) |
| `api.php` | Server versi PHP, untuk hosting cPanel |
| `data/seed.json` | Data awal; `state.json` dan `photos/` dibuat otomatis dan **tidak** ikut ke GitHub |
| `vendor/` | Pustaka pembuat PDF dan Excel (MIT) |
| `icons/`, `manifest.webmanifest`, `sw.js` | Pemasangan sebagai aplikasi di HP |
| `Dockerfile` | Untuk hosting yang mengambil kode dari GitHub |
| `.github/workflows/cek-dashboard.yml` | Uji otomatis di GitHub setiap kali ada push |
| `PANDUAN-SERVER.md` | Panduan lengkap pemasangan server, hak akses, backup |
| `PANDUAN-APLIKASI-HP.md` | Panduan memasang di iPhone dan Android |

## Menjalankan di komputer

Butuh Node.js 18 atau lebih baru.

```bash
node server.js
```

Buka `http://localhost:3000`. PIN awal: Admin `1234`, teknisi `0000`. Segera ganti lewat **Kelola Akses**.

## Yang dijalankan GitHub

GitHub menyimpan kode dan menjalankan **uji otomatis** (tab **Actions**) setiap kali ada push: memastikan server bisa menyala, API menjawab, folder data tertutup dari luar, dan penyimpanan menolak pengguna yang belum masuk.

GitHub sendiri tidak menjalankan server 24 jam. GitHub Pages hanya bisa menampilkan file statis, sedangkan dashboard ini butuh server untuk login, data, dan foto. Agar bisa dibuka terus, hubungkan repository ini ke hosting yang mengambil kode dari GitHub:

### Railway (otomatis deploy setiap push)
1. Buka railway.com, login dengan GitHub.
2. **New Project → Deploy from GitHub repo**, pilih repository ini.
3. Tambahkan **Volume** dengan mount path `/data` (wajib, supaya data tidak hilang).
4. **Settings → Networking → Generate Domain**.
5. Setiap `git push` berikutnya akan otomatis memperbarui dashboard.

`server.js` otomatis memakai lokasi Volume Railway. Hosting lain yang memakai `Dockerfile` perlu disk tetap yang dipasang ke folder data, lalu atur `DATA_DIR` ke folder tersebut.

## Mengirim perubahan

```bash
git add .
git commit -m "Keterangan perubahan"
git push
```

Jangan pernah mengunggah `data/state.json` atau `data/photos/` (sudah dicegah oleh `.gitignore`), karena berisi data log, PIN, dan foto.
