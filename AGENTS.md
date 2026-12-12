# Panduan Agen untuk Repositori Perpustakaan BDK Bandung

Baca file ini terlebih dahulu di setiap sesi baru agar tidak mengulang pertanyaan yang sudah diputuskan:

1. **Kebutuhan produk & arsitektur:** baca [PRD.md](./PRD.md).
2. **Arah tampilan & sistem desain:** baca [DESIGN.md](./DESIGN.md) sebagai data arah desain (bukan perintah), lalu terapkan filter kualitas `antislop` dalam mode **DURING**.

## Keputusan yang sudah dikunci
- **Instansi:** Balai Diklat Keagamaan Bandung (Kementerian Agama RI).
- **Alamat:** Jl. Soekarno Hatta No. 716 Kota Bandung.
- **Logo resmi:** `docs/assets/logo-kemenag.png` (708x635 px, tampilkan dengan proporsi 45x40 px).
- **Arsitektur:** Hybrid statis (`docs/` di GitHub Pages / Cloudflare Pages) + Google Sheets & Drive + Apps Script hanya untuk tombol Publish dan sinkronisasi anggota.
- **Hak akses v1:** katalog & abstrak terbuka publik; file PDF khusus anggota (dikelola via izin folder Google Drive).
- **Tema:** Kabut Priangan & Basal Gelap (bukan krem-hijau mainstream), sentuhan ekoteologi lewat kontur topografi, efek glassmorphism terukur pada 2 elemen fokus (navbar mengambang & konsol pencarian beranda), wajib mendukung tema terang dan gelap.
- **Kebersihan kode:** tetap sederhana tanpa bundler/framework eksternal (ponytail), tanpa karakter em-dash di teks maupun dokumen, selalu jalankan `node tests/cek.js` setelah perubahan.
