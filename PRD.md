# PRD: Repositori Perpustakaan BDK Bandung

## 1. Identitas dan Tujuan
- **Instansi:** Balai Diklat Keagamaan Bandung (Kementerian Agama RI)
- **Alamat:** Jl. Soekarno Hatta No. 716 Kota Bandung
- **Repositori GitHub:** `https://github.com/bdkbandung/repo-perpustakaan` (Public, kontributor: `riffalutama`)
- **Website live (GitHub Pages):** `https://bdkbandung.github.io/repo-perpustakaan/` (branch `main`, folder `/docs`)
- **Backend Apps Script & Google OAuth:** aktif di akun instansi (`bdkbdg82@gmail.com`), Web App API terhubung, Google OAuth berstatus *In production* untuk origin `https://bdkbandung.github.io`, Fine-grained token GitHub (`bdkbandung/repo-perpustakaan`, izin `Contents: Read and write`, kedaluwarsa `2027-12-11`) sudah tersimpan aman di `ScriptProperties` Google Sheets
- **Pengembang / Kredit kaki halaman:** Riffal - Pranata Komputer BDK Bandung (`https://linktr.ee/riffalutama`)
- **Logo:** `docs/assets/logo-kemenag.png` (708x635 px)
- **Referensi fungsional:** `https://repo.bdkjakarta.id/` (katalog modern dengan pencarian terpadu, filter kategori, sorotan pilihan, dan akses dokumen lengkap khusus anggota).
- **Kendala utama:** anggaran Rp0 (tanpa sewa VPS, server database, atau hosting berbayar), mudah dikelola pustakawan non-IT lewat Google Sheets dan Google Drive, serta ringan dibuka di jaringan kantor maupun ponsel.

## 2. Arsitektur Terpilih (Opsi B: Hybrid Statis + Sheets/Drive)
Pengunjung tidak pernah mengakses Google Apps Script secara langsung.

1. **Pengelolaan data (Belakang layar):**
   - **Google Drive** (akun khusus perpustakaan): menyimpan seluruh PDF koleksi di dalam satu folder berstatus **Dibatasi** (Restricted).
   - **Google Sheets**: basis data pustakawan terdiri dari 4 tab (`Koleksi`, `Kategori`, `Anggota`, `Pengaturan`).
   - **Google Apps Script** (`apps-script/Code.gs`): hanya dijalankan pustakawan lewat menu `Repositori` untuk menerbitkan `docs/data/catalog.json` ke GitHub, menyinkronkan pendaftar anggota dari Google Form, memberi/mencabut izin baca folder Drive, dan memeriksa izin file.
2. **Tampilan pengunjung (Depan):**
   - Website statis di folder `docs/` (HTML, CSS, JS murni tanpa framework atau build step), di-host gratis di GitHub Pages atau Cloudflare Pages.
   - Browser memuat `data/catalog.json` sekali lalu menjalankan pencarian, filter, pengurutan, dan paginasi secara instan di sisi klien.
   - Pratinjau PDF memakai Google Drive viewer (`https://drive.google.com/file/d/<ID>/preview`) yang dimuat saat pengunjung menekan tombol baca agar halaman awal tetap ringan.

## 3. Model Hak Akses (v1)
- **Publik (tanpa login):** bisa mencari dan membaca seluruh metadata (judul, penulis, tahun, jenis, kategori, kata kunci, abstrak, sitasi).
- **Anggota terverifikasi:** mendaftar lewat Google Form (email Google terverifikasi), disetujui pustakawan di tab `Anggota` (`status = Aktif`), lalu script memberi izin `reader` ke folder koleksi Drive. Saat membuka halaman detail sambil login akun Google tersebut, pratinjau dan tautan Drive terbuka.
- **Pustakawan/Admin:** bekerja sepenuhnya di Google Sheets dan Google Drive.

## 4. Skema Google Sheets
- **Tab `Koleksi`:** `id`, `status` (`Draft`/`Terbit`), `judul`, `penulis` (pisah `;`), `tahun`, `jenis`, `kategori`, `kata_kunci` (pisah `;`), `abstrak`, `link_file`, `sorotan` (checkbox), `tgl_input`.
- **Tab `Kategori`:** `jenis`, `kategori` (sumber dropdown tab `Koleksi`).
- **Tab `Anggota`:** `email`, `nama`, `unit`, `status` (`Menunggu`/`Aktif`/`Nonaktif`/`Ditolak`), `akses_drive`, `tgl_daftar`, `catatan`.
- **Tab `Setoran`:** `id_setoran`, `tgl_setor`, `email`, `nama_penyetor`, `judul`, `penulis`, `tahun`, `jenis`, `kategori`, `kata_kunci`, `abstrak`, `file_id`, `nama_file`, `status` (`Menunggu`/`Disetujui`/`Ditolak`), `catatan_admin`, `id_koleksi`.
- **Tab `Statistik`:** agregasi harian ringan (1 baris/hari = maks 365 baris/tahun): `tanggal`, `sesi`, `pengunjung_unik`, `pembukaan`, `unduhan`, `pengunjung_ids`, `karya_json`.
- **Tab `Pengelola`:** `email`, `nama`, `status` (`Aktif`/`Nonaktif`) untuk daftar akun Google yang diizinkan membuka Panel Pengelola.
- **Tab `Pengaturan`:** `nama_repo`, `nama_instansi`, `alamat`, `deskripsi`, `link_daftar`, `email_kontak`, `folder_koleksi_id`, `folder_setoran_id`, `sheet_form`, `github_repo`, `github_branch`, `github_path`, `api_url`, `google_client_id`.
- **Script Properties (rahasia, tidak terlihat di Sheets):** `GITHUB_TOKEN`, `ADMIN_USER`, `ADMIN_SALT`, `ADMIN_HASH` (SHA-256 salted), dan `SESSION_SECRET` (HMAC untuk token sesi pengelola).

## 5. Ruang Lingkup v1 dan Rencana Lanjutan
### Sudah tercakup di v1.4 (Laporan Resmi, Panduan Interaktif, Pemilih Drive, & Kelola Kategori)
- Beranda, Jelajah, Detail dokumen (sampul otomatis halaman 1 PDF di `docs/sampul/`, pratinjau Drive, daftar baca, sitasi APA).
- **Buku Panduan Interaktif (`#/panduan`):** panduan modern untuk 2 jalur peran (Anggota/Peserta & Pengelola/Pustakawan) dengan ringkasan cepat 30 detik, progres checklist tersimpan di browser, tombol aksi langsung, skenario kendala nyata, dan cetak PDF A4.
- Halaman Anggota (`#/anggota`): login Google, daftar anggota, unggah PDF mandiri (maks 12 MB, cek `%PDF-`), riwayat setoran, daftar baca.
- Panel Pengelola (`#/pengelola`):
  - **Anggota:** aktifkan (+ izin Drive otomatis), cabut akses, tolak.
  - **Setoran:** moderasi unggahan peserta (pratinjau Drive, setujui ke `Koleksi PDF`, atau tolak + hapus file ke Trash).
  - **Koleksi:** tambah/ubah/hapus dokumen **tanpa copy-paste pindah tab Drive** (tombol *Pilih dari folder Koleksi PDF* + *Upload PDF langsung maks 12 MB*).
  - **Kategori:** tambah, ubah nama, dan hapus pilihan Jenis dokumen dan Kategori topik langsung dari web (sinkron ke tab `Kategori` Sheets).
  - **Laporan:** pencatatan aktivitas harian anonim ringan (`Statistik` 1 baris/hari), 4 metrik utama (Total Sesi Kunjungan, Pengunjung Unik, Pembukaan Karya, Unduhan Dokumen), Rekapitulasi Aktivitas Harian, Karya Paling Banyak Dibuka, filter periode, cetak PDF resmi A4, dan ekspor CSV.
  - **Pengaturan:** status integrasi & audit izin file Drive.

### Di luar v1.4 (siap ditambah bila dibutuhkan)
- Dokumen publik vs khusus anggota secara terpisah (folder publik + folder anggota) jika sebagian koleksi boleh diunduh bebas.
- Opsi cuplikan 10 halaman pertama untuk pengunjung non-anggota (`link_preview`).
- Custom domain kantor (misalnya `repo.bdkbandung.kemenag.go.id` atau domain satker).
