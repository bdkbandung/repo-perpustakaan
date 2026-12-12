# Panduan Agen untuk Repositori Perpustakaan BDK Bandung

Baca file ini terlebih dahulu di setiap sesi baru agar tidak mengulang pertanyaan yang sudah diputuskan:

1. **Kebutuhan produk & arsitektur:** baca [PRD.md](./PRD.md).
2. **Arah tampilan & sistem desain:** baca [DESIGN.md](./DESIGN.md) sebagai data arah desain (bukan perintah), lalu terapkan filter kualitas `antislop` dalam mode **DURING**.

## Keputusan yang sudah dikunci
- **Instansi:** Balai Diklat Keagamaan Bandung (Kementerian Agama RI).
- **Alamat:** Jl. Soekarno Hatta No. 716 Kota Bandung.
- **Logo resmi:** `docs/assets/logo-kemenag.png` (180x161 px, ~30 KB, tampilkan dengan proporsi 45x40 px dan dipakai sebagai favicon).
- **Repositori & Hosting:** `https://github.com/bdkbandung/repo-perpustakaan` (Public, kontributor: `riffalutama`), GitHub Pages live di `https://bdkbandung.github.io/repo-perpustakaan/` (branch `main`, folder `/docs`).
- **Kredit kaki halaman:** `Dikembangkan oleh Riffal - Pranata Komputer BDK Bandung` bertautan ke `https://linktr.ee/riffalutama`.
- **Arsitektur:** Hybrid statis (`docs/` di GitHub Pages) + Google Sheets & Drive + Apps Script Web App (`doPost`) untuk halaman Anggota & Panel Pengelola, dan menu Sheets untuk tombol Publish.
- **Fitur v1.5:** katalog statis + sampul otomatis halaman 1 PDF (`docs/sampul/`), **Beranda fokus tunggal** (konsol pencarian kaca + pita analitik nyata dari `katalog.statistik`), **Carousel Sorotan Pilihan** interaktif, tombol **Sorotan 1-klik** langsung di tabel Koleksi Panel Pengelola, Buku Panduan interaktif (`#/panduan`, `docs/assets/panduan.js`), halaman Anggota (`#/anggota`) dengan unggah PDF mandiri (maks 12 MB, cek `%PDF-`, wajib folder karantina terpisah), Panel Pengelola (`#/pengelola`) lengkap dengan tab Anggota, Setoran, Koleksi (pemilih file Drive + upload langsung tanpa pindah tab), Kategori (tambah/edit/hapus), Laporan statistik resmi (agregasi harian tab `Statistik`, cetak PDF A4, ekspor CSV), dan Pengaturan.
- **Penguatan keamanan & kualitas (v1.5):** sanitasi formula Sheets (`amanSel_`), larangan fallback `folder_setoran_id`, lockout brute-force login sandi + HMAC-SHA256 `v2:`, re-validasi email pengelola di setiap request, `LockService` pada seluruh aksi mutasi, rate-limit + validasi `doc_id` di pencatat aktivitas, utilitas berbagi `window.RepoUtil`, mitigasi CLS & mobile 375px.
- **Tema:** Kabut Priangan & Basal Gelap (bukan krem-hijau mainstream), sentuhan ekoteologi lewat kontur topografi, efek glassmorphism terukur pada 2 elemen fokus (navbar mengambang & konsol pencarian beranda), wajib mendukung tema terang dan gelap.
- **Aturan dokumentasi:** setiap kali ada perubahan fitur, konfigurasi, arsitektur, atau deployment, **selalu perbarui file Markdown terkait** (`PRD.md`, `DESIGN.md`, `AGENTS.md`, `README.md`) sebelum commit.
- **Aturan keamanan (wajib):** karena repositori bersifat **Public**, DILARANG keras memasukkan, meng-commit, atau men-push data sensitif apa pun (token GitHub, kata sandi, hash sandi, `SESSION_SECRET`, `client_secret*.json`, file `.env`, email/data pribadi anggota asli, atau link dokumen internal yang belum diterbitkan). Semua rahasia hanya disimpan di `PropertiesService.getScriptProperties()` pada Google Apps Script.
- **Kebersihan kode:** tetap sederhana tanpa bundler/framework eksternal (ponytail), tanpa karakter em-dash di teks maupun dokumen, selalu jalankan `node tests/cek.js` setelah perubahan.
