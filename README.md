# Repositori Perpustakaan (v1)

Website katalog dokumen statis yang ringan, dikelola lewat Google Sheets dan Google Drive tanpa biaya server bulanan. Judul dan abstrak terbuka untuk siapa saja, sedangkan file PDF lengkap hanya bisa dibuka oleh anggota yang sudah diaktifkan pustakawan.

## Isi folder

```text
repo-perpustakaan/
  apps-script/
    Code.gs             Script menu "Repositori" di Google Sheets
    appsscript.json     Konfigurasi zona waktu dan Drive API v3
  docs/                 Folder website statis (langsung bisa dipasang ke GitHub Pages / Cloudflare Pages)
    index.html          Kerangka halaman
    assets/
      app.js            Pencarian, saringan, rute halaman, tombol tema, pencatat aktivitas
      panduan.js        Buku panduan interaktif untuk Anggota & Pengelola (#/panduan)
      portal.js         Halaman Anggota & Panel Pengelola (Anggota, Setoran, Koleksi, Kategori, Laporan)
      style.css         Tampilan tema terang/gelap (Kabut Priangan & Basal Gelap) + gaya cetak PDF A4
      logo-kemenag.png  Logo Kementerian Agama RI
    data/
      catalog.json      Data katalog contoh (terganti otomatis saat Terbitkan)
  tests/
    cek.js              Uji logika pencarian, fungsi Apps Script, dan kontras WCAG AA
```

## Pemasangan awal (sekali saja)

### 1. Siapkan Google Drive dan Google Sheets
1. Pakai akun Google khusus perpustakaan kantor (jangan akun pribadi pegawai).
2. Buat dua folder terpisah di Drive: `Koleksi PDF` (untuk karya terbit yang dibaca anggota) dan `Setoran Masuk` (folder karantina khusus unggahan anggota yang belum disetujui). Pastikan keduanya berstatus **Dibatasi** (bukan "Siapa saja yang memiliki link") dan salin masing-masing ID folder dari URL Drive (`.../folders/<ID_FOLDER>`). Folder `Setoran Masuk` wajib terpisah dari `Koleksi PDF` agar berkas mentah tidak terbaca anggota lain sebelum disetujui.
3. Buat satu Google Sheets baru di luar folder koleksi tersebut.
4. Buka **Ekstensi > Apps Script**:
   - Di pengaturan proyek (ikon gerigi), centang **Tampilkan file manifes "appsscript.json" di editor**.
   - Ganti isi `appsscript.json` dengan isi dari `apps-script/appsscript.json`.
   - Ganti isi `Code.gs` dengan isi dari `apps-script/Code.gs`, lalu simpan.
5. Muat ulang Google Sheets. Akan muncul menu **Repositori** di bagian atas.
6. Klik **Repositori > Siapkan sheet (sekali di awal)** dan berikan izin yang diminta Google. Tujuh tab (`Koleksi`, `Kategori`, `Setoran`, `Statistik`, `Anggota`, `Pengelola`, `Pengaturan`) akan terbuat otomatis.

### 2. Aktifkan Web App API & Masuk dengan Google (untuk halaman Anggota & Panel Pengelola)
1. **Deploy Apps Script sebagai Web App:**
   - Di editor Apps Script, klik **Terapkan (Deploy) > Deployment baru > Aplikasi Web**.
   - Pilih **Jalankan sebagai: Saya (akun perpustakaan)** dan **Yang memiliki akses: Siapa saja**.
   - Klik **Terapkan**, lalu salin **URL Aplikasi Web** (`https://script.google.com/macros/s/.../exec`) ke baris `api_url` di tab **Pengaturan**.
2. **Buat Google OAuth Client ID (gratis di Google Cloud Console):**
   - Buka [console.cloud.google.com](https://console.cloud.google.com/), buat proyek baru (misalnya `repo-bdk-bandung`).
   - Buka **APIs & Services > OAuth consent screen**, pilih **External**, isi nama aplikasi `Repositori BDK Bandung` dan email perpustakaan.
   - Buka **APIs & Services > Credentials > Create Credentials > OAuth client ID > Web application**.
   - Pada **Authorized JavaScript origins**, masukkan `https://bdkbandung.github.io` (dan `http://127.0.0.1:4173` bila ingin menguji lokal).
   - Salin **Client ID** ke baris `google_client_id` di tab **Pengaturan**. Jangan pernah menyimpan file `client_secret*.json` atau token apa pun ke dalam repositori GitHub ini.
3. **Siapkan akses pengelola:**
   - Tambahkan email Google pustakawan di tab **Pengelola** dengan status **Aktif** (untuk masuk lewat tombol Google di Panel Pengelola).
   - Opsional: klik menu **Repositori > Atur akun pengelola (username & sandi)** jika ingin menyediakan login username & kata sandi.
4. *(Opsional)* Jika tetap ingin membuka pendaftaran lewat Google Form terpisah, aktifkan **Kumpulkan alamat email (Terverifikasi)**, tautkan ke Spreadsheet ini, lalu isi `link_daftar` dan `sheet_form` di tab **Pengaturan**.

### 3. Pasang website gratis (GitHub Pages atau Cloudflare Pages)
1. Buat repositori baru di GitHub, lalu unggah isi proyek ini ke branch `main`.
2. Pilih salah satu hosting gratis:
   - **GitHub Pages:** buka **Settings > Pages**, pilih sumber **Deploy from a branch**, branch `main`, folder `/docs`.
   - **Cloudflare Pages:** hubungkan repositori GitHub, kosongkan *Build command*, isi *Build output directory* dengan `docs`. (Jika kantor punya domain, subdomain seperti `repo.kantorkamu.go.id` bisa disambungkan gratis di sini.)
3. Buat **Fine-grained Personal Access Token** di GitHub (**Settings > Developer settings > Personal access tokens > Fine-grained tokens**):
   - Pilih akses hanya ke repositori ini.
   - Beri izin **Repository permissions > Contents: Read and write**.
4. Kembali ke Google Sheets, klik **Repositori > Simpan token GitHub**, lalu tempel tokennya.
5. Lengkapi tab **Pengaturan**:
   - `nama_repo`, `nama_instansi`, `deskripsi`, `email_kontak`
   - `link_daftar`: tautan Google Form pendaftaran anggota
   - `folder_koleksi_id`: ID folder Drive `Koleksi PDF` tempat menyimpan PDF terbit
   - `folder_setoran_id`: ID folder Drive `Setoran Masuk` (wajib terpisah dari `folder_koleksi_id`) untuk karantina unggahan anggota
   - `sheet_form`: nama tab jawaban Google Form (opsional)
   - `github_repo`: format `pemilik/nama-repo`

### 4. Logo instansi
Logo Kementerian Agama sudah terpasang di `docs/assets/logo-kemenag.png`. Jika suatu saat perlu diganti, timpa file tersebut dengan ukuran rasio sebanding.

## Pekerjaan pustakawan sehari-hari

### Menerbitkan dokumen baru, upload massal, & mengatur Sorotan
1. Buka **Panel Pengelola > tab Koleksi** di website (atau lewat Google Sheets tab **Koleksi**).
2. Pilih salah satu dari 3 cara input:
   - **Satuan:** klik **Tambah dokumen**, lalu pilih file dari folder `Koleksi PDF` atau unggah PDF langsung (maks 12 MB).
   - **Upload banyak PDF:** klik **Upload banyak PDF**, atur Tahun/Jenis/Kategori/Status bawaan sekali, pilih beberapa file PDF dari komputer, sesuaikan Judul/Penulis per baris, lalu klik **Unggah & simpan semua**.
   - **Impor Google Form / Sheets:** klik **Impor Google Form / Sheets**, tempel tautan Google Sheet jawaban Form (pastikan dibagikan minimal Viewer ke akun perpustakaan), klik **Baca & pratinjau** (deteksi kolom otomatis & anti-duplikat), lalu klik **Impor dokumen ke Koleksi**. PDF otomatis dipindah atau disalin ke folder `Koleksi PDF` (Dibatasi).
3. Untuk menaikkan atau menurunkan karya dari **Carousel Sorotan Pilihan** di beranda, cukup klik tombol **Jadikan sorotan** / **Di sorotan** langsung pada baris karya di tabel **Koleksi**.
4. Klik **Terbitkan katalog ke website** (di Panel Pengelola atau menu Sheets **Repositori**). Sampul halaman pertama PDF, ringkasan analitik beranda, dan `catalog.json` akan diperbarui otomatis dalam 1 sampai 2 menit.

### Mengaktifkan atau mencabut anggota
1. Klik **Repositori > Proses anggota (beri/cabut akses)** untuk menarik pendaftar baru dari Google Form ke tab **Anggota** (status awal: `Menunggu`).
2. Ubah status pendaftar yang disetujui menjadi **Aktif**, atau ubah anggota lama menjadi **Nonaktif** jika aksesnya mau dicabut.
3. Klik **Repositori > Proses anggota (beri/cabut akses)** sekali lagi. Script akan memberi atau mencabut izin baca pada folder Drive secara otomatis.

### Menyetujui setoran karya peserta
1. Peserta yang status anggotanya sudah **Aktif** dapat mengunggah file PDF (maks 12 MB) langsung di halaman **Anggota**.
2. File sementara masuk ke folder karantina `Setoran Masuk` (hanya bisa dilihat pustakawan).
3. Di **Panel Pengelola > tab Setoran**, pustakawan bisa memeriksa pratinjau PDF lalu klik **Setujui ke Koleksi** (file otomatis dipindahkan ke `Koleksi PDF` dan masuk tab `Koleksi` berstatus `Terbit`) atau **Tolak** dengan catatan revisi (file sementara dibuang ke Trash Drive).
4. Setelah menyetujui satu atau beberapa karya, klik **Terbitkan katalog ke website** agar langsung tampil di katalog publik.

### Pemeriksaan izin berkala
Klik **Repositori > Periksa izin file koleksi** untuk memastikan tidak ada PDF yang tanpa sengaja dibagikan ke publik.

## Uji lokal

Jalankan uji logika, fungsi Apps Script, dan kontras warna:

```bash
node tests/cek.js
```

Untuk melihat tampilan di komputer sendiri, jalankan server statis apa saja pada folder `docs/`, lalu buka alamat lokalnya di browser.

## Catatan keterbatasan v1

- Pembaruan katalog tidak seketika: butuh sekitar 1 sampai 2 menit setelah klik Terbitkan.
- Hak baca PDF bergantung pada akun Google yang sedang aktif di browser pengunjung. Jika pengunjung masuk memakai akun lain, Google Drive akan meminta akses.
- Untuk koleksi hingga beberapa ribu dokumen, pencarian berjalan langsung di browser tanpa server tambahan.
