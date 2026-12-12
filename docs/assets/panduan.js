'use strict';

/**
 * Buku Panduan Interaktif (#/panduan) untuk Anggota/Peserta & Pengelola/Pustakawan.
 * Gaya playbook modern, ringkas, interaktif (progres checklist + skenario nyata + cetak PDF),
 * selaras sistem desain Kabut Priangan & Basal Gelap.
 */
(function (global) {
  const KUNCI_PROGRES = 'repo_panduan_progres_v1';
  const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let peran = 'anggota';

  function bacaProgres() {
    try { return JSON.parse(localStorage.getItem(KUNCI_PROGRES)) || {}; } catch { return {}; }
  }
  function simpanProgres(obj) {
    localStorage.setItem(KUNCI_PROGRES, JSON.stringify(obj));
  }

  const DATA = {
    anggota: {
      judul: 'Panduan Anggota & Peserta',
      sub: 'Dari cari referensi, daftar sekali klik, baca PDF lengkap, sampai setor karya tulis sendiri tanpa ribet.',
      tldr: [
        'Cari judul & baca abstrak langsung jalan tanpa login.',
        'Mau baca PDF penuh atau upload karya? Login Google dulu di menu Anggota, lalu tunggu pustakawan klik Aktifkan.',
        'Upload karya PDF (maks 12 MB) langsung dari halaman Anggota, status persetujuannya bisa dipantau real-time.'
      ],
      langkah: [
        {
          id: 'a1', no: '01', waktu: '10 detik',
          judul: 'Cari & saring koleksi tanpa login',
          isi: 'Ketik kata kunci di kotak cari Beranda atau buka menu Jelajah. Saring berdasarkan jenis dokumen, kategori topik, atau tahun terbit. Di halaman detail, kamu bisa langsung baca abstrak, salin sitasi format APA, atau simpan ke daftar baca.',
          tips: 'Semua filter tersimpan di alamat URL, jadi hasil pencarianmu bisa langsung dibagikan ke grup WhatsApp kelas.',
          aksi: { teks: 'Coba cari di Jelajah', href: '#/jelajah' }
        },
        {
          id: 'a2', no: '02', waktu: '30 detik',
          judul: 'Daftar anggota pakai akun Google',
          isi: 'Buka menu Anggota lalu klik Login dengan Google. Isi nama lengkap dan unit kerja atau satker kamu, lalu kirim. Setelah itu statusmu menjadi Menunggu sampai pustakawan mengaktifkan akun.',
          tips: 'Gunakan akun Google yang memang aktif dipakai di browser HP atau laptopmu supaya akses baca Google Drive langsung terbuka.',
          aksi: { teks: 'Buka halaman Anggota', href: '#/anggota' }
        },
        {
          id: 'a3', no: '03', waktu: '1 klik',
          judul: 'Baca PDF lengkap & simpan daftar baca',
          isi: 'Begitu statusmu Aktif, buka detail dokumen mana saja lalu tekan Baca dokumen. Pratinjau PDF tampil langsung di dalam halaman. Klik Simpan ke daftar baca kalau ingin menandai rujukan untuk dibuka lagi nanti.',
          tips: 'Kalau pratinjau di dalam kotak terlihat kosong karena setelan cookie browser, klik tautan Buka di Google Drive tepat di bawahnya.',
          aksi: { teks: 'Lihat contoh koleksi', href: '#/jelajah' }
        },
        {
          id: 'a4', no: '04', waktu: '2 menit',
          judul: 'Unggah karya PDF sendiri untuk di-approve',
          isi: 'Di halaman Anggota (status Aktif), klik Unggah karya (PDF). Lengkapi judul, penulis, tahun, jenis, kategori, abstrak, lalu pilih file PDF asli maksimal 12 MB. Pantau statusnya di Riwayat unggahan saya: Menunggu, Disetujui, atau Ditolak (lengkap dengan catatan revisi jika ada).',
          tips: 'Kompres dulu PDF yang ukurannya di atas 12 MB supaya cepat terunggah dan nyaman dibaca di jaringan seluler.',
          aksi: { teks: 'Ke halaman Anggota', href: '#/anggota' }
        }
      ],
      skenario: [
        {
          tanya: 'Sudah diaktifkan pustakawan, tapi pratinjau PDF masih tulisannya "Anda memerlukan akses"?',
          jawab: 'Biasanya browser sedang login lebih dari satu akun Google, dan Google Drive membuka memakai akun bawaan yang berbeda. Klik Buka di Google Drive, lalu ganti akun lewat foto profil di pojok kanan atas Drive ke email yang kamu daftarkan.'
        },
        {
          tanya: 'File PDF laporanku 18 MB, ditolak karena batas 12 MB. Solusinya?',
          jawab: 'Kompres PDF terlebih dahulu (misalnya lewat fitur Save As Reduced Size PDF atau kompresor PDF daring) agar turun di bawah 12 MB. Pastikan format akhirnya tetap PDF asli, bukan hasil ganti ekstensi file.'
        },
        {
          tanya: 'Setoran karyaku ditolak pustakawan, apakah harus bikin akun ulang?',
          jawab: 'Tidak perlu. Baca alasan singkat di kotak Catatan pustakawan pada Riwayat unggahan saya, perbaiki dokumennya, lalu unggah ulang lewat tombol Unggah karya (PDF).'
        },
        {
          tanya: 'Kenapa karyaku sudah berstatus Disetujui, tapi belum muncul di pencarian Beranda?',
          jawab: 'Setelah menyetujui setoran, pustakawan perlu menekan tombol Terbitkan katalog ke website. Begitu diterbitkan, halaman katalog dan sampul halaman pertama PDF otomatis tayang dalam 1 sampai 2 menit.'
        }
      ]
    },
    pengelola: {
      judul: 'Panduan Pengelola & Pustakawan',
      sub: 'Kelola anggota, approve setoran peserta, tambah koleksi tanpa pindah tab Drive, atur kategori, sampai cetak laporan statistik resmi.',
      tldr: [
        'Hampir semua kerja harian (approve anggota, approve setoran, tambah koleksi, atur kategori, cetak laporan) selesai di Panel Pengelola.',
        'Tidak perlu copy-paste link Drive manual: pakai tombol Pilih dari folder Koleksi PDF atau Upload PDF langsung di formulir.',
        'Setiap selesai menambah/mengubah koleksi atau menyetujui setoran, tekan tombol Terbitkan katalog ke website (sampul halaman 1 PDF otomatis terbuat).'
      ],
      langkah: [
        {
          id: 'p1', no: '01', waktu: '10 detik',
          judul: 'Masuk Panel Pengelola',
          isi: 'Buka menu Pengelola lalu klik Login dengan Google memakai email yang terdaftar aktif di tab Pengelola pada Google Sheets (atau masuk dengan username dan kata sandi jika sudah diatur di menu Sheets).',
          tips: 'Untuk menambah pustakawan baru agar bisa login lewat Google, cukup tambahkan email mereka di tab Pengelola pada Google Sheets dengan status Aktif.',
          aksi: { teks: 'Buka Panel Pengelola', href: '#/pengelola' }
        },
        {
          id: 'p2', no: '02', waktu: '1 klik',
          judul: 'Approve pendaftar anggota & beri akses Drive otomatis',
          isi: 'Di tab Anggota, saring status Menunggu. Periksa nama dan unit kerja pendaftar, lalu klik Aktifkan. Sistem otomatis menambahkan email tersebut sebagai viewer pada folder Koleksi PDF di Google Drive. Untuk mencabut akses, cukup klik Cabut akses.',
          tips: 'Anggota hanya mendapat akses ke folder Koleksi PDF, tidak pernah bisa melihat file Spreadsheet database maupun folder karantina Setoran Masuk.',
          aksi: { teks: 'Ke Panel Pengelola', href: '#/pengelola' }
        },
        {
          id: 'p3', no: '03', waktu: '30 detik',
          judul: 'Moderasi setoran peserta (cek PDF lalu Setujui / Tolak)',
          isi: 'Di tab Setoran, klik Periksa PDF di Google Drive untuk mengecek kelengkapan naskah di folder karantina. Jika layak, klik Setujui ke Koleksi: file otomatis pindah ke folder Koleksi PDF, berganti nama sesuai kode dokumen, dan masuk tab Koleksi berstatus Terbit. Jika belum layak, tulis catatan revisi lalu klik Tolak (file sementara otomatis dibuang ke Trash agar hemat kuota Drive).',
          tips: 'Centang Tampilkan di Sorotan pilihan jika karya tersebut layak tampil sebagai unggulan di Beranda.',
          aksi: { teks: 'Cek tab Setoran', href: '#/pengelola' }
        },
        {
          id: 'p4', no: '04', waktu: '1 menit',
          judul: 'Tambah koleksi tanpa pindah tab & atur Kategori',
          isi: 'Di tab Koleksi -> Tambah dokumen, kamu tidak perlu bolak-balik tab Google Drive. Klik Pilih dari folder Koleksi PDF untuk memilih file yang sudah ada di Drive (file yang belum masuk katalog ditandai jelas), atau pakai Upload PDF langsung dari komputer (maks 12 MB). Jika butuh jenis atau kategori baru, tambahkan langsung di tab Kategori.',
          tips: 'Setiap selesai mengedit koleksi atau menyetujui setoran, tekan tombol hijau Terbitkan katalog ke website di bagian atas. Sampul halaman 1 PDF otomatis diambil dan tayang dalam 1 sampai 2 menit.',
          aksi: { teks: 'Kelola Koleksi & Kategori', href: '#/pengelola' }
        },
        {
          id: 'p5', no: '05', waktu: '15 detik',
          judul: 'Cetak laporan statistik resmi (PDF / CSV)',
          isi: 'Buka tab Laporan di Panel Pengelola. Pilih periode (Tahun ini, Bulan ini, 30 Hari Terakhir, atau rentang tanggal khusus) untuk melihat Total Sesi Kunjungan, Pengunjung Unik, Pembukaan Karya, Unduhan Dokumen, rekap harian, dan daftar karya terpopuler. Klik Cetak / Simpan PDF untuk dokumen laporan resmi siap lampir SKP, atau Unduh CSV untuk diolah di Excel.',
          tips: 'Di tab Pengaturan & Izin, jalankan Periksa izin file Drive secara berkala untuk memastikan tidak ada PDF yang tanpa sengaja disetel publik.',
          aksi: { teks: 'Buka tab Laporan', href: '#/pengelola' }
        }
      ],
      skenario: [
        {
          tanya: 'Sudah klik Setujui atau Simpan ke Sheets, kok di halaman Beranda belum berubah?',
          jawab: 'Data baru masuk ke Google Sheets terlebih dahulu agar halaman publik tetap cepat. Klik tombol Terbitkan katalog ke website di pojok kanan atas Panel Pengelola, lalu tunggu 1 sampai 2 menit hingga GitHub Pages selesai memperbarui.'
        },
        {
          tanya: 'Bagaimana kalau mau mengganti atau menghapus jenis dokumen dan kategori?',
          jawab: 'Buka tab Kategori di Panel Pengelola. Kamu bisa tambah, ubah nama, atau hapus Jenis dan Kategori lalu klik Simpan perubahan. Dropdown di formulir Tambah Dokumen dan formulir Unggah Peserta langsung mengikuti daftar terbaru.'
        },
        {
          tanya: 'Di mana letak pengaturan sensitif seperti token GitHub atau kata sandi pengelola?',
          jawab: 'Demi keamanan (karena repositori website bersifat publik), token GitHub dan kata sandi pengelola tidak pernah tampil di website. Kelola lewat menu Repositori di Google Sheets (Simpan token GitHub dan Atur akun pengelola).'
        },
        {
          tanya: 'PDF ukurannya 25 MB, tidak bisa di-upload langsung lewat tombol Upload PDF di web?',
          jawab: 'Upload langsung lewat web dibatasi 12 MB agar tidak kena batas waktu Apps Script. Untuk file besar, unggah langsung ke folder Koleksi PDF di Google Drive, lalu di formulir Tambah Dokumen cukup klik Pilih dari folder Koleksi PDF.'
        }
      ]
    }
  };

  function renderPanduan(K) {
    const s = K.situs;
    const d = DATA[peran];
    const progres = bacaProgres();
    const selesai = d.langkah.filter((x) => progres[x.id]).length;
    const persen = Math.round((selesai / d.langkah.length) * 100);
    document.title = 'Buku Panduan · ' + s.nama_repo;

    return `
      <div class="wadah blok panduan-bungkus">
        <header class="panduan-kepala">
          <div>
            <p class="detail-jenis">Buku Panduan Interaktif · ${e(s.nama_instansi || 'Balai Diklat Keagamaan Bandung')}</p>
            <h1>Cara pakai tanpa ribet</h1>
            <p class="pembuka">Pilih peranmu di bawah. Ikuti alur bernomor dan centang langkah yang sudah dicoba, atau cetak jadi PDF untuk dibagikan ke tim dan peserta.</p>
          </div>
          <div class="aksi non-cetak">
            <button class="tombol" type="button" data-panduan="cetak">Cetak / Simpan PDF</button>
          </div>
        </header>

        <div class="peran-pilihan non-cetak" role="tablist" aria-label="Pilih panduan berdasarkan peran">
          <button type="button" role="tab" aria-selected="${peran === 'anggota'}" data-panduan="peran" data-nilai="anggota">
            <span class="peran-judul">Jalur Anggota &amp; Peserta</span>
            <span class="peran-sub">Cari, daftar, baca PDF, unggah karya</span>
          </button>
          <button type="button" role="tab" aria-selected="${peran === 'pengelola'}" data-panduan="peran" data-nilai="pengelola">
            <span class="peran-judul">Jalur Pengelola &amp; Pustakawan</span>
            <span class="peran-sub">Approve, kelola koleksi, kategori, laporan</span>
          </button>
        </div>

        <section class="panduan-isi" role="tabpanel">
          <div class="panduan-baris-atas">
            <div>
              <h2>${e(d.judul)}</h2>
              <p class="sub">${e(d.sub)}</p>
            </div>
            <div class="progres-kotak non-cetak" aria-live="polite">
              <div class="progres-teks">
                <span>Progres belajar</span>
                <strong>${selesai} / ${d.langkah.length} (${persen}%)</strong>
              </div>
              <div class="progres-rel" aria-hidden="true"><span style="width:${persen}%"></span></div>
            </div>
          </div>

          <section class="tldr-kotak" aria-label="Ringkasan 30 detik">
            <p class="tldr-label">Ringkasan cepat (30 detik)</p>
            <ol class="tldr-daftar">${d.tldr.map((x) => `<li>${e(x)}</li>`).join('')}</ol>
          </section>

          <ol class="langkah-kartu-daftar">
            ${d.langkah.map((it) => {
              const cek = Boolean(progres[it.id]);
              return `
                <li class="langkah-kartu${cek ? ' selesai' : ''}">
                  <div class="langkah-nomor" aria-hidden="true">${e(it.no)}</div>
                  <div class="langkah-badan">
                    <div class="langkah-meta">
                      <h3>${e(it.judul)}</h3>
                      <span class="lencana st-netral">${e(it.waktu)}</span>
                    </div>
                    <p>${e(it.isi)}</p>
                    <p class="langkah-tips"><strong>Tips cepat:</strong> ${e(it.tips)}</p>
                    <div class="aksi non-cetak">
                      <a class="tombol kecil" href="${e(it.aksi.href)}">${e(it.aksi.teks)}</a>
                      <button class="tombol kecil" type="button" data-panduan="cek" data-id="${e(it.id)}" aria-pressed="${cek ? 'true' : 'false'}">${cek ? 'Sudah paham' : 'Tandai paham'}</button>
                    </div>
                  </div>
                </li>`;
            }).join('')}
          </ol>

          <section class="blok-kecil">
            <h2>Kalau kejadian ini, lakukan ini</h2>
            <p class="sub">Jawaban langsung untuk kendala yang paling sering ditemui saat memakai repositori.</p>
            <div class="skenario-daftar">
              ${d.skenario.map((q) => `
                <details class="skenario-item">
                  <summary>${e(q.tanya)}</summary>
                  <p>${e(q.jawab)}</p>
                </details>`).join('')}
            </div>
          </section>
        </section>
      </div>`;
  }

  function tanganiAksi(main, rerender, toast) {
    main.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-panduan]');
      if (!b || b.tagName !== 'BUTTON') return;
      const aksi = b.dataset.panduan;
      if (aksi === 'peran') {
        peran = b.dataset.nilai;
        return rerender();
      }
      if (aksi === 'cek') {
        const p = bacaProgres();
        const id = b.dataset.id;
        p[id] = !p[id];
        simpanProgres(p);
        toast(p[id] ? 'Langkah ditandai selesai' : 'Tanda selesai dibatalkan');
        return rerender();
      }
      if (aksi === 'cetak') {
        window.print();
      }
    });
  }

  global.Panduan = { renderPanduan, tanganiAksi };
})(typeof window !== 'undefined' ? window : globalThis);
