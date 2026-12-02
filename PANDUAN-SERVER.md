# Dashboard Monitoring Operasional Peralatan
Stasiun Meteorologi Djalaluddin Gorontalo — versi server sendiri

Dashboard ini berjalan sepenuhnya di server kantor. Semua data disimpan di server, sehingga setiap komputer atau HP yang membuka alamat dashboard akan melihat data yang sama. Halaman memeriksa data terbaru dari server setiap 15 detik.

Ada dua pilihan server — pilih salah satu, tampilannya sama persis:
- **Node.js** → `server.js` (lihat bagian *Menjalankan dengan Node.js*)
- **PHP** → `api.php` (lihat bagian *Cara memasang* untuk XAMPP/Apache/Nginx)

## Menjalankan dengan Node.js
Butuh **Node.js 18 atau lebih baru** (unduh versi LTS di nodejs.org). Tidak perlu `npm install` — tanpa paket tambahan.

**Windows:** klik dua kali `jalankan-windows.bat`, atau buka Command Prompt di folder ini lalu ketik:
```
node server.js
```
**Linux:**
```bash
cd monitoring
node server.js
```
Layar akan menampilkan alamat dashboard, misalnya:
```
Dashboard berjalan di http://localhost:3000
Dari komputer lain di jaringan: http://192.168.1.20:3000
```
Buka alamat kedua dari komputer/HP lain di jaringan kantor. Jika tidak bisa dibuka, izinkan Node.js di Windows Firewall (port 3000).

Ganti port: `set PORT=8080 && node server.js` (Windows) atau `PORT=8080 node server.js` (Linux).

**Agar tetap jalan terus dan otomatis hidup setelah server restart**, gunakan PM2:
```bash
npm install -g pm2
pm2 start server.js --name monitoring
pm2 save
pm2 startup        # ikuti perintah yang ditampilkan (Linux)
```
Di Windows, untuk otomatis jalan saat booting bisa memakai `pm2-installer` atau Task Scheduler yang menjalankan `jalankan-windows.bat` saat startup.

Server Node.js hanya menyajikan `index.html` dan API; folder `data` tidak pernah bisa dibuka dari browser.
Data tersimpan di `data/state.json` (format sama dengan versi PHP, tetapi PIN di-hash dengan cara berbeda — jangan memindahkan `state.json` antar versi; pindahkan data lewat Salin JSON → Impor).

## Isi folder

| File | Fungsi |
|---|---|
| `index.html` | Tampilan dashboard |
| `server.js` | Server versi Node.js (data, login, izin) |
| `jalankan-windows.bat` | Menjalankan server Node.js di Windows |
| `manifest.webmanifest`, `sw.js`, `icons/` | Agar dashboard bisa dipasang sebagai aplikasi HP (lihat `PANDUAN-APLIKASI-HP.md`) |
| `api.php` | Server versi PHP (data, login, izin) |
| `data/seed.json` | Data awal (dipakai sekali saat pertama dijalankan) |
| `data/.htaccess` | Memblokir akses langsung ke folder data (Apache) |
| `data/state.json` | Dibuat otomatis — **ini data utama, rutin di-backup** |

## Kebutuhan
- Web server dengan **PHP 7.4 atau lebih baru** (Apache/XAMPP/Laragon atau Nginx + PHP-FPM)
- Tidak perlu database

## Cara memasang

### Windows (XAMPP / Laragon)
1. Salin folder ini ke `C:\xampp\htdocs\monitoring` (atau `C:\laragon\www\monitoring`).
2. Jalankan Apache.
3. Buka `http://localhost/monitoring/` di komputer server.
4. Dari komputer/HP lain di jaringan kantor buka `http://IP-SERVER/monitoring/` (cek IP dengan perintah `ipconfig`).
   Jika tidak bisa dibuka, izinkan Apache di Windows Firewall.

### Linux (Apache)
```bash
sudo cp -r monitoring /var/www/html/
sudo chown -R www-data:www-data /var/www/html/monitoring/data
sudo chmod 770 /var/www/html/monitoring/data
```
Pastikan `AllowOverride All` aktif agar `data/.htaccess` berlaku.

### Linux (Nginx)
`.htaccess` tidak dibaca Nginx. Tambahkan di blok `server`:
```nginx
location ^~ /monitoring/data/ { deny all; }
```

**Cek keamanan:** buka `http://IP-SERVER/monitoring/data/state.json`. Hasilnya harus **403 Forbidden**. Jika isi data muncul, folder data belum terlindungi.
Cara paling aman: pindahkan folder `data` ke luar folder web, lalu ubah `DATA_DIR` di bagian atas `api.php`.

## Login pertama

| Pengguna | PIN awal |
|---|---|
| Admin | 1234 |
| Taqy, Mughni, Arinta, Ragil | 0000 |

Segera masuk sebagai **Admin → Kelola akses** untuk mengganti semua PIN dan memberi izin "ubah teknisi on duty" kepada teknisi yang ditunjuk.

## Hak akses (diperiksa di server)

| | Lihat | Ubah status alat & catat log | Ubah teknisi on duty | Kelola akses & impor |
|---|---|---|---|---|
| Tanpa login | ✓ | – | – | – |
| Teknisi | ✓ | ✓ | jika diizinkan Admin | – |
| Admin | ✓ | ✓ | ✓ | ✓ |

- PIN disimpan dalam bentuk hash (`password_hash`), tidak bisa dibaca dari halaman.
- Login dibatasi 5 kali gagal per 5 menit.
- Catatan log bisa **diubah atau dihapus** (tombol Ubah/Hapus di tab Log): Admin untuk semua catatan, teknisi hanya untuk catatan yang mencantumkan namanya sebagai petugas. Catatan yang diubah diberi tanda "diubah oleh … · waktu". Catatan yang dihapus tidak tampil lagi, tetapi tetap disimpan di `state.json` (bagian `trash`, 1.000 terakhir) sebagai jejak audit.
- Jika dua orang menyimpan bersamaan, yang kedua diminta mengulang setelah data dimuat ulang (tidak ada data yang tertimpa diam-diam).

## Foto kondisi alat & unduh data log
- Saat **Catat Kejadian** atau memperbarui status alat, teknisi bisa menambahkan **maks. 4 foto** (kamera atau galeri). Foto diperkecil otomatis (maks. 1600 px) sebelum diunggah.
- Foto disimpan di `data/photos/` dan **hanya bisa dilihat oleh Admin dan teknisi yang sudah masuk**. Pengunjung tanpa login hanya melihat keterangan "2 foto · masuk untuk melihat".
- Tombol **Unduh Data Log (PDF / Excel / CSV)** di tab Log & Kalender (khusus Admin dan teknisi): pilih rentang tanggal, alat, jenis kegiatan, dan format.
  - **PDF**: tabel log dengan foto kecil + halaman lampiran foto ukuran besar.
  - **Excel (.xlsx)**: foto ditempatkan di kolom Foto 1–4 pada baris catatannya.
  - **CSV**: tidak bisa memuat gambar, foto dicantumkan sebagai tautan (perlu masuk untuk membukanya).
- Pustaka pembuat PDF/Excel ada di folder `vendor/` (jsPDF, jsPDF-AutoTable, ExcelJS — lisensi MIT), jadi tetap berjalan tanpa internet.
- **Backup**: salin seluruh folder `data` (berisi `state.json` **dan** `photos/`), bukan hanya `state.json`.

## Link untuk jaringan lain (internet)
Agar dashboard bisa dibuka dari HP/laptop di jaringan berbeda (data seluler, Wi-Fi rumah):
```bash
cd ~/Documents/monitoring
bash online-mac.command
```
Script ini menjalankan server, memasang `cloudflared` bila belum ada (lewat Homebrew), lalu menampilkan link `https://….trycloudflare.com` yang otomatis tersalin. Link berlaku selama jendela Terminal terbuka dan MacBook menyala; link berganti setiap kali dijalankan ulang. Tekan Ctrl + C untuk berhenti.
Windows: pasang cloudflared (`winget install Cloudflare.cloudflared`), jalankan `node server.js`, lalu di jendela lain `cloudflared tunnel --url http://localhost:3000`.
Untuk link tetap (mis. `monitoring.domain-anda.id`), buat *named tunnel* di Cloudflare Zero Trust dengan domain sendiri.

## Memperbarui versi
Ganti `index.html`, `server.js`, `api.php`, `sw.js`, serta folder `vendor` dan `icons` dengan versi baru. **Jangan hapus folder `data`** — `state.json` berisi semua data dan tetap dipakai. Matikan server (Ctrl + C) lalu jalankan lagi `node server.js`.

## Backup
- Salin `data/state.json` secara rutin (misal setiap minggu). Server juga menyimpan salinan terakhir di `data/state.backup.json`.
- Dari dashboard: tab **Log & kalender → Cadangan data → Salin JSON**. Untuk memulihkan, Admin menempel JSON lalu menekan **Impor**.

## Laporan bulanan
Tab **Statistik kinerja** → pilih bulan → **Unduh laporan (.txt)** atau **Unduh tabel (.csv)** (CSV langsung terbuka di Excel).

## Catatan
- Disarankan memakai HTTPS bila dashboard diakses dari luar jaringan kantor, agar PIN tidak terkirim tanpa enkripsi.
- Untuk mengatur ulang semua data dan PIN ke kondisi awal: hapus `data/state.json` (data dari `seed.json` akan dipakai lagi).
