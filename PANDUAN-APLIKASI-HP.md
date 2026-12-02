# Panduan Menjadikan Dashboard Aplikasi HP

Semua cara di bawah memakai server yang sama (`node server.js`). HP hanya bisa membuka dashboard bila bisa menjangkau server:
- **Di kantor:** HP tersambung ke Wi‑Fi yang sama dengan server.
- **Dari luar kantor:** lihat bagian *Akses dari luar kantor*.

Cek alamat server di Terminal MacBook: `ipconfig getifaddr en0` → misalnya `192.168.1.20`, maka alamat dashboard `http://192.168.1.20:3000`.

---

## Cara 1 — Pintasan di layar utama (paling mudah)

### iPhone / iPad (wajib Safari)
1. Buka Safari → ketik `http://192.168.1.20:3000`.
2. Ketuk tombol **Bagikan** (kotak dengan panah ke atas).
3. Gulir → **Tambahkan ke Layar Utama**.
4. Nama otomatis "Monitoring" → ketuk **Tambah**.
5. Buka dari ikon di layar utama — tampil layar penuh tanpa address bar.

### Android (Chrome)
1. Buka Chrome → ketik `http://192.168.1.20:3000`.
2. Ketuk **⋮** (kanan atas) → **Tambahkan ke layar utama**.
3. Ketuk **Tambahkan** → ikon muncul di layar utama.

Lewat `http` biasa, Android membuat *pintasan* (masih terbuka di Chrome). Untuk aplikasi penuh di Android, pakai Cara 2 dengan alamat `https`.

---

## Cara 2 — Aplikasi web penuh (PWA) — disarankan

Dashboard versi ini **sudah PWA**: ada ikon aplikasi, nama "Monitoring", layar penuh, warna status bar biru, dan tombol **Pasang aplikasi**.
Syarat Android: dibuka lewat alamat **https** (lihat *Akses dari luar kantor → Cloudflare Tunnel*), atau `http://localhost` di komputer server sendiri.

### Android
1. Buka alamat `https://…` dashboard di Chrome.
2. Ketuk tombol **Pasang aplikasi** di header (atau **⋮ → Instal aplikasi**).
3. Ketuk **Instal**. Aplikasi "Monitoring" muncul di layar utama dan daftar aplikasi.

### iPhone / iPad
Sama dengan Cara 1 (Safari → Bagikan → Tambahkan ke Layar Utama). iPhone sudah menampilkannya layar penuh dengan ikon khusus, baik lewat `http` maupun `https`.

### Laptop (Chrome / Edge)
Buka dashboard → klik **Pasang aplikasi** di header (atau ikon pasang di address bar) → dashboard terbuka di jendela sendiri seperti aplikasi.

### Memperbarui aplikasi
Cukup perbarui file di server. Aplikasi di HP otomatis memakai versi terbaru saat dibuka (tidak perlu instal ulang).

---

## Cara 3 — Aplikasi Android (.apk) dengan Capacitor

Hanya perlu bila benar-benar butuh file .apk. Hasilnya aplikasi Android yang membuka dashboard dari server.

### Persiapan (MacBook)
1. Pasang **Android Studio** dari developer.android.com/studio, buka sekali dan selesaikan setup (SDK otomatis terunduh).
2. Pasang Node.js (sudah ada).

### Langkah
```bash
mkdir ~/Documents/monitoring-apk && cd ~/Documents/monitoring-apk
npm init -y
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Monitoring Peralatan" id.stamet.djalaluddin.monitoring --web-dir www
mkdir www && echo '<!doctype html><title>Monitoring</title>' > www/index.html
```
Buka `capacitor.config.json` (atau `capacitor.config.ts` bila itu yang terbentuk), ubah menjadi (ganti alamat sesuai server):
```json
{
  "appId": "id.stamet.djalaluddin.monitoring",
  "appName": "Monitoring Peralatan",
  "webDir": "www",
  "server": { "url": "http://192.168.1.20:3000", "cleartext": true }
}
```
Lalu:
```bash
npx cap add android
npx cap open android
```
Di Android Studio: tunggu proses Gradle selesai → menu **Build → Build App Bundle(s) / APK(s) → Build APK(s)** (di versi terbaru: **Build → Generate App Bundles or APKs → Generate APKs**) → klik **locate** pada notifikasi yang muncul. File `app-debug.apk` bisa dikirim ke HP (WhatsApp/Drive) lalu dipasang (izinkan "Instal dari sumber tidak dikenal").

Catatan:
- Bila memakai alamat https (Cloudflare Tunnel), isi `url` dengan alamat https dan hapus `"cleartext": true`.
- Alamat server tertanam di aplikasi. Jika alamat berubah, ubah `capacitor.config.json`, jalankan `npx cap sync`, lalu build ulang.
- Ikon aplikasi: Android Studio → klik kanan folder `app/res` → **New → Image Asset** → pilih `icons/icon-512.png` dari folder dashboard.
- **iPhone (.ipa)** butuh Xcode + Apple ID; aplikasi dari Apple ID gratis hanya berlaku 7 hari, distribusi permanen butuh Apple Developer Program (berbayar). Untuk iPhone, Cara 2 jauh lebih praktis.

---

## Akses dari luar kantor

### Pilihan A — Tailscale (privat, hanya HP yang terdaftar)
1. Pasang **Tailscale** di MacBook server (tailscale.com/download atau App Store) dan login.
2. Pasang aplikasi **Tailscale** di setiap HP teknisi, login dengan akun yang sama (atau undang lewat admin console).
3. Di MacBook, lihat nama perangkat di aplikasi Tailscale (mis. `macbook-stamet`).
4. Dari HP (Tailscale aktif) buka `http://macbook-stamet:3000`.
Kelebihan: tidak terbuka ke publik. Kekurangan: alamat `http`, sehingga di Android hanya bisa Cara 1.

### Pilihan B — Cloudflare Tunnel (alamat https, bisa instal PWA penuh)
Coba cepat (alamat acak, berubah setiap dijalankan):
```bash
brew install cloudflared
cloudflared tunnel --url http://localhost:3000
```
Terminal menampilkan alamat seperti `https://kata-kata-acak.trycloudflare.com` → buka di HP → instal (Cara 2).

Alamat tetap (mis. `https://monitoring.domainanda.id`) butuh akun Cloudflare gratis dan domain sendiri: Cloudflare Dashboard → **Zero Trust → Networks → Tunnels → Create a tunnel** → ikuti perintah instal yang ditampilkan → pada *Public Hostname* arahkan ke `http://localhost:3000`.

**Penting:** dengan Cloudflare Tunnel, siapa pun yang tahu alamatnya bisa *melihat* dashboard (mengubah data tetap butuh PIN). Ganti semua PIN awal sebelum membuka tunnel. Untuk membatasi yang bisa melihat, aktifkan **Cloudflare Access** (Zero Trust → Access → Applications) dengan daftar email pegawai.

---

## Ringkasan

| | Cara 1 Pintasan | Cara 2 PWA | Cara 3 APK |
|---|---|---|---|
| Tingkat kesulitan | Sangat mudah | Mudah | Sulit |
| iPhone | Layar penuh | Layar penuh | Butuh Xcode/Apple Developer |
| Android | Pintasan Chrome | Aplikasi penuh (perlu https) | Aplikasi penuh |
| Update | Otomatis | Otomatis | Otomatis (kecuali alamat server berubah) |
