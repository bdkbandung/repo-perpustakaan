'use strict';

/**
 * Buku Panduan Interaktif (#/panduan) untuk Anggota/Peserta & Pengelola/Pustakawan.
 * Menggunakan RepoUtil bersama dari app.js.
 */
(function (global) {
  const KUNCI_PROGRES = 'repo_panduan_progres_v1';
  const U = () => global.RepoUtil;
  let peran = 'anggota';

  const DATA = {
    anggota: {
      judul: 'Panduan Anggota & Peserta',
      sub: 'Dari cari referensi, daftar sekali klik, baca PDF lengkap, sampai setor karya tulis sendiri tanpa ribet.',
      tldr: [
        'Cari judul & baca abstrak langsung jalan tanpa login.',
        'Mau baca PDF penuh atau upload karya? Login Google dulu di menu Anggota, lalu tunggu pustakawan klik Aktifkan.',
        'Upload karya PDF (maks 12 MB) langsung dari halaman Anggota, status persetujuannya bisa dipantau langsung.'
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
          tips: 'Gunakan akun Google yang aktif dipakai di browser HP atau laptopmu supaya akses baca Google Drive langsung terbuka.',
          aksi: { teks: 'Buka halaman Anggota', href: '#/anggota' }
        },
        {
          id: 'a3', no: '03', waktu: '1 klik',
          judul: 'Baca PDF lengkap & simpan daftar baca',
          isi: 'Begitu statusmu Aktif, buka detail dokumen mana saja lalu tekan Baca dokumen. Pratinjau PDF tampil langsung di dalam halaman. Klik Simpan ke daftar baca kalau ingin menandai rujukan untuk dibuka lagi nanti.',
          tips: 'Kalau pratinjau di dalam kotak terlihat kosong karena setelan cookie browser, klik tautan Buka di Google Drive tepat di bawahnya.',
          aksi: { teks: 'Lihat koleksi', href: '#/jelajah' }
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
          tanya: 'File PDF laporanku di atas 12 MB, ditolak saat unggah. Solusinya?',
          jawab: 'Kompres PDF terlebih dahulu agar turun di bawah 12 MB. Pastikan format akhirnya tetap PDF asli, bukan hasil ganti ekstensi file.'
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
      sub: 'Kelola anggota, approve setoran peserta, tambah koleksi & sorotan tanpa pindah tab Drive, atur kategori, sampai cetak laporan statistik resmi.',
      tldr: [
        'Hampir semua kerja harian (approve anggota, approve setoran, tambah koleksi, pilih sorotan, atur kategori, cetak laporan) selesai di Panel Pengelola.',
        'Tidak perlu copy-paste link Drive manual: pakai Pilih dari folder Koleksi PDF, Upload banyak PDF sekaligus, atau Impor Batch dari Google Form / Google Sheets.',
        'Setiap selesai menambah/mengubah koleksi, memilih Sorotan, atau menyetujui setoran, tekan tombol Terbitkan katalog ke website (sampul halaman 1 & statistik beranda ikut terbarui).'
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
          tips: 'Centang Tampilkan di Sorotan pilihan jika karya tersebut layak tampil di carousel Sorotan Beranda.',
          aksi: { teks: 'Cek tab Setoran', href: '#/pengelola' }
        },
        {
          id: 'p4', no: '04', waktu: '1 menit',
          judul: 'Tambah satuan, Upload banyak PDF, atau Impor Google Form / Sheets',
          isi: 'Di tab Koleksi tersedia 3 cara cepat: (1) Tambah dokumen satuan dengan pemilih folder Koleksi PDF, (2) Upload banyak PDF sekaligus dari komputer (atur Tahun/Jenis/Kategori bawaan sekali, edit judul/penulis per baris, lalu unggah berurutan), dan (3) Impor Google Form / Sheets dengan menempel tautan Google Sheet jawaban Form untuk menarik puluhan karya sekaligus secara anti-duplikat. Untuk menaikkan karya ke carousel Sorotan Beranda, cukup klik tombol Sorotan di baris tabel.',
          tips: 'Pastikan Google Sheet hasil Google Form sudah dibagikan minimal Viewer ke akun perpustakaan. Setelah impor atau edit selesai, klik Terbitkan katalog ke website.',
          aksi: { teks: 'Kelola Koleksi & Impor Batch', href: '#/pengelola' }
        },
        {
          id: 'p5', no: '05', waktu: '15 detik',
          judul: 'Cetak laporan statistik resmi (PDF / CSV)',
          isi: 'Buka tab Laporan di Panel Pengelola. Pilih periode (Tahun ini, Bulan ini, 30 Hari Terakhir, atau rentang tanggal khusus) untuk melihat Total Sesi Kunjungan, Pengunjung Unik, Pembukaan Karya, Unduhan Dokumen, rekap harian, dan daftar karya terpopuler. Klik Cetak / Simpan PDF untuk dokumen laporan resmi siap lampir SKP, atau Unduh CSV untuk diolah di Excel.',
          tips: 'Di tab Pengaturan, jalankan Periksa izin file Drive secara berkala untuk memastikan tidak ada PDF yang tanpa sengaja disetel publik.',
          aksi: { teks: 'Buka tab Laporan', href: '#/pengelola' }
        }
      ],
      skenario: [
        {
          tanya: 'Sudah klik Setujui, Sorotan, atau Simpan ke Sheets, kok di halaman Beranda belum berubah?',
          jawab: 'Data disimpan ke Google Sheets dulu agar halaman publik tetap cepat. Klik tombol Terbitkan katalog ke website di pojok kanan atas Panel Pengelola, lalu tunggu 1 sampai 2 menit hingga GitHub Pages selesai memperbarui.'
        },
        {
          tanya: 'Bagaimana cara memilih karya yang tampil di carousel Sorotan Beranda tanpa buka Sheets?',
          jawab: 'Buka Panel Pengelola > tab Koleksi, lalu klik tombol Sorotan di samping dokumen yang diinginkan (langsung tersimpan). Setelah itu klik Terbitkan katalog ke website.'
        },
        {
          tanya: 'Di mana letak pengaturan sensitif seperti token GitHub atau kata sandi pengelola?',
          jawab: 'Demi keamanan (karena repositori website bersifat publik), token GitHub dan kata sandi pengelola hanya disimpan di Script Properties Google Apps Script melalui menu Repositori di Google Sheets.'
        },
        {
          tanya: 'PDF ukurannya di atas 12 MB, tidak bisa di-upload langsung di web?',
          jawab: 'Upload langsung lewat web dibatasi 12 MB agar tidak kena batas waktu Apps Script. Untuk file besar, unggah langsung ke folder Koleksi PDF di Google Drive, lalu di formulir Tambah Dokumen cukup klik Pilih dari folder Koleksi PDF.'
        }
      ]
    }
  };

  function renderPanduan(K) {
    const { e, bacaJson } = U();
    const s = K.situs;
    const d = DATA[peran];
    const progres = bacaJson(localStorage, KUNCI_PROGRES, {});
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
            <span class="peran-sub">Approve, kelola koleksi, sorotan, kategori, laporan</span>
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
      if (aksi === 'peran') { peran = b.dataset.nilai; return rerender(); }
      if (aksi === 'cek') {
        const { bacaJson, simpanJson } = U();
        const p = bacaJson(localStorage, KUNCI_PROGRES, {});
        const id = b.dataset.id;
        p[id] = !p[id];
        simpanJson(localStorage, KUNCI_PROGRES, p);
        toast(p[id] ? 'Langkah ditandai selesai' : 'Tanda selesai dibatalkan');
        return rerender();
      }
      if (aksi === 'cetak') window.print();
    });
  }

  global.Panduan = { renderPanduan, tanganiAksi };
})(typeof window !== 'undefined' ? window : globalThis);
