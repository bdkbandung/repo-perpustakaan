# DESIGN.md: Arah Visual Repositori Perpustakaan BDK Bandung

## Identitas dan Suasana
- **Instansi:** Balai Diklat Keagamaan Bandung (Kementerian Agama RI)
- **Tema:** **Kabut Priangan & Basal Gelap** (Priangan Mist & Volcanic Basalt)
- **Arah karakter:** Bukan tema krem-hijau perpustakaan konvensional yang terlalu umum. Menggunakan atmosfer dataran tinggi Priangan (kabut mineral sejuk di tema terang, basal vulkanik gelap di tema gelap) yang memadukan nilai **ekoteologi** Kemenag secara halus lewat garis kontur topografi (peta ketinggian lanskap sebagai metafora kelestarian alam dan lapisan pengetahuan) tanpa klise ikon pohon atau daun di setiap sudut.
- **Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 2`

## Palet Warna (Maksimal 2 warna inti + 1 aksen)
| Peran | Tema Terang (Kabut Priangan) | Tema Gelap (Basal Gelap) | Tujuan |
|---|---|---|---|
| Latar utama (`--kertas`) | `#E9EFEC` | `#091312` | Kanvas mineral sejuk, tidak putih steril dan tidak krem klise |
| Permukaan (`--permukaan`) | `#F7FAF8` | `#11201E` | Lapisan konten dan daftar |
| Permukaan kaca (`--kaca`) | `rgba(247, 250, 248, 0.72)` | `rgba(17, 32, 30, 0.72)` | Aksen glassmorphism terukur |
| Tinta utama (`--tinta`) | `#0F201E` | `#E6F1EE` | Kontras tinggi untuk teks panjang |
| Tinta redup (`--redup`) | `#3C504C` | `#9AB3AC` | Metadata dan catatan (tetap >= 4.5:1) |
| Warna inti (`--inti`) | `#0E5A4F` (Hijau Lumut-Teal) | `#5AD4B8` | Aksi utama dan tautan, selaras dengan logo Kemenag |
| Teks di atas inti (`--di-inti`) | `#FFFFFF` | `#061815` | Kontras >= 7:1 |
| Aksen tunggal (`--aksen`) | `#8A5706` (Kunyit-Emas) | `#E2B24E` | Dipakai hemat di garis penanda Sorotan dan kontur aksen, selaras emas logo Kemenag |
| Batas kontrol (`--garis-kuat`) | `#6F807B` | `#698079` | Batas input/tombol memenuhi kontras non-teks >= 3:1 |

## Aturan Glassmorphism (Kepatuhan R-10)
Efek `backdrop-filter: blur(18px) saturate(145%)` dipakai sebagai **aksen fungsional pada tepat 2 elemen fokus** saja, tidak disebar ke seluruh kartu, modal, atau sidebar:
1. **Bilah navigasi mengambang (`.kepala`):** menempel di atas layar saat halaman digulir, membiarkan kontur topografi dan konten di belakangnya berpendar lembut tanpa mengganggu keterbacaan.
2. **Konsol pencarian utama di beranda (`.cari-kaca`):** memusatkan perhatian pengunjung ke kotak pencarian di atas kanvas topografi Priangan.

## Tipografi
- **Judul (`--serif`):** `Fraunces` (dimuat non-blocking dengan `font-display: swap`), fallback `"Iowan Old Style", Georgia, serif`. Memberi bobot editorial khas arsip tanpa terasa kaku.
- **Teks isi & antarmuka (`--sans`):** `Plus Jakarta Sans` (karya desainer huruf Indonesia, Tokotype), fallback `system-ui, -apple-system, "Segoe UI", sans-serif`. Sangat terbaca untuk katalog berbahasa Indonesia.

## Motif Identitas
- **Garis kontur topografi Priangan:** pola garis elevasi tipis (SVG inline data-URI) yang muncul di latar kanvas beranda (memberi kedalaman di balik konsol kaca) dan aksen sudut sampul dokumen A4.
- **Sampul dokumen proporsi A4 (`210/297`):** menampilkan pratinjau halaman pertama PDF asli (dari `docs/sampul/<ID>.*` yang diekstrak otomatis saat terbit) dengan bingkai punggung jilid tipis; jika sampul gambar belum tersedia atau gagal muat, jatuh otomatis ke tiga nada mineral bumi (`#0E5A4F`, `#1D4B5A`, `#5B4428` di terang; `#14463E`, `#1A3B47`, `#4A3722` di gelap).

## Ritme Komposisi (RHYTHM 2)
Setiap bagian di beranda memiliki fokus tunggal yang lega dan struktur berbeda sesuai fungsi kontennya:
1. **Hero fokus tunggal (1 kolom lega):** judul, pengantar singkat, **konsol pencarian kaca** (`.cari-kaca`) sebagai titik fokus utama di atas lipatan layar, diikuti **pita analitik nyata** (Dokumen terbit, Sesi kunjungan, Pembukaan karya, Unduhan dokumen) yang bersumber dari `catalog.json`.
2. **Carousel Sorotan Pilihan:** bagian terpisah dengan ruang napas luas yang menampilkan sampul A4 karya sorotan secara interaktif (tombol Sebelumnya/Berikutnya, penghitung posisi, tab titik, panah papan ketik, dan gulir sentuh).
3. **Indeks jenis koleksi (ledger horizontal):** baris indeks tipografi dengan angka tabular, bukan sekadar kumpulan pil.
4. **Baru diterbitkan (indeks katalog 2 kolom):** judul bagian menempel di kiri, daftar arsip berbaris rapi dengan kolom tahun di kanan.
5. **Panel keanggotaan:** blok gelap mineral dengan kontras tinggi dan alur singkat pendaftaran.
6. **Kaki halaman:** logo Kemenag (180x161 px optimal), Balai Diklat Keagamaan Bandung, Jl. Soekarno Hatta No. 716 Kota Bandung, kredit pengembang, dan tanggal pembaruan katalog.
