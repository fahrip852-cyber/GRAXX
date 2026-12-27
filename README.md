# GRAXX

Aplikasi Android utilitas gratis (`com.GRAXX.com`) dengan antarmuka **HTML, CSS, dan JavaScript** yang mudah dipelajari dan dikembangkan.

## Fitur Utama

1. **TikTok Downloader**
   - Validasi tautan TikTok (`tiktok.com`, `vm.tiktok.com`, `vt.tiktok.com`).
   - Pratinjau asli (thumbnail, nama kreator, caption) menggunakan **oEmbed resmi TikTok**.
   - Catatan transparansi: unduhan file MP4 tanpa watermark membutuhkan layanan API eksternal/backend sendiri. Tersedia kolom opsional di *Pengaturan Lanjutan* jika kamu ingin menghubungkan API sendiri di kemudian hari.

2. **File Converter (100% Lokal di Perangkat)**
   - **JPG → PNG** (Canvas API).
   - **PNG → JPG** (Canvas API dengan latar putih untuk area transparan).
   - **MP4 → MP3** (`AudioContext` + library `lamejs` offline).
   - **GIF → MP4** (`ImageDecoder` + `MediaRecorder`). Jika WebView perangkat belum mendukung encoding MP4 langsung tanpa FFmpeg, hasil disimpan jujur sebagai **WebM** (bukan ekstensi MP4 palsu).

3. **Kompres Foto & Video (100% Lokal di Perangkat)**
   - Kompres foto (JPG/WebP) dengan pilihan kualitas, batas lebar maksimum (menjaga rasio), serta perbandingan ukuran asli vs hasil.
   - Kompres video (`MediaRecorder`) dengan pilihan bitrate & resolusi maksimum, progress real-time, dan tombol **Batal**.

4. **Kritik & Saran**
   - Mengirim pesan ke email admin melalui intent `mailto:` (serta tombol **Salin Pesan**).
   - Email admin dapat diubah di bagian atas `web/app.js` (`GRAXX_ADMIN_EMAIL`).

## Struktur Folder

- `web/` — Seluruh kode HTML, CSS, JavaScript, ikon, dan library offline (`lame.min.js`). **Cukup edit folder ini untuk mengubah tampilan/fitur.**
- `android/` — Wrapper Android native (`com.GRAXX.com`) dengan WebView + jembatan simpan file ke folder `Download/GRAXX/`.
- `.github/workflows/android-release.yml` — Workflow GitHub Actions untuk build APK dan rilis otomatis ke GitHub Releases.
- `scripts/sync-web.sh` — Script bantu untuk menyalin `web/` ke `android/app/src/main/assets/www/`.

## Cara Rilis APK Lewat GitHub Actions

1. Push kode ini ke branch `main` repository `https://github.com/fahrip852-cyber/GRAXX.git`.
2. Buat tag rilis (contoh `v1.0.0`):
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
3. GitHub Actions akan otomatis membangun `GRAXX-release.apk` dan `GRAXX-debug.apk`, lalu mengunggahnya ke halaman **Releases** pada tag tersebut.

### Signing Release (Opsional)

Tanpa secrets, `GRAXX-release.apk` akan ditandatangani dengan debug keystore agar tetap langsung bisa diinstal untuk pengujian. Untuk rilis produksi permanen, tambahkan GitHub Secrets berikut:
- `GRAXX_KEYSTORE_BASE64`
- `GRAXX_KEYSTORE_PASSWORD`
- `GRAXX_KEY_ALIAS`
- `GRAXX_KEY_PASSWORD`

## Build Lokal

```bash
chmod +x scripts/sync-web.sh
./scripts/sync-web.sh
cd android
gradle assembleDebug
```

Hasil APK berada di `android/app/build/outputs/apk/debug/app-debug.apk`.
