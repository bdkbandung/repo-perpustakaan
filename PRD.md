# PRD: Repositori Perpustakaan BDK Bandung

## 1. Identitas dan Tujuan
- **Instansi:** Balai Diklat Keagamaan Bandung (Kementerian Agama RI)
- **Alamat:** Jl. Soekarno Hatta No. 716 Kota Bandung
- **Repositori GitHub:** `https://github.com/bdkbandung/repo-perpustakaan` (Public, kontributor: `riffalutama`)
- **Website live (GitHub Pages):** `https://bdkbandung.github.io/repo-perpustakaan/` (branch `main`, folder `/docs`)
- **Backend Apps Script & Google OAuth:** aktif di akun instansi (`bdkbdg82@gmail.com`), Web App API terhubung, Google OAuth berstatus *In production* untuk origin `https://bdkbandung.github.io`, Fine-grained token GitHub (`bdkbandung/repo-perpustakaan`, izin `Contents: Read and write`, kedaluwarsa `2027-12-11`) sudah tersimpan aman di `ScriptProperties` Google Sheets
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
- **Tab `Pengelola`:** `email`, `nama`, `status` (`Aktif`/`Nonaktif`) untuk daftar akun Google yang diizinkan membuka Panel Pengelola.
- **Tab `Pengaturan`:** `nama_repo`, `nama_instansi`, `alamat`, `deskripsi`, `link_daftar`, `email_kontak`, `folder_koleksi_id`, `folder_setoran_id`, `sheet_form`, `github_repo`, `github_branch`, `github_path`, `api_url`, `google_client_id`.
- **Script Properties (rahasia, tidak terlihat di Sheets):** `GITHUB_TOKEN`, `ADMIN_USER`, `ADMIN_SALT`, `ADMIN_HASH` (SHA-256 salted), dan `SESSION_SECRET` (HMAC untuk token sesi pengelola).

## 5. Ruang Lingkup v1 dan Rencana Lanjutan
### Sudah tercakup di v1.2 (Unggah Mandiri Peserta & Moderasi Pustakawan)
- Beranda: pencarian utama, sorotan utama & sorotan pilihan, indeks jumlah per jenis, baru diterbitkan, dan blok info keanggotaan.
- Jelajah: pencarian multi-kata berbobot, filter jenis/kategori/tahun, urutkan (cocok/terbaru/tahun/judul), reset saringan, muat lebih banyak (12 per halaman), URL hash bisa dibagikan.
- Detail dokumen: metadata, abstrak, tautan kata kunci, **sampul otomatis halaman 1 PDF** (diekstrak via Drive API saat klik Terbitkan dan disimpan statis di `docs/sampul/`, dengan fallback sampul A4 mineral), pratinjau PDF Drive on-demand, simpan ke daftar baca (markah), salin sitasi APA, salin tautan, dokumen terkait dalam kategori sama.
- Halaman Anggota (`#/anggota`): masuk dengan Google (GIS), cek status keanggotaan langsung, daftar keanggotaan dari web, **unggah dokumen PDF mandiri (maks 12 MB, khusus anggota `Aktif`)**, pantau riwayat status setoran (termasuk catatan revisi jika ditolak), daftar bacaan tersimpan (markah), dan panduan kendala Drive.
- Panel Pengelola (`#/pengelola`): masuk dengan akun Google terdaftar (tab `Pengelola`) atau username & kata sandi (diverifikasi di Apps Script), kelola anggota (aktifkan + beri akses Drive / cabut akses), **moderasi setoran peserta (pratinjau PDF di folder karantina `Setoran Masuk`, klik Setujui untuk memindahkan ke `Koleksi PDF` & menambah ke tab `Koleksi`, atau Tolak dengan catatan revisi sambil membuang file ke Trash)**, tambah/edit/hapus koleksi, audit izin file Drive, dan terbitkan `catalog.json` ke GitHub langsung dari web.
- Tema terang dan gelap (**Kabut Priangan & Basal Gelap**) dengan aksen glassmorphism terukur (2 elemen fokus), tersimpan di `localStorage`.

### Di luar v1.2 (siap ditambah bila dibutuhkan)
- Dokumen publik vs khusus anggota secara terpisah (folder publik + folder anggota) jika sebagian koleksi boleh diunduh bebas.
- Opsi cuplikan 10 halaman pertama untuk pengunjung non-anggota (`link_preview`).
- Pencatatan statistik unduhan/pembaca per dokumen (memerlukan backend ringan seperti Cloudflare Workers atau Supabase jika suatu saat dibutuhkan).
- Custom domain kantor (misalnya `repo.bdkbandung.kemenag.go.id` atau domain satker).
