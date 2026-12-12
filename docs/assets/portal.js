'use strict';

/**
 * Portal Anggota (Masuk dengan Google, unggah PDF mandiri, daftar baca)
 * dan Panel Pengelola (persetujuan anggota, moderasi setoran, kelola koleksi).
 */
(function (global) {
  const KUNCI_MARKAH = 'repo_markah_v1';
  const KUNCI_ANGGOTA = 'repo_sesi_anggota_v1';
  const KUNCI_ADMIN = 'repo_sesi_admin_v1';
  const KUNCI_VID = 'repo_vid_v1';
  const MAKS_PDF_BYTE = 12 * 1024 * 1024;

  const OPSI_BAWAAN = {
    jenis: ['Laporan Aktualisasi', 'Aksi Perubahan', 'Karya Tulis Ilmiah', 'Modul dan Bahan Ajar'],
    kategori: ['Ekoteologi', 'Moderasi Beragama', 'Pendidikan Agama', 'Pengembangan SDM', 'Tata Kelola dan Layanan']
  };

  const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function bacaJson(storage, kunci, bawaan) {
    try { return JSON.parse(storage.getItem(kunci)) ?? bawaan; } catch { return bawaan; }
  }

  function ambilMarkah() { return bacaJson(localStorage, KUNCI_MARKAH, []); }
  function simpanMarkah(daftar) { localStorage.setItem(KUNCI_MARKAH, JSON.stringify([...new Set(daftar)])); }
  function adaDiMarkah(id) { return ambilMarkah().includes(id); }
  function toggleMarkah(id) {
    const d = ambilMarkah();
    const ada = d.includes(id);
    simpanMarkah(ada ? d.filter((x) => x !== id) : [id, ...d]);
    return !ada;
  }

  function ambilSesiAnggota() { return bacaJson(sessionStorage, KUNCI_ANGGOTA, null); }
  function simpanSesiAnggota(v) { v ? sessionStorage.setItem(KUNCI_ANGGOTA, JSON.stringify(v)) : sessionStorage.removeItem(KUNCI_ANGGOTA); }
  function ambilSesiAdmin() { return bacaJson(sessionStorage, KUNCI_ADMIN, null); }
  function simpanSesiAdmin(v) { v ? sessionStorage.setItem(KUNCI_ADMIN, JSON.stringify(v)) : sessionStorage.removeItem(KUNCI_ADMIN); }

  let gisPromise = null;
  function muatGis() {
    if (window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve(window.google);
    if (!gisPromise) {
      gisPromise = new Promise((ok, gagal) => {
        const sc = document.createElement('script');
        sc.src = 'https://accounts.google.com/gsi/client';
        sc.async = true;
        sc.onload = () => ok(window.google);
        sc.onerror = () => { gisPromise = null; gagal(new Error('Gagal memuat layanan Masuk dengan Google.')); };
        document.head.appendChild(sc);
      });
    }
    return gisPromise;
  }

  async function kirimApi(url, aksi, muatan = {}) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ aksi, ...muatan }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.pesan || 'Permintaan gagal diproses.');
    return data;
  }

  function bacaFileBase64(file) {
    return new Promise((ok, gagal) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result || '').split(',')[1] || '');
      r.onerror = () => gagal(new Error('Gagal membaca file PDF dari perangkat.'));
      r.readAsDataURL(file);
    });
  }

  // ---------- Simulasi lokal (hanya saat api_url kosong & catalog.contoh === true) ----------
  let sim = null;
  function pastikanSim(K) {
    if (sim) return sim;
    sim = {
      anggota: [
        { email: 'pendaftar.contoh@gmail.com', nama: '[Contoh Pendaftar 1]', unit: 'Bidang Pelatihan Teknis', status: 'Menunggu', akses_drive: '', tgl_daftar: '2026-12-11', catatan: 'Daftar lewat web' },
        { email: 'anggota.contoh@gmail.com', nama: '[Contoh Anggota Aktif]', unit: 'Subbagian Tata Usaha', status: 'Aktif', akses_drive: 'Ya', tgl_daftar: '2026-12-05', catatan: '' },
      ],
      setoran: [
        { id_setoran: 'STR-2026-0001', tgl_setor: '2026-12-12', email: 'anggota.contoh@gmail.com', nama_penyetor: '[Contoh Anggota Aktif]', judul: '[Contoh Setoran] Panduan Hijau Lingkungan Kerja BDK Bandung', penulis: '[Contoh Anggota Aktif]', tahun: 2026, jenis: 'Laporan Aktualisasi', kategori: 'Ekoteologi', kata_kunci: 'ekoteologi; kantor hijau', abstrak: 'Contoh kiriman peserta yang menunggu persetujuan pustakawan.', file_id: '', nama_file: 'contoh-setoran.pdf', status: 'Menunggu', catatan_admin: '', id_koleksi: '' }
      ],
      koleksi: K.koleksi.map((x) => ({
        id: x.id, status: 'Terbit', judul: x.judul, penulis: x.penulis.join('; '),
        tahun: x.tahun || '', jenis: x.jenis, kategori: x.kategori,
        kata_kunci: x.kata_kunci.join('; '), abstrak: x.abstrak,
        link_file: x.file, sorotan: !!x.sorotan, tgl: x.tgl || ''
      })),
      opsi: OPSI_BAWAAN
    };
    return sim;
  }

  const labelStatus = (st) => {
    const kelas = {
      Aktif: 'st-aktif', Terbit: 'st-aktif', Disetujui: 'st-aktif',
      Menunggu: 'st-tunggu', Draft: 'st-tunggu',
      Nonaktif: 'st-mati', Ditolak: 'st-mati', 'Belum terdaftar': 'st-netral'
    }[st] || 'st-netral';
    return `<span class="lencana ${kelas}">${e(st)}</span>`;
  };

  function ambilVisitorId() {
    let v = localStorage.getItem(KUNCI_VID);
    if (!v) {
      v = (crypto && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : String(Math.random()).slice(2) + Date.now()).slice(0, 16);
      localStorage.setItem(KUNCI_VID, v);
    }
    return v;
  }

  function catatAktivitas(K, tipe, docId = '') {
    if (!K || !K.situs || !K.situs.api_url || K.contoh) return;
    if (tipe === 'sesi') {
      if (sessionStorage.getItem('repo_sesi_log_v1')) return;
      sessionStorage.setItem('repo_sesi_log_v1', '1');
    } else if (tipe === 'buka' && docId) {
      const s = bacaJson(sessionStorage, 'repo_buka_log_v1', {});
      if (s[docId]) return;
      s[docId] = 1;
      sessionStorage.setItem('repo_buka_log_v1', JSON.stringify(s));
    }
    fetch(K.situs.api_url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ aksi: 'catat_aktivitas', tipe, visitor: ambilVisitorId(), doc_id: docId }),
      keepalive: true,
    }).catch(() => {});
  }

  function angkaID(n) {
    return Number(n || 0).toLocaleString('id-ID');
  }

  function formatUkuran(bytes) {
    if (!bytes) return '';
    return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  function unduhCsvLaporan(lap) {
    const baris = [['Tanggal', 'Sesi Kunjungan', 'Pengunjung Unik', 'Pembukaan Karya', 'Unduhan Dokumen']];
    (lap.harian || []).forEach((h) => baris.push([h.tanggal, h.sesi, h.pengunjung_unik, h.pembukaan, h.unduhan]));
    const csv = baris.map((r) => r.join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `Laporan-Statistik-BDK-Bandung-${lap.dari}-${lap.sampai}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- State portal ----------
  let dataSetoranSaya = null;
  let sedangMuatSetoran = false;
  let bukaFormUnggah = false;

  let dataAdmin = null;
  let sedangMuatAdmin = false;
  let tabAdmin = 'anggota';
  let filterAnggota = 'Semua';
  let filterSetoran = 'Menunggu';
  let cariKoleksiAdmin = '';
  let editDok = null;
  let daftarFileDrive = null;
  let bukaPemilihDrive = false;
  let draftKategori = null;
  let dataLaporan = null;
  let sedangMuatLaporan = false;
  let filterLaporan = { periode: 'tahun_ini', dari: '', sampai: '', hanyaAktif: false };
  let hasilIzin = null;
  let konfirmHapus = '';

  // ---------- Halaman Anggota (#/anggota) ----------
  function renderAnggota(K, barisFn) {
    const s = K.situs;
    const sesi = ambilSesiAnggota();
    const apiSiap = Boolean(s.api_url && s.google_client_id);
    const bolehSim = Boolean(!apiSiap && K.contoh);
    const markahItem = ambilMarkah().map((id) => K.koleksi.find((x) => x.id === id)).filter(Boolean);
    document.title = 'Anggota · ' + s.nama_repo;

    let blokMasuk = '';
    let blokUnggah = '';

    if (!sesi) {
      blokMasuk = `
        <section class="panel-portal">
          <h2>Masuk sebagai anggota</h2>
          <p class="sub">Gunakan akun Google untuk mendaftar, mengecek status aktif, dan mengunggah karya tulis atau laporan.</p>
          ${apiSiap
            ? `<div id="gsi-anggota" class="wadah-gsi"></div><p class="catatan" id="pesan-anggota" aria-live="polite"></p>`
            : `<div class="info-kotak">
                 <p><strong>Masuk dengan Google belum dihubungkan.</strong> ${s.link_daftar
                   ? `Sementara ini pendaftaran dibuka lewat <a href="${e(s.link_daftar)}" target="_blank" rel="noopener">formulir pendaftaran anggota</a>.`
                   : 'Admin perlu mengisi <code>api_url</code> dan <code>google_client_id</code> di Google Sheets.'}</p>
                 ${bolehSim ? `<div class="aksi"><button class="tombol utama" type="button" data-portal="sim-anggota">Coba simulasi anggota (mode contoh)</button></div>` : ''}
               </div>`}
        </section>`;
    } else {
      const a = sesi.anggota;
      const aksiStatus = a.status === 'Belum terdaftar' || a.status === 'Ditolak'
        ? `<form class="form-portal" data-portal="daftar-anggota">
             <h3>${a.status === 'Ditolak' ? 'Ajukan ulang keanggotaan' : 'Lengkapi pendaftaran anggota'}</h3>
             <div class="medan"><label for="a-nama">Nama lengkap</label>
               <input id="a-nama" name="nama" required maxlength="120" value="${e(a.nama || '')}"></div>
             <div class="medan"><label for="a-unit">Unit kerja / Satker / Instansi</label>
               <input id="a-unit" name="unit" required maxlength="160" value="${e(a.unit || '')}" placeholder="Contoh: BDK Bandung atau MAN 1 Kota Bandung"></div>
             <button class="tombol utama" type="submit">Kirim pendaftaran</button>
             <p class="catatan" id="pesan-anggota" aria-live="polite"></p>
           </form>`
        : a.status === 'Menunggu'
          ? `<div class="info-kotak"><p>Pendaftaran Anda atas nama <strong>${e(a.nama)}</strong> (${e(a.unit)}) sedang menunggu persetujuan pustakawan. Setelah diaktifkan, Anda dapat membaca PDF lengkap dan mengunggah karya.</p></div>`
          : a.status === 'Aktif'
            ? `<div class="info-kotak"><p>Akun Google Anda aktif untuk membaca PDF lengkap di Google Drive dan mengunggah karya ke antrean persetujuan pustakawan.</p>
               <div class="aksi">
                 <button class="tombol utama" type="button" data-portal="toggle-unggah">${bukaFormUnggah ? 'Tutup formulir unggah' : 'Unggah karya (PDF)'}</button>
                 <a class="tombol" href="#/jelajah">Jelajahi koleksi</a>
               </div></div>`
            : `<div class="info-kotak"><p>Keanggotaan akun ini sedang nonaktif. Hubungi pustakawan ${e(s.nama_instansi || 'Balai Diklat Keagamaan Bandung')} untuk informasi lebih lanjut.</p></div>`;

      blokMasuk = `
        <section class="panel-portal">
          ${sesi.simulasi ? '<p class="catatan-sim">Mode contoh lokal. Status ini hanya simulasi di browser Anda.</p>' : ''}
          <div class="portal-kepala">
            <div>
              <p class="detail-jenis">Profil anggota</p>
              <h2>${e(a.nama || a.email)}</h2>
              <p class="sub">${e(a.email)}${a.unit ? ' · ' + e(a.unit) : ''}</p>
            </div>
            <div class="portal-status">
              ${labelStatus(a.status)}
              <button class="tombol" type="button" data-portal="keluar-anggota">Keluar</button>
            </div>
          </div>
          ${a.adalah_pengelola ? `<p class="catatan">Akun ini terdaftar sebagai pengelola. <a href="#/pengelola">Buka Panel Pengelola</a></p>` : ''}
          ${aksiStatus}
        </section>`;

      if (a.status === 'Aktif') {
        const opsi = (dataSetoranSaya && dataSetoranSaya.opsi) || OPSI_BAWAAN;
        const daftarSaya = (dataSetoranSaya && dataSetoranSaya.setoran) || [];
        blokUnggah = `
          ${bukaFormUnggah ? `<section class="panel-portal blok-kecil">
            <h2>Unggah karya baru</h2>
            <p class="sub">Dokumen yang diunggah akan diperiksa pustakawan terlebih dahulu sebelum tampil di katalog. Format PDF maksimal 12 MB.</p>
            <form class="form-portal" data-portal="unggah-setoran">
              <div class="grid-form">
                <div class="medan penuh"><label for="u-judul">Judul dokumen</label>
                  <input id="u-judul" name="judul" required maxlength="240" placeholder="Judul lengkap laporan atau karya tulis"></div>
                <div class="medan"><label for="u-penulis">Penulis (pisahkan dengan ; jika lebih dari satu)</label>
                  <input id="u-penulis" name="penulis" required maxlength="200" value="${e(a.nama || '')}"></div>
                <div class="medan"><label for="u-tahun">Tahun terbit</label>
                  <input id="u-tahun" name="tahun" type="number" min="1900" max="2100" required value="${new Date().getFullYear()}"></div>
                <div class="medan"><label for="u-jenis">Jenis dokumen</label>
                  <select id="u-jenis" name="jenis" required><option value="">Pilih jenis</option>
                  ${opsi.jenis.map((o) => `<option>${e(o)}</option>`).join('')}</select></div>
                <div class="medan"><label for="u-kat">Kategori</label>
                  <select id="u-kat" name="kategori"><option value="">Pilih kategori</option>
                  ${opsi.kategori.map((o) => `<option>${e(o)}</option>`).join('')}</select></div>
                <div class="medan penuh"><label for="u-kunci">Kata kunci (pisahkan dengan ;)</label>
                  <input id="u-kunci" name="kata_kunci" maxlength="200" placeholder="Contoh: ekoteologi; madrasah; layanan"></div>
                <div class="medan penuh"><label for="u-abstrak">Abstrak atau ringkasan</label>
                  <textarea id="u-abstrak" name="abstrak" rows="4" maxlength="3000" placeholder="Ringkasan singkat 1 sampai 2 paragraf"></textarea></div>
                <div class="medan penuh"><label for="u-file">File PDF (maksimal 12 MB)</label>
                  <input id="u-file" name="pdf" type="file" accept="application/pdf,.pdf" required></div>
              </div>
              <div class="aksi">
                <button class="tombol utama" type="submit">Kirim untuk persetujuan</button>
                <button class="tombol" type="button" data-portal="toggle-unggah">Batal</button>
              </div>
              <p class="catatan" id="pesan-unggah" aria-live="polite"></p>
            </form>
          </section>` : ''}
          <section class="blok-kecil">
            <h2>Riwayat unggahan saya (${daftarSaya.length})</h2>
            ${sedangMuatSetoran && !dataSetoranSaya
              ? '<p class="catatan" role="status">Memuat riwayat unggahan...</p>'
              : daftarSaya.length
                ? `<ol class="daftar-setoran">${daftarSaya.map((x) => `
                    <li class="kartu-setoran">
                      <div class="setoran-kepala">
                        <div>
                          <strong>${e(x.judul)}</strong>
                          <p class="catatan">${e(x.id_setoran)} · ${e(x.jenis)} · ${e(x.tahun || 't.t.')} · ${e(x.tgl_setor)}</p>
                        </div>
                        ${labelStatus(x.status)}
                      </div>
                      ${x.status === 'Disetujui' && x.id_koleksi ? `<p class="catatan">Disetujui sebagai kode <strong>${e(x.id_koleksi)}</strong>. Akan tampil di katalog setelah pustakawan menekan Terbitkan.</p>` : ''}
                      ${x.status === 'Ditolak' && x.catatan_admin ? `<p class="catatan-tolak">Catatan pustakawan: ${e(x.catatan_admin)}</p>` : ''}
                    </li>`).join('')}</ol>`
                : '<div class="kosong"><p>Belum ada karya yang diunggah. Tekan tombol <strong>Unggah karya (PDF)</strong> di atas untuk menyetor laporan atau karya tulis Anda.</p></div>'}
          </section>`;
      }
    }

    return `
      <div class="wadah blok portal-tata">
        <div class="portal-utama">
          <h1>Anggota perpustakaan</h1>
          <p class="pembuka">Judul, penulis, dan abstrak terbuka untuk siapa saja. File PDF lengkap dan fitur unggah karya khusus anggota aktif ${e(s.nama_instansi || 'Balai Diklat Keagamaan Bandung')}.</p>
          ${blokMasuk}
          ${blokUnggah}
          <section class="blok-kecil">
            <h2>Daftar baca tersimpan (${markahItem.length})</h2>
            ${markahItem.length
              ? `<ol class="daftar">${markahItem.map((it) => `
                  <li class="baris-markah">
                    ${barisFn(it).replace(/^<li>|<\/li>$/g, '')}
                    <button class="tombol kecil" type="button" data-portal="hapus-markah" data-id="${e(it.id)}" aria-label="Hapus ${e(it.judul)} dari daftar baca">Hapus</button>
                  </li>`).join('')}</ol>`
              : `<div class="kosong"><p>Belum ada dokumen yang disimpan. Buka halaman detail dokumen lalu tekan tombol <strong>Simpan ke daftar baca</strong>.</p></div>`}
          </section>
        </div>
        <aside class="portal-samping">
          <h2>Alur anggota &amp; setor karya</h2>
          <ol class="langkah">
            <li>Masuk dengan akun Google dan kirim data pendaftaran.</li>
            <li>Pustakawan mengaktifkan akun dan memberi akses baca Google Drive.</li>
            <li>Anggota aktif dapat membaca PDF penuh dan mengunggah karya PDF sendiri (maks 12 MB).</li>
            <li>Pustakawan memeriksa setoran lalu menyetujui untuk diterbitkan di katalog.</li>
          </ol>
          <h2>Kendala umum</h2>
          <dl class="kendala">
            <dt>Muncul "Anda memerlukan akses"</dt>
            <dd>Akun belum aktif, atau browser sedang masuk ke akun Google lain. Ganti akun di pojok kanan atas Google Drive.</dd>
            <dt>File PDF terlalu besar (&gt; 12 MB)</dt>
            <dd>Kompres ukuran PDF terlebih dahulu sebelum diunggah agar cepat dimuat pembaca di jaringan kantor maupun ponsel.</dd>
            <dt>Kotak pratinjau kosong</dt>
            <dd>Sebagian browser memblokir cookie pihak ketiga. Pakai tautan "Buka di Google Drive" di bawah pratinjau.</dd>
          </dl>
          <h2>Alamat perpustakaan</h2>
          <p class="catatan">${e(s.nama_instansi || 'Balai Diklat Keagamaan Bandung')}<br>${e(s.alamat || 'Jl. Soekarno Hatta No. 716 Kota Bandung')}</p>
          ${s.email_kontak ? `<p class="catatan">Email: <a href="mailto:${e(s.email_kontak)}">${e(s.email_kontak)}</a></p>` : ''}
        </aside>
      </div>`;
  }

  // ---------- Halaman Pengelola (#/pengelola) ----------
  function renderPengelola(K) {
    const s = K.situs;
    const sesi = ambilSesiAdmin();
    const apiSiap = Boolean(s.api_url);
    const gisSiap = Boolean(s.api_url && s.google_client_id);
    const bolehSim = Boolean(!apiSiap && K.contoh);
    document.title = 'Panel Pengelola · ' + s.nama_repo;

    if (!sesi) {
      return `
        <div class="wadah sempit blok">
          <h1>Panel Pengelola</h1>
          <p class="pembuka">Kelola persetujuan anggota, moderasi unggahan peserta, katalog dokumen, dan penerbitan website ${e(s.nama_instansi || 'Balai Diklat Keagamaan Bandung')}.</p>
          <section class="panel-portal">
            ${gisSiap ? `<h2>Masuk dengan akun Google pengelola</h2>
              <p class="sub">Khusus email yang terdaftar aktif di tab Pengelola pada Google Sheets.</p>
              <div id="gsi-pengelola" class="wadah-gsi"></div>
              <hr class="pemisah">` : ''}
            <h2>Masuk dengan username dan kata sandi</h2>
            ${apiSiap
              ? `<form class="form-portal" data-portal="masuk-pengelola">
                   <div class="medan"><label for="p-user">Username</label>
                     <input id="p-user" name="username" required autocomplete="username"></div>
                   <div class="medan"><label for="p-pass">Kata sandi</label>
                     <input id="p-pass" name="password" type="password" required autocomplete="current-password"></div>
                   <button class="tombol utama" type="submit">Masuk pengelola</button>
                   <p class="catatan" id="pesan-pengelola" aria-live="polite"></p>
                 </form>`
              : `<div class="info-kotak">
                   <p><strong>Server Apps Script belum dihubungkan.</strong> Isi <code>api_url</code> di tab Pengaturan Google Sheets lalu terbitkan katalog agar login pengelola terhubung ke data asli.</p>
                   ${bolehSim ? `<div class="aksi"><button class="tombol utama" type="button" data-portal="sim-pengelola">Buka pratinjau panel pengelola (mode contoh)</button></div>` : ''}
                 </div>`}
          </section>
        </div>`;
    }

    if (!dataAdmin) {
      return `<div class="wadah blok"><div class="status-muat" role="status">Memuat data pengelola...</div></div>`;
    }

    const daftarSetoran = dataAdmin.setoran || [];
    const menungguAng = dataAdmin.anggota.filter((x) => x.status === 'Menunggu').length;
    const menungguStr = daftarSetoran.filter((x) => x.status === 'Menunggu').length;
    const totalTerbit = dataAdmin.koleksi.filter((x) => x.status === 'Terbit').length;
    const totalDraft = dataAdmin.koleksi.length - totalTerbit;

    let isiTab = '';
    if (tabAdmin === 'anggota') {
      const daftar = dataAdmin.anggota.filter((x) => filterAnggota === 'Semua' || x.status === filterAnggota);
      isiTab = `
        <div class="baris-alat">
          <div class="medan-inline">
            <label for="f-st-ang">Tampilkan status</label>
            <select id="f-st-ang" data-portal="filter-anggota">
              ${['Semua', 'Menunggu', 'Aktif', 'Nonaktif', 'Ditolak'].map((o) =>
                `<option${filterAnggota === o ? ' selected' : ''}>${o}</option>`).join('')}
            </select>
          </div>
          <p class="catatan">${daftar.length} dari ${dataAdmin.anggota.length} anggota</p>
        </div>
        ${daftar.length
          ? `<div class="tabel-gulir"><table class="tabel">
              <thead><tr><th>Anggota</th><th>Unit kerja</th><th>Status &amp; Drive</th><th>Tindakan</th></tr></thead>
              <tbody>${daftar.map((a) => `
                <tr>
                  <td><strong>${e(a.nama || '-')}</strong><br><span class="catatan">${e(a.email)}</span></td>
                  <td>${e(a.unit || '-')}</td>
                  <td>${labelStatus(a.status)}<br><span class="catatan">Drive: ${e(a.akses_drive || 'Belum')}${a.catatan ? ' · ' + e(a.catatan) : ''}</span></td>
                  <td class="sel-aksi">
                    ${a.status !== 'Aktif' ? `<button class="tombol utama kecil" type="button" data-portal="set-anggota" data-email="${e(a.email)}" data-status="Aktif">Aktifkan</button>` : ''}
                    ${a.status === 'Aktif' ? `<button class="tombol kecil" type="button" data-portal="set-anggota" data-email="${e(a.email)}" data-status="Nonaktif">Cabut akses</button>` : ''}
                    ${a.status === 'Menunggu' ? `<button class="tombol kecil" type="button" data-portal="set-anggota" data-email="${e(a.email)}" data-status="Ditolak">Tolak</button>` : ''}
                  </td>
                </tr>`).join('')}</tbody>
            </table></div>`
          : `<div class="kosong"><p>Tidak ada anggota pada status ${e(filterAnggota)}.</p></div>`}`;
    } else if (tabAdmin === 'setoran') {
      const daftar = daftarSetoran.filter((x) => filterSetoran === 'Semua' || x.status === filterSetoran);
      isiTab = `
        <div class="baris-alat">
          <div class="medan-inline">
            <label for="f-st-str">Tampilkan status setoran</label>
            <select id="f-st-str" data-portal="filter-setoran">
              ${['Menunggu', 'Semua', 'Disetujui', 'Ditolak'].map((o) =>
                `<option${filterSetoran === o ? ' selected' : ''}>${o}</option>`).join('')}
            </select>
          </div>
          <p class="catatan">${daftar.length} dari ${daftarSetoran.length} setoran</p>
        </div>
        ${daftar.length
          ? `<ol class="daftar-setoran">${daftar.map((x) => `
              <li class="kartu-setoran">
                <div class="setoran-kepala">
                  <div>
                    <strong>${e(x.judul)}</strong>
                    <p class="catatan">${e(x.id_setoran)} · Penyetor: ${e(x.nama_penyetor)} (${e(x.email)}) · ${e(x.tgl_setor)}</p>
                    <p class="catatan">Penulis: ${e(x.penulis || '-')} · ${e(x.jenis || '-')}${x.kategori ? ' · ' + e(x.kategori) : ''} · ${e(x.tahun || 't.t.')}</p>
                  </div>
                  ${labelStatus(x.status)}
                </div>
                ${x.abstrak ? `<p class="setoran-abstrak">${e(x.abstrak)}</p>` : ''}
                ${x.file_id ? `<p class="catatan"><a href="https://drive.google.com/file/d/${encodeURIComponent(x.file_id)}/view" target="_blank" rel="noopener">Periksa PDF di Google Drive (${e(x.nama_file || 'dokumen.pdf')})</a></p>` : ''}
                ${x.status === 'Menunggu'
                  ? `<form class="form-moderasi" data-portal="proses-setoran" data-id="${e(x.id_setoran)}">
                       <div class="medan"><label for="cat-${e(x.id_setoran)}">Catatan (opsional, tampil ke peserta bila ditolak)</label>
                         <input id="cat-${e(x.id_setoran)}" name="catatan" maxlength="300" placeholder="Contoh: Halaman pengesahan belum lengkap"></div>
                       <label class="cek-baris"><input type="checkbox" name="sorotan"> Tampilkan di Sorotan pilihan beranda</label>
                       <div class="aksi">
                         <button class="tombol utama kecil" type="submit" data-keputusan="Setujui">Setujui ke Koleksi</button>
                         <button class="tombol kecil" type="submit" data-keputusan="Tolak">Tolak &amp; hapus file</button>
                       </div>
                     </form>`
                  : `<p class="catatan">${x.id_koleksi ? `Masuk koleksi sebagai <strong>${e(x.id_koleksi)}</strong>.` : ''} ${x.catatan_admin ? `Catatan: ${e(x.catatan_admin)}` : ''}</p>`}
              </li>`).join('')}</ol>`
          : `<div class="kosong"><p>Tidak ada setoran pada status ${e(filterSetoran)}.</p></div>`}`;
    } else if (tabAdmin === 'koleksi') {
      const q = cariKoleksiAdmin.trim().toLowerCase();
      const daftar = dataAdmin.koleksi.filter((d) => !q ||
        `${d.id} ${d.judul} ${d.penulis} ${d.jenis} ${d.kategori}`.toLowerCase().includes(q));
      const d = editDok;
      isiTab = `
        <div class="baris-alat">
          <div class="medan-inline lebar">
            <label for="cari-kol-admin">Cari koleksi</label>
            <input id="cari-kol-admin" type="search" value="${e(cariKoleksiAdmin)}" data-portal="cari-koleksi" placeholder="Kode, judul, penulis">
          </div>
          <button class="tombol utama" type="button" data-portal="tambah-dok">${d ? 'Tutup formulir' : 'Tambah dokumen'}</button>
        </div>
        ${d ? `<form class="form-portal panel-form" data-portal="simpan-dok">
          <h3>${d.id ? 'Ubah dokumen ' + e(d.id) : 'Tambah dokumen baru'}</h3>
          <input type="hidden" name="id" value="${e(d.id || '')}">
          <div class="grid-form">
            <div class="medan penuh"><label for="d-judul">Judul dokumen</label>
              <input id="d-judul" name="judul" required value="${e(d.judul || '')}"></div>
            <div class="medan"><label for="d-penulis">Penulis (pisahkan dengan ; jika lebih dari satu)</label>
              <input id="d-penulis" name="penulis" value="${e(d.penulis || '')}"></div>
            <div class="medan"><label for="d-tahun">Tahun terbit</label>
              <input id="d-tahun" name="tahun" type="number" min="1900" max="2100" value="${e(d.tahun || new Date().getFullYear())}"></div>
            <div class="medan"><label for="d-jenis">Jenis</label>
              <select id="d-jenis" name="jenis"><option value="">Pilih jenis</option>
              ${(dataAdmin.opsi.jenis || []).map((o) => `<option${d.jenis === o ? ' selected' : ''}>${e(o)}</option>`).join('')}</select></div>
            <div class="medan"><label for="d-kat">Kategori</label>
              <select id="d-kat" name="kategori"><option value="">Pilih kategori</option>
              ${(dataAdmin.opsi.kategori || []).map((o) => `<option${d.kategori === o ? ' selected' : ''}>${e(o)}</option>`).join('')}</select></div>
            <div class="medan"><label for="d-status">Status</label>
              <select id="d-status" name="status">
                <option value="Draft"${d.status !== 'Terbit' ? ' selected' : ''}>Draft (belum tampil di web)</option>
                <option value="Terbit"${d.status === 'Terbit' ? ' selected' : ''}>Terbit</option>
              </select></div>
            <div class="medan"><label for="d-kunci">Kata kunci (pisahkan dengan ;)</label>
              <input id="d-kunci" name="kata_kunci" value="${e(d.kata_kunci || '')}"></div>
            <div class="medan penuh">
              <label for="d-file">File PDF Google Drive (wajib jika Terbit)</label>
              <div class="alat-drive">
                <button class="tombol kecil" type="button" data-portal="muat-file-drive">${bukaPemilihDrive ? 'Tutup daftar Drive' : 'Pilih dari folder Koleksi PDF'}</button>
                <label class="tombol kecil">
                  <span>Upload PDF langsung (maks 12 MB)</span>
                  <input type="file" accept="application/pdf,.pdf" data-portal="upload-pdf-admin" hidden>
                </label>
              </div>
              <p class="catatan" id="pesan-drive-dok" aria-live="polite"></p>
              ${bukaPemilihDrive ? `<div class="pemilih-drive">
                ${!daftarFileDrive
                  ? '<p class="catatan" role="status">Memuat daftar PDF dari folder Koleksi PDF...</p>'
                  : daftarFileDrive.length
                    ? `<ul class="daftar-drive">${daftarFileDrive.map((f) => `
                        <li>
                          <button type="button" class="item-drive" data-portal="pilih-file-drive" data-link="${e(f.link)}" data-nama="${e(f.nama)}">
                            <span class="item-drive-nama">${e(f.nama)}</span>
                            <span class="catatan">${e(formatUkuran(f.ukuran))}${f.tgl ? ' · ' + e(f.tgl) : ''}</span>
                            ${f.kode_koleksi ? `<span class="lencana st-netral">Sudah di ${e(f.kode_koleksi)}</span>` : '<span class="lencana st-aktif">Belum di katalog</span>'}
                          </button>
                        </li>`).join('')}</ul>`
                    : '<p class="catatan">Belum ada file PDF di folder Koleksi PDF.</p>'}
              </div>` : ''}
              <input id="d-file" name="link_file" value="${e(d.link_file || '')}" placeholder="Terisi otomatis dari pilihan di atas, atau tempel tautan Drive manual">
            </div>
            <div class="medan penuh"><label for="d-abstrak">Abstrak</label>
              <textarea id="d-abstrak" name="abstrak" rows="4">${e(d.abstrak || '')}</textarea></div>
            <label class="cek-baris penuh"><input type="checkbox" name="sorotan"${d.sorotan ? ' checked' : ''}> Tampilkan di Sorotan pilihan beranda</label>
          </div>
          <div class="aksi">
            <button class="tombol utama" type="submit">Simpan ke Sheets</button>
            <button class="tombol" type="button" data-portal="batal-dok">Batal</button>
          </div>
        </form>` : ''}
        ${daftar.length
          ? `<div class="tabel-gulir"><table class="tabel">
              <thead><tr><th>Dokumen</th><th>Jenis &amp; Tahun</th><th>Status</th><th>Tindakan</th></tr></thead>
              <tbody>${daftar.map((x) => `
                <tr>
                  <td><strong>${e(x.judul)}</strong><br><span class="catatan">${e(x.id || 'Baru')} · ${e(x.penulis || 'Tanpa penulis')}${x.sorotan ? ' · Sorotan' : ''}</span></td>
                  <td>${e(x.jenis || '-')}<br><span class="catatan">${e(x.tahun || 't.t.')}${x.kategori ? ' · ' + e(x.kategori) : ''}</span></td>
                  <td>${labelStatus(x.status)}</td>
                  <td class="sel-aksi">
                    <button class="tombol kecil" type="button" data-portal="edit-dok" data-id="${e(x.id)}">Ubah</button>
                    <button class="tombol kecil" type="button" data-portal="hapus-dok" data-id="${e(x.id)}">${konfirmHapus === x.id ? 'Yakin hapus?' : 'Hapus'}</button>
                  </td>
                </tr>`).join('')}</tbody>
            </table></div>`
          : `<div class="kosong"><p>Tidak ada koleksi yang cocok.</p></div>`}`;
    } else if (tabAdmin === 'kategori') {
      if (!draftKategori) {
        draftKategori = {
          jenis: [...((dataAdmin.opsi && dataAdmin.opsi.jenis) || OPSI_BAWAAN.jenis)],
          kategori: [...((dataAdmin.opsi && dataAdmin.opsi.kategori) || OPSI_BAWAAN.kategori)]
        };
      }
      const blokDaftar = (grup, judulBlok, placeholder) => `
        <section class="kotak-kategori">
          <h3>${judulBlok} (${draftKategori[grup].length})</h3>
          <ul class="daftar-kat-edit">
            ${draftKategori[grup].map((val, i) => `
              <li>
                <input type="text" value="${e(val)}" aria-label="${judulBlok} ${i + 1}" data-portal="ubah-kat-item" data-grup="${grup}" data-idx="${i}" maxlength="80">
                <button class="tombol kecil" type="button" data-portal="hapus-kat-item" data-grup="${grup}" data-idx="${i}" aria-label="Hapus ${e(val)}">Hapus</button>
              </li>`).join('')}
          </ul>
          <div class="tambah-kat-baris">
            <input type="text" id="baru-${grup}" placeholder="${placeholder}" maxlength="80">
            <button class="tombol kecil" type="button" data-portal="tambah-kat-item" data-grup="${grup}">Tambah</button>
          </div>
        </section>`;
      isiTab = `
        <p class="sub">Tambah, ubah nama, atau hapus pilihan Jenis dokumen dan Kategori topik. Perubahan langsung sinkron ke tab Kategori di Google Sheets dan seluruh formulir unggah.</p>
        <div class="grid-kategori">
          ${blokDaftar('jenis', 'Jenis dokumen', 'Contoh: Jurnal Ilmiah')}
          ${blokDaftar('kategori', 'Kategori topik', 'Contoh: Ekoteologi')}
        </div>
        <div class="aksi" style="margin-top:1.25rem">
          <button class="tombol utama" type="button" data-portal="simpan-kategori">Simpan perubahan kategori</button>
          <button class="tombol" type="button" data-portal="reset-kategori">Batalkan perubahan</button>
        </div>`;
    } else if (tabAdmin === 'laporan') {
      const lap = dataLaporan;
      const barisTampil = lap
        ? (filterLaporan.hanyaAktif ? lap.harian.filter((h) => h.sesi || h.pembukaan || h.unduhan) : lap.harian)
        : [];
      isiTab = `
        <form class="baris-alat non-cetak" data-portal="muat-laporan">
          <div class="medan-inline">
            <label for="lap-periode">Periode laporan</label>
            <select id="lap-periode" name="periode" data-portal="ubah-periode">
              <option value="tahun_ini"${filterLaporan.periode === 'tahun_ini' ? ' selected' : ''}>Tahun ini (${new Date().getFullYear()})</option>
              <option value="bulan_ini"${filterLaporan.periode === 'bulan_ini' ? ' selected' : ''}>Bulan ini</option>
              <option value="30_hari"${filterLaporan.periode === '30_hari' ? ' selected' : ''}>30 Hari Terakhir</option>
              <option value="rentang"${filterLaporan.periode === 'rentang' ? ' selected' : ''}>Rentang tanggal khusus</option>
            </select>
          </div>
          ${filterLaporan.periode === 'rentang' ? `
            <div class="medan-inline"><label for="lap-dari">Dari tanggal</label><input id="lap-dari" name="dari" type="date" value="${e(filterLaporan.dari)}" required></div>
            <div class="medan-inline"><label for="lap-sampai">Sampai tanggal</label><input id="lap-sampai" name="sampai" type="date" value="${e(filterLaporan.sampai)}" required></div>` : ''}
          <div class="aksi">
            <button class="tombol" type="submit">Muat laporan</button>
            ${lap ? '<button class="tombol utama" type="button" data-portal="cetak-laporan">Cetak / Simpan PDF</button><button class="tombol" type="button" data-portal="unduh-csv">Unduh CSV</button>' : ''}
          </div>
        </form>
        ${sedangMuatLaporan && !lap
          ? '<p class="catatan" role="status">Menyusun laporan statistik dari Google Sheets...</p>'
          : lap
            ? `<article class="lembar-laporan">
                <header class="laporan-kepala">
                  <div class="laporan-instansi">
                    <img src="assets/logo-kemenag.png" alt="" width="44" height="39">
                    <div>
                      <h2>${e((s.nama_instansi || 'Balai Diklat Keagamaan Bandung').toUpperCase())}</h2>
                      <p class="laporan-sub">Laporan Resmi Statistik &amp; Analitik Penggunaan Repositori</p>
                      <p class="laporan-alamat">${e(s.alamat || 'Jl. Soekarno Hatta No. 716 Kota Bandung')}</p>
                    </div>
                  </div>
                  <div class="laporan-meta">
                    <p><strong>Periode:</strong> ${e(lap.label_periode)}</p>
                    <p><strong>Waktu Cetak:</strong> ${e(lap.waktu_cetak || new Date().toLocaleString('id-ID'))}</p>
                  </div>
                </header>

                <div class="laporan-metrik">
                  <div class="metrik-kartu"><span>Total Sesi Kunjungan</span><strong>${angkaID(lap.ringkasan.sesi)}</strong></div>
                  <div class="metrik-kartu"><span>Pengunjung Unik</span><strong>${angkaID(lap.ringkasan.pengunjung_unik)}</strong></div>
                  <div class="metrik-kartu"><span>Pembukaan Karya</span><strong>${angkaID(lap.ringkasan.pembukaan)}</strong></div>
                  <div class="metrik-kartu"><span>Unduhan Dokumen</span><strong>${angkaID(lap.ringkasan.unduhan)}</strong></div>
                </div>

                <section class="laporan-seksi">
                  <div class="laporan-seksi-kepala">
                    <h3>1. Rekapitulasi Aktivitas Harian</h3>
                    <label class="cek-baris non-cetak"><input type="checkbox" data-portal="toggle-hanya-aktif"${filterLaporan.hanyaAktif ? ' checked' : ''}> Hanya tanggal yang ada aktivitas</label>
                  </div>
                  ${barisTampil.length
                    ? `<div class="tabel-gulir"><table class="tabel tabel-laporan">
                        <thead><tr><th>Tanggal</th><th class="rata-kanan">Sesi Kunjungan</th><th class="rata-kanan">Pembukaan Karya</th><th class="rata-kanan">Unduhan Dokumen</th></tr></thead>
                        <tbody>${barisTampil.map((h) => `
                          <tr>
                            <td>${e(h.tanggal)}</td>
                            <td class="rata-kanan">${angkaID(h.sesi)}</td>
                            <td class="rata-kanan">${angkaID(h.pembukaan)}</td>
                            <td class="rata-kanan">${angkaID(h.unduhan)}</td>
                          </tr>`).join('')}</tbody>
                      </table></div>`
                    : '<p class="catatan">Belum ada aktivitas terekam pada periode ini. Aktivitas mulai tercatat otomatis setiap ada pengunjung membuka situs.</p>'}
                </section>

                <section class="laporan-seksi">
                  <h3>2. Karya Paling Banyak Dibuka</h3>
                  ${lap.top_karya && lap.top_karya.length
                    ? `<div class="tabel-gulir"><table class="tabel tabel-laporan">
                        <thead><tr><th>No</th><th>Kode</th><th>Judul Dokumen</th><th>Jenis</th><th class="rata-kanan">Pembukaan</th></tr></thead>
                        <tbody>${lap.top_karya.map((k, i) => `
                          <tr>
                            <td>${i + 1}</td>
                            <td>${e(k.id)}</td>
                            <td>${e(k.judul)}</td>
                            <td>${e(k.jenis || '-')}</td>
                            <td class="rata-kanan">${angkaID(k.pembukaan)}</td>
                          </tr>`).join('')}</tbody>
                      </table></div>`
                    : '<p class="catatan">Belum ada pembukaan karya tercatat pada periode ini.</p>'}
                </section>
              </article>`
            : '<p class="catatan">Klik Muat laporan untuk mengambil statistik terbaru.</p>'}`;
    } else {
      const pg = dataAdmin.pengaturan || {};
      isiTab = `
        <dl class="meta-vertikal">
          <div><dt>Instansi</dt><dd>${e(pg.nama_instansi || s.nama_instansi || '-')}</dd></div>
          <div><dt>Alamat</dt><dd>${e(pg.alamat || s.alamat || '-')}</dd></div>
          <div><dt>Repositori GitHub</dt><dd>${e(pg.github_repo || 'Belum diisi di tab Pengaturan')}</dd></div>
          <div><dt>Folder koleksi PDF</dt><dd>${pg.folder_siap ? 'Terhubung' : 'Belum diisi'}</dd></div>
          <div><dt>Folder karantina setoran</dt><dd>${pg.folder_setoran_siap ? 'Terhubung' : 'Belum diisi (menggunakan folder koleksi)'}</dd></div>
          <div><dt>Masuk dengan Google</dt><dd>${pg.google_siap ? 'Aktif' : 'Belum diisi'}</dd></div>
        </dl>
        <div class="aksi" style="margin-top:1.25rem">
          <button class="tombol" type="button" data-portal="periksa-izin">Periksa izin file Drive</button>
        </div>
        ${hasilIzin ? `<div class="info-kotak" style="margin-top:1rem">
          ${hasilIzin.length
            ? `<p><strong>Ditemukan ${hasilIzin.length} file perlu diperiksa:</strong></p><ul>${hasilIzin.map((m) => `<li>${e(m)}</li>`).join('')}</ul>`
            : '<p>Semua file koleksi sudah dibatasi untuk anggota.</p>'}
        </div>` : ''}
        <p class="catatan" style="margin-top:1.25rem">Pengaturan sensitif (token GitHub, sandi pengelola, dan daftar email di tab Pengelola) tetap dikelola langsung di Google Sheets.</p>`;
    }

    return `
      <div class="wadah blok">
        ${sesi.simulasi ? '<p class="catatan-sim">Mode contoh lokal. Perubahan di panel ini hanya tersimpan sementara di browser sampai URL Apps Script dipasang.</p>' : ''}
        <div class="portal-kepala non-cetak">
          <div>
            <p class="detail-jenis">Panel Pengelola</p>
            <h1>${e(sesi.nama)}</h1>
            <p class="sub">${totalTerbit} terbit · ${totalDraft} draft · ${menungguAng} anggota menunggu · ${menungguStr} setoran menunggu</p>
          </div>
          <div class="aksi">
            <button class="tombol utama" type="button" data-portal="terbitkan">Terbitkan katalog ke website</button>
            <button class="tombol" type="button" data-portal="keluar-pengelola">Keluar</button>
          </div>
        </div>
        <p class="catatan non-cetak" id="pesan-pengelola" aria-live="polite"></p>
        <div class="tab-bar non-cetak" role="tablist" aria-label="Menu pengelola">
          <button type="button" role="tab" aria-selected="${tabAdmin === 'anggota'}" data-portal="tab" data-tab="anggota">Anggota (${dataAdmin.anggota.length}${menungguAng ? ', ' + menungguAng + ' menunggu' : ''})</button>
          <button type="button" role="tab" aria-selected="${tabAdmin === 'setoran'}" data-portal="tab" data-tab="setoran">Setoran (${daftarSetoran.length}${menungguStr ? ', ' + menungguStr + ' menunggu' : ''})</button>
          <button type="button" role="tab" aria-selected="${tabAdmin === 'koleksi'}" data-portal="tab" data-tab="koleksi">Koleksi (${dataAdmin.koleksi.length})</button>
          <button type="button" role="tab" aria-selected="${tabAdmin === 'kategori'}" data-portal="tab" data-tab="kategori">Kategori</button>
          <button type="button" role="tab" aria-selected="${tabAdmin === 'laporan'}" data-portal="tab" data-tab="laporan">Laporan</button>
          <button type="button" role="tab" aria-selected="${tabAdmin === 'pengaturan'}" data-portal="tab" data-tab="pengaturan">Pengaturan</button>
        </div>
        <div class="panel-portal tab-isi" role="tabpanel">${isiTab}</div>
      </div>`;
  }

  // ---------- Pengikat peristiwa, pemuat data & tombol Google Sign-In ----------
  function pasangGis(K, rerender, toast) {
    const s = K.situs;
    if (!s.api_url || !s.google_client_id) return;
    const wadahAng = document.querySelector('#gsi-anggota');
    const wadahAdmin = document.querySelector('#gsi-pengelola');
    if (!wadahAng && !wadahAdmin) return;

    muatGis().then((google) => {
      const tema = document.documentElement.dataset.tema === 'gelap' ? 'filled_black' : 'outline';
      if (wadahAng) {
        google.accounts.id.initialize({
          client_id: s.google_client_id,
          callback: async (resp) => {
            const p = document.querySelector('#pesan-anggota');
            if (p) p.textContent = 'Memeriksa status keanggotaan...';
            try {
              const r = await kirimApi(s.api_url, 'status_anggota', { id_token: resp.credential });
              simpanSesiAnggota({ id_token: resp.credential, anggota: r.anggota, simulasi: false });
              dataSetoranSaya = null;
              rerender();
            } catch (err) { if (p) p.textContent = err.message; }
          }
        });
        google.accounts.id.renderButton(wadahAng, { theme: tema, size: 'large', text: 'signin_with', locale: 'id' });
      }
      if (wadahAdmin) {
        google.accounts.id.initialize({
          client_id: s.google_client_id,
          callback: async (resp) => {
            const p = document.querySelector('#pesan-pengelola');
            if (p) p.textContent = 'Memverifikasi akun pengelola...';
            try {
              const r = await kirimApi(s.api_url, 'masuk_pengelola', { id_token: resp.credential });
              simpanSesiAdmin({ admin_token: r.admin_token, nama: r.nama, email: r.email, simulasi: false });
              dataAdmin = null;
              await muatRingkasanAdmin(K, rerender, toast);
            } catch (err) { if (p) p.textContent = err.message; }
          }
        });
        google.accounts.id.renderButton(wadahAdmin, { theme: tema, size: 'large', text: 'signin_with', locale: 'id' });
      }
    }).catch((err) => {
      const p = document.querySelector('#pesan-anggota, #pesan-pengelola');
      if (p) p.textContent = err.message;
    });
  }

  async function muatSetoranAnggota(K, rerender) {
    const sesi = ambilSesiAnggota();
    if (!sesi || sesi.anggota.status !== 'Aktif' || dataSetoranSaya || sedangMuatSetoran) return;
    sedangMuatSetoran = true;
    if (sesi.simulasi) {
      const s = pastikanSim(K);
      dataSetoranSaya = { setoran: s.setoran.filter((x) => x.email === sesi.anggota.email), opsi: s.opsi };
      sedangMuatSetoran = false;
      return rerender();
    }
    try {
      dataSetoranSaya = await kirimApi(K.situs.api_url, 'daftar_setoran_saya', { id_token: sesi.id_token });
      sedangMuatSetoran = false;
      rerender();
    } catch {
      sedangMuatSetoran = false;
      dataSetoranSaya = { setoran: [], opsi: OPSI_BAWAAN };
      rerender();
    }
  }

  async function muatRingkasanAdmin(K, rerender, toast) {
    const sesi = ambilSesiAdmin();
    if (!sesi || dataAdmin || sedangMuatAdmin) return;
    sedangMuatAdmin = true;
    if (sesi.simulasi) {
      const s = pastikanSim(K);
      dataAdmin = {
        anggota: s.anggota, setoran: s.setoran, koleksi: s.koleksi, opsi: s.opsi,
        pengaturan: { nama_instansi: K.situs.nama_instansi, alamat: K.situs.alamat, github_repo: '[Contoh: belum dihubungkan]', folder_siap: false, folder_setoran_siap: false, google_siap: false }
      };
      sedangMuatAdmin = false;
      rerender();
      return;
    }
    try {
      dataAdmin = await kirimApi(K.situs.api_url, 'ringkasan_pengelola', { admin_token: sesi.admin_token });
      sedangMuatAdmin = false;
      rerender();
    } catch (err) {
      sedangMuatAdmin = false;
      simpanSesiAdmin(null);
      dataAdmin = null;
      toast(err.message);
      rerender();
    }
  }

  async function muatLaporanAdmin(K, rerender, toast) {
    const sesi = ambilSesiAdmin();
    if (!sesi || sedangMuatLaporan) return;
    sedangMuatLaporan = true;
    rerender();
    if (sesi.simulasi) {
      const hari = new Date().toISOString().slice(0, 10);
      dataLaporan = {
        label_periode: 'Mode Contoh (' + hari.slice(0, 4) + ')',
        dari: hari, sampai: hari, waktu_cetak: new Date().toLocaleString('id-ID'),
        ringkasan: { sesi: 0, pengunjung_unik: 0, pembukaan: 0, unduhan: 0 },
        harian: [{ tanggal: hari, sesi: 0, pengunjung_unik: 0, pembukaan: 0, unduhan: 0 }],
        top_karya: []
      };
      sedangMuatLaporan = false;
      return rerender();
    }
    try {
      dataLaporan = await kirimApi(K.situs.api_url, 'laporan_statistik', {
        admin_token: sesi.admin_token,
        periode: filterLaporan.periode,
        dari: filterLaporan.dari,
        sampai: filterLaporan.sampai
      });
      sedangMuatLaporan = false;
      rerender();
    } catch (err) {
      sedangMuatLaporan = false;
      toast(err.message);
      rerender();
    }
  }

  function tanganiAksi(main, getK, rerender, toast) {
    main.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-portal]');
      if (!b || b.tagName !== 'BUTTON') return;
      const K = getK();
      const aksi = b.dataset.portal;

      if (aksi === 'hapus-markah') {
        toggleMarkah(b.dataset.id);
        toast('Dihapus dari daftar baca');
        return rerender();
      }
      if (aksi === 'toggle-unggah') {
        bukaFormUnggah = !bukaFormUnggah;
        return rerender();
      }
      if (aksi === 'sim-anggota') {
        const s = pastikanSim(K);
        const ada = s.anggota.find((x) => x.email === 'simulasi@kemenag.go.id');
        simpanSesiAnggota({
          simulasi: true,
          anggota: ada
            ? { ...ada, terdaftar: true, akses_drive: ada.akses_drive === 'Ya', adalah_pengelola: false }
            : { email: 'simulasi@kemenag.go.id', nama: '[Pengguna Simulasi]', unit: '', terdaftar: false, status: 'Belum terdaftar', akses_drive: false, adalah_pengelola: false }
        });
        dataSetoranSaya = null;
        return rerender();
      }
      if (aksi === 'keluar-anggota') {
        simpanSesiAnggota(null);
        dataSetoranSaya = null;
        bukaFormUnggah = false;
        toast('Berhasil keluar');
        return rerender();
      }
      if (aksi === 'sim-pengelola') {
        simpanSesiAdmin({ simulasi: true, nama: 'Pengelola (Mode Contoh)', email: 'admin.contoh' });
        dataAdmin = null;
        return muatRingkasanAdmin(K, rerender, toast);
      }
      if (aksi === 'keluar-pengelola') {
        simpanSesiAdmin(null);
        dataAdmin = null;
        editDok = null;
        toast('Berhasil keluar dari panel pengelola');
        return rerender();
      }
      if (aksi === 'tab') {
        tabAdmin = b.dataset.tab;
        konfirmHapus = '';
        bukaPemilihDrive = false;
        if (tabAdmin === 'laporan' && !dataLaporan) { muatLaporanAdmin(K, rerender, toast); return; }
        return rerender();
      }
      if (aksi === 'tambah-dok') {
        editDok = editDok ? null : { id: '', status: 'Draft', tahun: new Date().getFullYear() };
        bukaPemilihDrive = false;
        return rerender();
      }
      if (aksi === 'batal-dok') { editDok = null; bukaPemilihDrive = false; return rerender(); }
      if (aksi === 'edit-dok') {
        const found = dataAdmin.koleksi.find((x) => x.id === b.dataset.id);
        if (found) { editDok = { ...found }; bukaPemilihDrive = false; rerender(); }
        return;
      }

      const sesi = ambilSesiAdmin();
      if (!sesi) return;

      function simpanDraftFormDok() {
        const form = document.querySelector('form[data-portal="simpan-dok"]');
        if (!form || !editDok) return;
        const fd = Object.fromEntries(new FormData(form));
        Object.assign(editDok, {
          judul: fd.judul ?? editDok.judul, penulis: fd.penulis ?? editDok.penulis,
          tahun: fd.tahun ? Number(fd.tahun) : editDok.tahun, jenis: fd.jenis ?? editDok.jenis,
          kategori: fd.kategori ?? editDok.kategori, status: fd.status ?? editDok.status,
          kata_kunci: fd.kata_kunci ?? editDok.kata_kunci, abstrak: fd.abstrak ?? editDok.abstrak,
          link_file: fd.link_file ?? editDok.link_file,
          sorotan: Boolean(form.querySelector('[name="sorotan"]') && form.querySelector('[name="sorotan"]').checked)
        });
      }

      if (aksi === 'muat-file-drive') {
        simpanDraftFormDok();
        bukaPemilihDrive = !bukaPemilihDrive;
        if (!bukaPemilihDrive) return rerender();
        daftarFileDrive = null;
        rerender();
        try {
          daftarFileDrive = sesi.simulasi
            ? [{ id: 'CONTOH_DRV_1', nama: 'Contoh_Laporan_2026.pdf', ukuran: 1850000, tgl: '2026-12-12', link: 'https://drive.google.com/file/d/CONTOH_DRV_1/view', kode_koleksi: '' }]
            : (await kirimApi(K.situs.api_url, 'daftar_file_drive', { admin_token: sesi.admin_token })).files;
          rerender();
        } catch (err) {
          bukaPemilihDrive = false;
          toast(err.message);
          rerender();
        }
        return;
      }

      if (aksi === 'pilih-file-drive') {
        simpanDraftFormDok();
        const link = b.dataset.link;
        const nama = String(b.dataset.nama || '').replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
        const fLink = document.querySelector('#d-file');
        const fJudul = document.querySelector('#d-judul');
        if (fLink) fLink.value = link;
        if (fJudul && !fJudul.value.trim() && nama) fJudul.value = nama;
        if (editDok) { editDok.link_file = link; if (!editDok.judul && nama) editDok.judul = nama; }
        bukaPemilihDrive = false;
        toast('File Drive dipilih');
        return rerender();
      }

      if (aksi === 'tambah-kat-item') {
        const grup = b.dataset.grup;
        const inp = document.querySelector('#baru-' + grup);
        const val = inp ? inp.value.trim() : '';
        if (!val) return;
        draftKategori[grup].push(val);
        return rerender();
      }

      if (aksi === 'hapus-kat-item') {
        draftKategori[b.dataset.grup].splice(Number(b.dataset.idx), 1);
        return rerender();
      }

      if (aksi === 'reset-kategori') {
        draftKategori = null;
        return rerender();
      }

      if (aksi === 'simpan-kategori') {
        b.disabled = true;
        try {
          if (sesi.simulasi) {
            dataAdmin.opsi = { jenis: [...draftKategori.jenis], kategori: [...draftKategori.kategori] };
          } else {
            const r = await kirimApi(K.situs.api_url, 'simpan_kategori', {
              admin_token: sesi.admin_token, jenis: draftKategori.jenis, kategori: draftKategori.kategori
            });
            dataAdmin.opsi = r.opsi;
          }
          draftKategori = null;
          toast('Jenis dan kategori tersimpan ke Google Sheets');
          rerender();
        } catch (err) { b.disabled = false; toast(err.message); }
        return;
      }

      if (aksi === 'cetak-laporan') { window.print(); return; }
      if (aksi === 'unduh-csv' && dataLaporan) { unduhCsvLaporan(dataLaporan); return; }

      if (aksi === 'set-anggota') {
        const email = b.dataset.email, status = b.dataset.status;
        b.disabled = true;
        try {
          if (sesi.simulasi) {
            const target = dataAdmin.anggota.find((x) => x.email === email);
            if (target) { target.status = status; target.akses_drive = status === 'Aktif' ? 'Ya' : 'Tidak'; }
            const sa = ambilSesiAnggota();
            if (sa && sa.anggota.email === email) { sa.anggota.status = status; sa.anggota.akses_drive = status === 'Aktif'; simpanSesiAnggota(sa); dataSetoranSaya = null; }
          } else {
            const r = await kirimApi(K.situs.api_url, 'ubah_status_anggota', { admin_token: sesi.admin_token, email, status });
            const target = dataAdmin.anggota.find((x) => x.email === email);
            if (target) { target.status = r.status; target.akses_drive = r.akses_drive; target.catatan = r.catatan; }
          }
          toast(`Status ${email} diubah menjadi ${status}`);
          rerender();
        } catch (err) { b.disabled = false; toast(err.message); }
        return;
      }

      if (aksi === 'hapus-dok') {
        const id = b.dataset.id;
        if (konfirmHapus !== id) { konfirmHapus = id; return rerender(); }
        b.disabled = true;
        try {
          if (!sesi.simulasi) await kirimApi(K.situs.api_url, 'hapus_koleksi', { admin_token: sesi.admin_token, id });
          dataAdmin.koleksi = dataAdmin.koleksi.filter((x) => x.id !== id);
          konfirmHapus = '';
          toast(`Dokumen ${id} dihapus`);
          rerender();
        } catch (err) { b.disabled = false; toast(err.message); }
        return;
      }

      if (aksi === 'terbitkan') {
        b.disabled = true;
        b.textContent = 'Menerbitkan...';
        try {
          if (sesi.simulasi) {
            const n = dataAdmin.koleksi.filter((x) => x.status === 'Terbit').length;
            toast(`Mode contoh: ${n} dokumen siap diterbitkan setelah GitHub terhubung`);
          } else {
            const r = await kirimApi(K.situs.api_url, 'terbitkan_katalog', { admin_token: sesi.admin_token });
            toast(r.pesan);
          }
        } catch (err) { toast(err.message); }
        return rerender();
      }

      if (aksi === 'periksa-izin') {
        b.disabled = true;
        try {
          hasilIzin = sesi.simulasi
            ? []
            : (await kirimApi(K.situs.api_url, 'periksa_izin', { admin_token: sesi.admin_token })).masalah;
          rerender();
        } catch (err) { b.disabled = false; toast(err.message); }
      }
    });

    main.addEventListener('change', async (ev) => {
      const t = ev.target;
      const K = getK();
      if (t.dataset.portal === 'filter-anggota') { filterAnggota = t.value; rerender(); }
      if (t.dataset.portal === 'filter-setoran') { filterSetoran = t.value; rerender(); }
      if (t.dataset.portal === 'ubah-periode') {
        filterLaporan.periode = t.value;
        if (t.value !== 'rentang') muatLaporanAdmin(K, rerender, toast);
        else rerender();
      }
      if (t.dataset.portal === 'toggle-hanya-aktif') { filterLaporan.hanyaAktif = t.checked; rerender(); }
      if (t.dataset.portal === 'upload-pdf-admin') {
        const sesi = ambilSesiAdmin();
        const file = t.files && t.files[0];
        const info = document.querySelector('#pesan-drive-dok');
        if (!sesi || !file) return;
        if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
          if (info) info.textContent = 'Hanya file berformat PDF yang diperbolehkan.';
          t.value = ''; return;
        }
        if (file.size > MAKS_PDF_BYTE) {
          if (info) info.textContent = 'Ukuran PDF melebihi 12 MB. Unggah langsung ke folder Koleksi PDF di Drive lalu gunakan tombol Pilih dari folder Koleksi PDF.';
          t.value = ''; return;
        }
        if (info) info.textContent = 'Mengunggah PDF ke folder Koleksi PDF...';
        try {
          let link = '', nama = file.name;
          if (sesi.simulasi) {
            link = 'https://drive.google.com/file/d/CONTOH_UPLOAD_' + Date.now() + '/view';
          } else {
            const pdf_base64 = await bacaFileBase64(file);
            const r = await kirimApi(K.situs.api_url, 'unggah_pdf_pengelola', {
              admin_token: sesi.admin_token, nama_file: file.name, pdf_base64
            });
            link = r.link; nama = r.nama;
          }
          const fLink = document.querySelector('#d-file');
          const fJudul = document.querySelector('#d-judul');
          const saran = nama.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
          if (fLink) fLink.value = link;
          if (fJudul && !fJudul.value.trim() && saran) fJudul.value = saran;
          if (editDok) { editDok.link_file = link; if (!editDok.judul && saran) editDok.judul = saran; }
          if (info) info.textContent = 'PDF tersimpan di folder Koleksi PDF: ' + nama;
          toast('PDF berhasil diunggah ke Koleksi PDF');
        } catch (err) {
          if (info) info.textContent = err.message;
        }
        t.value = '';
      }
    });

    main.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t.dataset.portal === 'cari-koleksi') {
        cariKoleksiAdmin = t.value;
        const pos = t.selectionStart;
        rerender();
        const el = document.querySelector('#cari-kol-admin');
        if (el) { el.focus(); el.setSelectionRange(pos, pos); }
      }
      if (t.dataset.portal === 'ubah-kat-item' && draftKategori) {
        draftKategori[t.dataset.grup][Number(t.dataset.idx)] = t.value;
      }
    });

    main.addEventListener('keydown', (ev) => {
      if (ev.target.getAttribute('role') !== 'tab') return;
      const tabs = [...ev.target.parentElement.querySelectorAll('[role="tab"]')];
      const i = tabs.indexOf(ev.target);
      if (ev.key === 'ArrowRight') tabs[(i + 1) % tabs.length].focus();
      if (ev.key === 'ArrowLeft') tabs[(i - 1 + tabs.length) % tabs.length].focus();
    });

    main.addEventListener('submit', async (ev) => {
      const form = ev.target;
      const aksi = form.dataset.portal;
      if (!aksi) return;
      ev.preventDefault();
      const K = getK();
      const btn = ev.submitter || form.querySelector('[type="submit"]');
      const f = Object.fromEntries(new FormData(form));

      if (aksi === 'muat-laporan') {
        filterLaporan.periode = f.periode || filterLaporan.periode;
        if (f.dari) filterLaporan.dari = f.dari;
        if (f.sampai) filterLaporan.sampai = f.sampai;
        muatLaporanAdmin(K, rerender, toast);
        return;
      }

      if (aksi === 'daftar-anggota') {
        const sesi = ambilSesiAnggota();
        if (!sesi) return;
        btn.disabled = true;
        try {
          if (sesi.simulasi) {
            const s = pastikanSim(K);
            const baru = { email: sesi.anggota.email, nama: f.nama.trim(), unit: f.unit.trim(), status: 'Menunggu', akses_drive: '', tgl_daftar: new Date().toISOString().slice(0, 10), catatan: 'Daftar lewat web' };
            s.anggota = [baru, ...s.anggota.filter((x) => x.email !== baru.email)];
            simpanSesiAnggota({ simulasi: true, anggota: { ...baru, terdaftar: true, akses_drive: false, adalah_pengelola: false } });
          } else {
            const r = await kirimApi(K.situs.api_url, 'daftar_anggota', { id_token: sesi.id_token, nama: f.nama, unit: f.unit });
            simpanSesiAnggota({ ...sesi, anggota: r.anggota });
          }
          toast('Pendaftaran terkirim');
          rerender();
        } catch (err) {
          btn.disabled = false;
          const p = document.querySelector('#pesan-anggota');
          if (p) p.textContent = err.message;
        }
        return;
      }

      if (aksi === 'unggah-setoran') {
        const sesi = ambilSesiAnggota();
        if (!sesi) return;
        const pesan = document.querySelector('#pesan-unggah');
        const file = form.querySelector('[name="pdf"]').files[0];
        if (!file) { if (pesan) pesan.textContent = 'Pilih file PDF terlebih dahulu.'; return; }
        if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
          if (pesan) pesan.textContent = 'Hanya file berformat PDF yang diperbolehkan.';
          return;
        }
        if (file.size > MAKS_PDF_BYTE) {
          if (pesan) pesan.textContent = 'Ukuran file melebihi batas 12 MB. Kompres PDF terlebih dahulu.';
          return;
        }
        btn.disabled = true;
        btn.textContent = 'Mengunggah PDF...';
        if (pesan) pesan.textContent = 'Mengirim file ke perpustakaan, mohon tunggu sebentar...';
        try {
          if (sesi.simulasi) {
            const s = pastikanSim(K);
            const baru = {
              id_setoran: 'STR-' + (f.tahun || 2026) + '-' + String(s.setoran.length + 1).padStart(4, '0'),
              tgl_setor: new Date().toISOString().slice(0, 10),
              email: sesi.anggota.email, nama_penyetor: sesi.anggota.nama,
              judul: f.judul, penulis: f.penulis, tahun: Number(f.tahun), jenis: f.jenis,
              kategori: f.kategori, kata_kunci: f.kata_kunci, abstrak: f.abstrak,
              file_id: '', nama_file: file.name, status: 'Menunggu', catatan_admin: '', id_koleksi: ''
            };
            s.setoran.unshift(baru);
            dataSetoranSaya = { setoran: s.setoran.filter((x) => x.email === sesi.anggota.email), opsi: s.opsi };
          } else {
            const pdf_base64 = await bacaFileBase64(file);
            const r = await kirimApi(K.situs.api_url, 'unggah_setoran', {
              id_token: sesi.id_token, judul: f.judul, penulis: f.penulis, tahun: Number(f.tahun),
              jenis: f.jenis, kategori: f.kategori, kata_kunci: f.kata_kunci, abstrak: f.abstrak,
              nama_file: file.name, pdf_base64
            });
            dataSetoranSaya = { setoran: r.setoran, opsi: r.opsi };
          }
          bukaFormUnggah = false;
          toast('Karya berhasil dikirim dan menunggu persetujuan pustakawan');
          rerender();
        } catch (err) {
          btn.disabled = false;
          btn.textContent = 'Kirim untuk persetujuan';
          if (pesan) pesan.textContent = err.message;
        }
        return;
      }

      if (aksi === 'proses-setoran') {
        const sesi = ambilSesiAdmin();
        if (!sesi) return;
        const id_setoran = form.dataset.id;
        const keputusan = btn && btn.dataset.keputusan;
        if (!keputusan) return;
        const catatan = (f.catatan || '').trim();
        const sorotan = form.querySelector('[name="sorotan"]').checked;
        form.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        try {
          if (sesi.simulasi) {
            const target = dataAdmin.setoran.find((x) => x.id_setoran === id_setoran);
            if (target) {
              target.status = keputusan === 'Setujui' ? 'Disetujui' : 'Ditolak';
              target.catatan_admin = catatan || (keputusan === 'Tolak' ? 'Perlu perbaikan dokumen.' : '');
              if (keputusan === 'Setujui') {
                const idKol = 'CONTOH-' + (target.tahun || 2026) + '-' + String(dataAdmin.koleksi.length + 1).padStart(4, '0');
                target.id_koleksi = idKol;
                dataAdmin.koleksi.unshift({ id: idKol, status: 'Terbit', judul: target.judul, penulis: target.penulis, tahun: target.tahun, jenis: target.jenis, kategori: target.kategori, kata_kunci: target.kata_kunci, abstrak: target.abstrak, link_file: 'CONTOH_FILE_BARU', sorotan, tgl: new Date().toISOString().slice(0, 10) });
              }
            }
            toast(keputusan === 'Setujui' ? 'Setoran disetujui ke Koleksi (mode contoh)' : 'Setoran ditolak (mode contoh)');
          } else {
            const r = await kirimApi(K.situs.api_url, 'proses_setoran', {
              admin_token: sesi.admin_token, id_setoran, keputusan, catatan, sorotan
            });
            dataAdmin = await kirimApi(K.situs.api_url, 'ringkasan_pengelola', { admin_token: sesi.admin_token });
            toast(keputusan === 'Setujui'
              ? `Disetujui sebagai ${r.id_koleksi}. Klik Terbitkan katalog agar tampil di website.`
              : `Setoran ${id_setoran} ditolak.`);
          }
          rerender();
        } catch (err) {
          form.querySelectorAll('button').forEach((x) => { x.disabled = false; });
          toast(err.message);
        }
        return;
      }

      if (aksi === 'masuk-pengelola') {
        btn.disabled = true;
        try {
          const r = await kirimApi(K.situs.api_url, 'masuk_pengelola', { username: f.username, password: f.password });
          simpanSesiAdmin({ admin_token: r.admin_token, nama: r.nama, email: r.email, simulasi: false });
          dataAdmin = null;
          await muatRingkasanAdmin(K, rerender, toast);
        } catch (err) {
          btn.disabled = false;
          const p = document.querySelector('#pesan-pengelola');
          if (p) p.textContent = err.message;
        }
        return;
      }

      if (aksi === 'simpan-dok') {
        const sesi = ambilSesiAdmin();
        if (!sesi) return;
        const dok = {
          id: f.id || '', status: f.status, judul: f.judul, penulis: f.penulis,
          tahun: f.tahun ? Number(f.tahun) : '', jenis: f.jenis, kategori: f.kategori,
          kata_kunci: f.kata_kunci, abstrak: f.abstrak, link_file: f.link_file,
          sorotan: form.querySelector('[name="sorotan"]').checked
        };
        btn.disabled = true;
        try {
          if (sesi.simulasi) {
            const id = dok.id || 'CONTOH-' + (dok.tahun || 2026) + '-' + String(dataAdmin.koleksi.length + 1).padStart(4, '0');
            const entri = { ...dok, id, tgl: new Date().toISOString().slice(0, 10) };
            const idx = dataAdmin.koleksi.findIndex((x) => x.id === id);
            idx >= 0 ? (dataAdmin.koleksi[idx] = entri) : dataAdmin.koleksi.unshift(entri);
          } else {
            await kirimApi(K.situs.api_url, 'simpan_koleksi', { admin_token: sesi.admin_token, dokumen: dok });
            dataAdmin = await kirimApi(K.situs.api_url, 'ringkasan_pengelola', { admin_token: sesi.admin_token });
          }
          editDok = null;
          toast('Dokumen tersimpan. Klik Terbitkan katalog agar tampil di website.');
          rerender();
        } catch (err) {
          btn.disabled = false;
          const p = document.querySelector('#pesan-pengelola');
          if (p) p.textContent = err.message;
        }
      }
    });
  }

  global.Portal = {
    adaDiMarkah, toggleMarkah, ambilSesiAnggota, ambilSesiAdmin, catatAktivitas,
    renderAnggota, renderPengelola, pasangGis, muatSetoranAnggota, muatRingkasanAdmin, tanganiAksi
  };
})(typeof window !== 'undefined' ? window : globalThis);
