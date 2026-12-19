'use strict';

/**
 * Portal Anggota (Masuk dengan Google, unggah PDF mandiri, daftar baca)
 * dan Panel Pengelola (Anggota, Setoran, Koleksi + Sorotan 1-klik + pemilih Drive,
 * Kategori, Laporan resmi cetak PDF/CSV, Pengaturan & audit izin).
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

  const U = () => global.RepoUtil;

  function ambilMarkah() { return U().bacaJson(localStorage, KUNCI_MARKAH, []); }
  function simpanMarkah(daftar) { U().simpanJson(localStorage, KUNCI_MARKAH, [...new Set(daftar)]); }
  function adaDiMarkah(id) { return ambilMarkah().includes(id); }
  function toggleMarkah(id) {
    const d = ambilMarkah();
    const ada = d.includes(id);
    simpanMarkah(ada ? d.filter((x) => x !== id) : [id, ...d]);
    return !ada;
  }

  function ambilSesiAnggota() { return U().bacaJson(sessionStorage, KUNCI_ANGGOTA, null); }
  function simpanSesiAnggota(v) { U().simpanJson(sessionStorage, KUNCI_ANGGOTA, v); }
  function ambilSesiAdmin() { return U().bacaJson(sessionStorage, KUNCI_ADMIN, null); }
  function simpanSesiAdmin(v) { U().simpanJson(sessionStorage, KUNCI_ADMIN, v); }

  function ambilVisitorId() {
    let v = '';
    try { v = localStorage.getItem(KUNCI_VID) || ''; } catch {}
    if (!v) {
      v = (crypto && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : String(Math.random()).slice(2) + Date.now()).slice(0, 16);
      try { localStorage.setItem(KUNCI_VID, v); } catch {}
    }
    return v;
  }

  function catatAktivitas(K, tipe, docId = '') {
    if (!K || !K.situs || !K.situs.api_url || K.contoh) return;
    if (tipe === 'sesi') {
      try {
        if (sessionStorage.getItem('repo_sesi_log_v1')) return;
        sessionStorage.setItem('repo_sesi_log_v1', '1');
      } catch {}
    } else if (tipe === 'buka' && docId) {
      const s = U().bacaJson(sessionStorage, 'repo_buka_log_v1', {});
      if (s[docId]) return;
      s[docId] = 1;
      U().simpanJson(sessionStorage, 'repo_buka_log_v1', s);
    }
    fetch(K.situs.api_url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ aksi: 'catat_aktivitas', tipe, visitor: ambilVisitorId(), doc_id: docId }),
      keepalive: true,
    }).catch(() => {});
  }

  // Inisialisasi Google Identity Services SEKALI secara global dengan callback delegasi (H-9, M-4).
  let gisPromise = null;
  let gisClientIdInit = '';
  let gisCallbackAktif = null;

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
    const teks = await res.text();
    let data;
    try { data = JSON.parse(teks); }
    catch { throw new Error('Server sedang sibuk atau tidak merespons JSON. Coba lagi sebentar.'); }
    if (!res.ok || !data.ok) {
      const err = new Error(data.pesan || 'Permintaan gagal diproses.');
      err.kode = data.kode || '';
      throw err;
    }
    return data;
  }

  function cekPdf(file) {
    if (!file) return 'Pilih file PDF terlebih dahulu.';
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return 'Hanya file berformat PDF yang diperbolehkan.';
    if (file.size > MAKS_PDF_BYTE) return 'Ukuran file melebihi batas 12 MB. Kompres PDF terlebih dahulu.';
    return '';
  }

  function bacaFileBase64(file) {
    return new Promise((ok, gagal) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result || '').split(',')[1] || '');
      r.onerror = () => gagal(new Error('Gagal membaca file PDF dari perangkat.'));
      r.readAsDataURL(file);
    });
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

  const labelStatus = (st) => {
    const { e } = U();
    const kelas = {
      Aktif: 'st-aktif', Terbit: 'st-aktif', Disetujui: 'st-aktif',
      Menunggu: 'st-tunggu', Draft: 'st-tunggu',
      Nonaktif: 'st-mati', Ditolak: 'st-mati', 'Belum terdaftar': 'st-netral'
    }[st] || 'st-netral';
    return `<span class="lencana ${kelas}">${e(st)}</span>`;
  };

  // ---------- State portal ----------
  let dataSetoranSaya = null;
  let sedangMuatSetoran = false;
  let bukaFormUnggah = false;

  let dataAdmin = null;
  let sedangMuatAdmin = false;
  let galatAdmin = '';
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
  let modeAlatKoleksi = '';
  let imporState = {
    sumber: '', nama_sheet: '', peta: null,
    bawaan: { status: 'Terbit', tahun: new Date().getFullYear(), jenis: '', kategori: '' },
    pratinjau: null, hasil: null, sibuk: false
  };
  let multiState = {
    bawaan: { status: 'Terbit', tahun: new Date().getFullYear(), jenis: '', kategori: '' },
    antrean: [], jalan: false, progres: ''
  };

  function resetStateAdmin() {
    dataAdmin = null;
    galatAdmin = '';
    editDok = null;
    daftarFileDrive = null;
    bukaPemilihDrive = false;
    draftKategori = null;
    dataLaporan = null;
    hasilIzin = null;
    konfirmHapus = '';
    cariKoleksiAdmin = '';
    modeAlatKoleksi = '';
    imporState = {
      sumber: '', nama_sheet: '', peta: null,
      bawaan: { status: 'Terbit', tahun: new Date().getFullYear(), jenis: '', kategori: '' },
      pratinjau: null, hasil: null, sibuk: false
    };
    multiState = {
      bawaan: { status: 'Terbit', tahun: new Date().getFullYear(), jenis: '', kategori: '' },
      antrean: [], jalan: false, progres: ''
    };
  }

  // ---------- Halaman Anggota (#/anggota) ----------
  function renderAnggota(K, barisIsiFn) {
    const { e, amanUrl } = U();
    const s = K.situs;
    const sesi = ambilSesiAnggota();
    const apiSiap = Boolean(s.api_url && s.google_client_id);
    const linkDaftarAman = amanUrl(s.link_daftar);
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
            : `<div class="info-kotak"><p><strong>Masuk dengan Google belum dihubungkan.</strong> ${linkDaftarAman
                ? `Sementara ini pendaftaran dibuka lewat <a href="${e(linkDaftarAman)}" target="_blank" rel="noopener">formulir pendaftaran anggota</a>.`
                : 'Hubungi pustakawan Balai Diklat Keagamaan Bandung untuk bantuan pendaftaran.'}</p></div>`}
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
                    ${barisIsiFn(it)}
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
          <p class="catatan"><a href="#/panduan">Buka buku panduan interaktif</a></p>
          <h2>Alamat perpustakaan</h2>
          <p class="catatan">${e(s.nama_instansi || 'Balai Diklat Keagamaan Bandung')}<br>${e(s.alamat || 'Jl. Soekarno Hatta No. 716 Kota Bandung')}</p>
        </aside>
      </div>`;
  }

  // ---------- Halaman Pengelola (#/pengelola) ----------
  function renderPengelola(K) {
    const { e, angkaID } = U();
    const s = K.situs;
    const sesi = ambilSesiAdmin();
    const apiSiap = Boolean(s.api_url);
    const gisSiap = Boolean(s.api_url && s.google_client_id);
    document.title = 'Panel Pengelola · ' + s.nama_repo;

    if (!sesi) {
      return `
        <div class="wadah sempit blok">
          <h1>Panel Pengelola</h1>
          <p class="pembuka">Kelola anggota, moderasi unggahan peserta, katalog, sorotan beranda, kategori, dan laporan resmi ${e(s.nama_instansi || 'Balai Diklat Keagamaan Bandung')}.</p>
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
              : `<div class="info-kotak"><p><strong>Server Apps Script belum dihubungkan.</strong> Isi <code>api_url</code> di tab Pengaturan Google Sheets lalu terbitkan katalog.</p></div>`}
          </section>
        </div>`;
    }

    if (galatAdmin && !dataAdmin) {
      return `<div class="wadah blok"><div class="kosong" role="alert"><h1>Gagal memuat data pengelola</h1>
        <p>${e(galatAdmin)}</p>
        <div class="aksi">
          <button class="tombol utama" type="button" data-portal="ulang-admin">Coba muat lagi</button>
          <button class="tombol" type="button" data-portal="keluar-pengelola">Keluar</button>
        </div></div></div>`;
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
                       <label class="cek-baris"><input type="checkbox" name="sorotan"> Tampilkan di carousel Sorotan Beranda</label>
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
      const opsiJenis = (dataAdmin.opsi && dataAdmin.opsi.jenis) || OPSI_BAWAAN.jenis;
      const opsiKat = (dataAdmin.opsi && dataAdmin.opsi.kategori) || OPSI_BAWAAN.kategori;
      const blokImpor = modeAlatKoleksi === 'impor' ? (() => {
        const pr = imporState.pratinjau;
        const bw = imporState.bawaan;
        const bidang = [
          ['judul', 'Judul dokumen (wajib)'],
          ['link_file', 'Tautan / Upload PDF Drive'],
          ['penulis', 'Penulis'],
          ['tahun', 'Tahun terbit'],
          ['jenis', 'Jenis dokumen'],
          ['kategori', 'Kategori topik'],
          ['kata_kunci', 'Kata kunci'],
          ['abstrak', 'Abstrak']
        ];
        return `<section class="panel-form form-portal">
          <div class="portal-kepala">
            <div>
              <h3>Impor Batch dari Google Form / Google Sheets</h3>
              <p class="catatan">Tempel tautan Google Sheets hasil Google Form (pastikan sudah dibagikan minimal Viewer ke akun perpustakaan). PDF otomatis dipindah atau disalin ke folder Koleksi PDF (Dibatasi).</p>
            </div>
            <button class="tombol kecil" type="button" data-portal="tutup-alat-koleksi">Tutup</button>
          </div>
          <form class="form-portal" data-portal="pratinjau-impor">
            <div class="grid-form">
              <div class="medan penuh"><label for="imp-sumber">Tautan atau ID Google Sheets</label>
                <input id="imp-sumber" name="sumber" required value="${e(imporState.sumber)}" placeholder="https://docs.google.com/spreadsheets/d/..."></div>
              <div class="medan"><label for="imp-status">Status bawaan hasil impor</label>
                <select id="imp-status" name="status">
                  <option value="Terbit"${bw.status !== 'Draft' ? ' selected' : ''}>Terbit (siap tayang saat Terbitkan katalog)</option>
                  <option value="Draft"${bw.status === 'Draft' ? ' selected' : ''}>Draft (periksa dulu di Sheets/web)</option>
                </select></div>
              <div class="medan"><label for="imp-tahun">Tahun bawaan (bila kolom tahun kosong)</label>
                <input id="imp-tahun" name="tahun" type="number" min="1900" max="2100" value="${e(bw.tahun)}"></div>
              <div class="medan"><label for="imp-jenis">Jenis bawaan</label>
                <select id="imp-jenis" name="jenis"><option value="">Ikuti isi Sheet</option>
                ${opsiJenis.map((o) => `<option${bw.jenis === o ? ' selected' : ''}>${e(o)}</option>`).join('')}</select></div>
              <div class="medan"><label for="imp-kat">Kategori bawaan</label>
                <select id="imp-kat" name="kategori"><option value="">Ikuti isi Sheet</option>
                ${opsiKat.map((o) => `<option${bw.kategori === o ? ' selected' : ''}>${e(o)}</option>`).join('')}</select></div>
            </div>
            <div class="aksi">
              <button class="tombol utama" type="submit"${imporState.sibuk ? ' disabled' : ''}>${imporState.sibuk ? 'Memproses...' : 'Baca & pratinjau'}</button>
            </div>
          </form>
          ${pr ? `<div class="kotak-pratinjau">
            <div class="portal-kepala">
              <div>
                <strong>${e(pr.nama_spreadsheet)}</strong>
                <p class="catatan">Tab aktif: ${e(pr.sheet_aktif)} · Total ${pr.ringkasan.total} baris</p>
              </div>
              ${pr.sheets.length > 1 ? `<div class="medan-inline">
                <label for="imp-sheet">Pilih tab Sheet</label>
                <select id="imp-sheet" data-portal="ganti-sheet-impor">
                  ${pr.sheets.map((nm) => `<option value="${e(nm)}"${nm === pr.sheet_aktif ? ' selected' : ''}>${e(nm)}</option>`).join('')}
                </select>
              </div>` : ''}
            </div>
            <div class="ringkas-batch">
              <span class="lencana st-aktif">Siap diimpor: ${pr.ringkasan.siap}</span>
              <span class="lencana st-netral">Duplikat dilewati: ${pr.ringkasan.duplikat}</span>
              <span class="lencana st-tunggu">Tidak lengkap: ${pr.ringkasan.tidak_lengkap}</span>
            </div>
            <details class="skenario-item">
              <summary>Sesuaikan pemetaan kolom (deteksi otomatis)</summary>
              <div class="grid-form" style="padding-bottom:.85rem">
                ${bidang.map(([k, lbl]) => `
                  <div class="medan"><label for="peta-${k}">${lbl}</label>
                    <select id="peta-${k}" data-portal="ubah-peta-impor" data-bidang="${k}">
                      <option value="-1">Tidak dipakai / pakai bawaan</option>
                      ${pr.headers.map((h, i) => `<option value="${i}"${pr.peta[k] === i ? ' selected' : ''}>Kolom ${i + 1}: ${e(h)}</option>`).join('')}
                    </select></div>`).join('')}
              </div>
              <div class="aksi" style="padding-bottom:.85rem">
                <button class="tombol kecil" type="button" data-portal="ulang-pratinjau-impor"${imporState.sibuk ? ' disabled' : ''}>Perbarui pratinjau dengan pemetaan ini</button>
              </div>
            </details>
            ${pr.contoh && pr.contoh.length ? `<div class="tabel-gulir"><table class="tabel">
              <thead><tr><th>Baris</th><th>Judul &amp; Penulis</th><th>Tahun &amp; Jenis</th><th>Hasil cek</th></tr></thead>
              <tbody>${pr.contoh.map((it) => `
                <tr>
                  <td>${it.baris}</td>
                  <td><strong>${e(it.judul || '(tanpa judul)')}</strong><br><span class="catatan">${e(it.penulis || '-')}</span></td>
                  <td>${e(it.tahun || '-')}<br><span class="catatan">${e(it.jenis || '-')}</span></td>
                  <td>${it.status_impor === 'siap'
                    ? '<span class="lencana st-aktif">Siap</span>'
                    : it.status_impor === 'duplikat'
                      ? `<span class="lencana st-netral">Duplikat</span><br><span class="catatan">${e(it.alasan)}</span>`
                      : `<span class="lencana st-tunggu">Lewati</span><br><span class="catatan">${e(it.alasan)}</span>`}</td>
                </tr>`).join('')}</tbody>
            </table></div>` : ''}
            <div class="aksi">
              <button class="tombol utama" type="button" data-portal="jalankan-impor"${imporState.sibuk || !pr.ringkasan.siap ? ' disabled' : ''}>
                ${imporState.sibuk ? 'Mengimpor ke Koleksi...' : `Impor ${Math.min(pr.ringkasan.siap, 50)} dokumen ke Koleksi${pr.ringkasan.siap > 50 ? ' (batch pertama)' : ''}`}
              </button>
            </div>
          </div>` : ''}
          ${imporState.hasil ? `<div class="info-kotak">
            <p><strong>Hasil impor batch:</strong> ${imporState.hasil.berhasil} berhasil masuk ke Koleksi, ${imporState.hasil.duplikat} duplikat dilewati, ${imporState.hasil.tidak_lengkap} tidak lengkap${imporState.hasil.gagal ? ', ' + imporState.hasil.gagal + ' gagal akses file' : ''}.${imporState.hasil.sisa ? ` Masih ada ${imporState.hasil.sisa} baris siap lagi, klik Impor sekali lagi untuk melanjutkan.` : ' Klik Terbitkan katalog ke website agar tampil ke pengunjung.'}</p>
            ${imporState.hasil.rincian_gagal && imporState.hasil.rincian_gagal.length
              ? `<ul>${imporState.hasil.rincian_gagal.map((g) => `<li>${e(g)}</li>`).join('')}</ul>` : ''}
          </div>` : ''}
        </section>`;
      })() : '';

      const blokMulti = modeAlatKoleksi === 'multi' ? (() => {
        const bw = multiState.bawaan;
        const siapJml = multiState.antrean.filter((x) => x.status === 'siap' || x.status === 'gagal').length;
        return `<section class="panel-form form-portal">
          <div class="portal-kepala">
            <div>
              <h3>Upload banyak PDF sekaligus</h3>
              <p class="catatan">Atur nilai bawaan sekali, pilih beberapa file PDF (maks 12 MB/file), sesuaikan judul/penulis bila perlu, lalu unggah berurutan ke folder Koleksi PDF.</p>
            </div>
            <button class="tombol kecil" type="button" data-portal="tutup-alat-koleksi"${multiState.jalan ? ' disabled' : ''}>Tutup</button>
          </div>
          <div class="grid-form">
            <div class="medan"><label for="m-status">Status dokumen</label>
              <select id="m-status" data-portal="ubah-bawaan-multi" data-k="status"${multiState.jalan ? ' disabled' : ''}>
                <option value="Terbit"${bw.status !== 'Draft' ? ' selected' : ''}>Terbit</option>
                <option value="Draft"${bw.status === 'Draft' ? ' selected' : ''}>Draft</option>
              </select></div>
            <div class="medan"><label for="m-tahun">Tahun terbit bawaan</label>
              <input id="m-tahun" type="number" min="1900" max="2100" value="${e(bw.tahun)}" data-portal="ubah-bawaan-multi" data-k="tahun"${multiState.jalan ? ' disabled' : ''}></div>
            <div class="medan"><label for="m-jenis">Jenis dokumen</label>
              <select id="m-jenis" data-portal="ubah-bawaan-multi" data-k="jenis"${multiState.jalan ? ' disabled' : ''}>
                <option value="">Pilih jenis</option>
                ${opsiJenis.map((o) => `<option${bw.jenis === o ? ' selected' : ''}>${e(o)}</option>`).join('')}
              </select></div>
            <div class="medan"><label for="m-kat">Kategori topik</label>
              <select id="m-kat" data-portal="ubah-bawaan-multi" data-k="kategori"${multiState.jalan ? ' disabled' : ''}>
                <option value="">Pilih kategori</option>
                ${opsiKat.map((o) => `<option${bw.kategori === o ? ' selected' : ''}>${e(o)}</option>`).join('')}
              </select></div>
          </div>
          <div class="alat-drive">
            <label class="tombol">
              <span>Pilih file PDF (bisa pilih banyak sekaligus)</span>
              <input type="file" accept="application/pdf,.pdf" multiple data-portal="pilih-multi-pdf" hidden${multiState.jalan ? ' disabled' : ''}>
            </label>
            ${multiState.antrean.length && !multiState.jalan ? '<button class="tombol kecil" type="button" data-portal="bersih-multi-pdf">Bersihkan daftar</button>' : ''}
          </div>
          ${multiState.progres ? `<p class="catatan" aria-live="polite"><strong>${e(multiState.progres)}</strong></p>` : ''}
          ${multiState.antrean.length ? `<div class="tabel-gulir"><table class="tabel">
            <thead><tr><th>File &amp; Judul dokumen</th><th>Penulis (opsional)</th><th>Status</th><th></th></tr></thead>
            <tbody>${multiState.antrean.map((it, i) => `
              <tr>
                <td>
                  <input type="text" value="${e(it.judul)}" aria-label="Judul untuk ${e(it.nama)}" data-portal="edit-multi-item" data-idx="${i}" data-k="judul"${multiState.jalan || it.status === 'ok' ? ' disabled' : ''}>
                  <span class="catatan">${e(it.nama)} · ${e(formatUkuran(it.file.size))}</span>
                </td>
                <td>
                  <input type="text" value="${e(it.penulis)}" aria-label="Penulis untuk ${e(it.nama)}" placeholder="Nama penulis" data-portal="edit-multi-item" data-idx="${i}" data-k="penulis"${multiState.jalan || it.status === 'ok' ? ' disabled' : ''}>
                </td>
                <td>
                  ${it.status === 'ok' ? '<span class="lencana st-aktif">Tersimpan</span>'
                    : it.status === 'proses' ? '<span class="lencana st-tunggu">Mengunggah...</span>'
                    : it.status === 'gagal' ? `<span class="lencana st-mati">Gagal</span><br><span class="catatan">${e(it.pesan)}</span>`
                    : '<span class="lencana st-netral">Siap</span>'}
                </td>
                <td>${!multiState.jalan && it.status !== 'ok' ? `<button class="tombol kecil" type="button" data-portal="hapus-multi-item" data-idx="${i}">Hapus</button>` : ''}</td>
              </tr>`).join('')}</tbody>
          </table></div>
          <div class="aksi">
            <button class="tombol utama" type="button" data-portal="mulai-multi-upload"${multiState.jalan || !siapJml ? ' disabled' : ''}>
              ${multiState.jalan ? 'Sedang mengunggah...' : `Unggah & simpan ${siapJml} dokumen`}
            </button>
          </div>` : ''}
        </section>`;
      })() : '';

      isiTab = `
        <div class="baris-alat">
          <div class="medan-inline lebar">
            <label for="cari-kol-admin">Cari koleksi</label>
            <input id="cari-kol-admin" type="search" value="${e(cariKoleksiAdmin)}" data-portal="cari-koleksi" placeholder="Kode, judul, penulis">
          </div>
          <div class="aksi">
            <button class="tombol utama" type="button" data-portal="tambah-dok">${d ? 'Tutup formulir' : 'Tambah dokumen'}</button>
            <button class="tombol" type="button" data-portal="buka-multi-upload">${modeAlatKoleksi === 'multi' ? 'Tutup multi-upload' : 'Upload banyak PDF'}</button>
            <button class="tombol" type="button" data-portal="buka-impor-sheet">${modeAlatKoleksi === 'impor' ? 'Tutup impor Sheet' : 'Impor Google Form / Sheets'}</button>
          </div>
        </div>
        ${blokImpor}
        ${blokMulti}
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
            <label class="cek-baris penuh"><input type="checkbox" name="sorotan"${d.sorotan ? ' checked' : ''}> Tampilkan di carousel Sorotan Beranda</label>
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
                  <td><strong>${e(x.judul)}</strong><br><span class="catatan">${e(x.id || 'Baru')} · ${e(x.penulis || 'Tanpa penulis')}</span></td>
                  <td>${e(x.jenis || '-')}<br><span class="catatan">${e(x.tahun || 't.t.')}${x.kategori ? ' · ' + e(x.kategori) : ''}</span></td>
                  <td>${labelStatus(x.status)}</td>
                  <td class="sel-aksi">
                    <button class="tombol kecil" type="button" data-portal="toggle-sorotan" data-id="${e(x.id)}" data-nilai="${x.sorotan ? '0' : '1'}" aria-pressed="${x.sorotan ? 'true' : 'false'}">${x.sorotan ? 'Di sorotan' : 'Jadikan sorotan'}</button>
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
            <input type="text" id="baru-${grup}" placeholder="${placeholder}" maxlength="80" aria-label="Tambah ${judulBlok}">
            <button class="tombol kecil" type="button" data-portal="tambah-kat-item" data-grup="${grup}">Tambah</button>
          </div>
        </section>`;
      isiTab = `
        <p class="sub">Tambah, ubah nama, atau hapus pilihan Jenis dokumen dan Kategori topik. Perubahan langsung sinkron ke tab Kategori di Google Sheets dan seluruh formulir.</p>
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
                ${lap.terpotong ? '<p class="catatan non-cetak">Rentang melebihi 400 hari. Hanya 400 hari pertama yang ditampilkan.</p>' : ''}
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
                    : '<p class="catatan">Belum ada aktivitas terekam pada periode ini.</p>'}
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
          <div><dt>Folder karantina setoran</dt><dd>${pg.folder_setoran_siap ? 'Terhubung terpisah' : 'Belum diisi terpisah (wajib diatur sebelum unggah peserta aktif)'}</dd></div>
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
    const wadah = wadahAng || wadahAdmin;
    if (!wadah) return;
    const mode = wadahAng ? 'anggota' : 'pengelola';

    gisCallbackAktif = async (resp) => {
      const p = document.querySelector(mode === 'anggota' ? '#pesan-anggota' : '#pesan-pengelola');
      if (p) p.textContent = mode === 'anggota' ? 'Memeriksa status keanggotaan...' : 'Memverifikasi akun pengelola...';
      try {
        if (mode === 'anggota') {
          const r = await kirimApi(s.api_url, 'status_anggota', { id_token: resp.credential });
          simpanSesiAnggota({ id_token: resp.credential, anggota: r.anggota });
          dataSetoranSaya = null;
          rerender();
        } else {
          const r = await kirimApi(s.api_url, 'masuk_pengelola', { id_token: resp.credential });
          simpanSesiAdmin({ admin_token: r.admin_token, nama: r.nama, email: r.email });
          resetStateAdmin();
          await muatRingkasanAdmin(K, rerender, toast);
        }
      } catch (err) {
        if (p) p.textContent = err.message;
      }
    };

    muatGis().then((google) => {
      if (!wadah.isConnected) return;
      if (gisClientIdInit !== s.google_client_id) {
        google.accounts.id.initialize({
          client_id: s.google_client_id,
          callback: (resp) => gisCallbackAktif && gisCallbackAktif(resp)
        });
        gisClientIdInit = s.google_client_id;
      }
      wadah.innerHTML = '';
      const tema = document.documentElement.dataset.tema === 'gelap' ? 'filled_black' : 'outline';
      google.accounts.id.renderButton(wadah, { theme: tema, size: 'large', text: 'signin_with', locale: 'id' });
    }).catch((err) => {
      const p = document.querySelector('#pesan-anggota, #pesan-pengelola');
      if (p) p.textContent = err.message;
    });
  }

  async function muatSetoranAnggota(K, rerender, toast) {
    const sesi = ambilSesiAnggota();
    if (!sesi || sesi.anggota.status !== 'Aktif' || dataSetoranSaya || sedangMuatSetoran) return;
    sedangMuatSetoran = true;
    try {
      dataSetoranSaya = await kirimApi(K.situs.api_url, 'daftar_setoran_saya', { id_token: sesi.id_token });
      sedangMuatSetoran = false;
      if (!bukaFormUnggah) rerender();
    } catch (err) {
      sedangMuatSetoran = false;
      if (err.kode === 'AUTH_EXPIRED') {
        simpanSesiAnggota(null);
        dataSetoranSaya = null;
        if (toast) toast('Sesi Google berakhir. Silakan masuk ulang.');
        return rerender();
      }
      dataSetoranSaya = { setoran: [], opsi: OPSI_BAWAAN };
      if (!bukaFormUnggah) rerender();
    }
  }

  async function muatRingkasanAdmin(K, rerender, toast) {
    const sesi = ambilSesiAdmin();
    if (!sesi || dataAdmin || sedangMuatAdmin) return;
    sedangMuatAdmin = true;
    galatAdmin = '';
    try {
      dataAdmin = await kirimApi(K.situs.api_url, 'ringkasan_pengelola', { admin_token: sesi.admin_token });
      sedangMuatAdmin = false;
      rerender();
    } catch (err) {
      sedangMuatAdmin = false;
      if (err.kode === 'AUTH_EXPIRED') {
        simpanSesiAdmin(null);
        resetStateAdmin();
        toast(err.message);
      } else {
        galatAdmin = err.message;
      }
      rerender();
    }
  }

  async function muatLaporanAdmin(K, rerender, toast) {
    const sesi = ambilSesiAdmin();
    if (!sesi || sedangMuatLaporan) return;
    sedangMuatLaporan = true;
    rerender();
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
      if (err.kode === 'AUTH_EXPIRED') { simpanSesiAdmin(null); resetStateAdmin(); }
      toast(err.message);
      rerender();
    }
  }

  function tanganiAksi(main, getK, rerender, toast) {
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

    main.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-portal]');
      if (!b || b.tagName !== 'BUTTON') return;
      const K = getK();
      const aksi = b.dataset.portal;

      if (aksi === 'hapus-markah') { toggleMarkah(b.dataset.id); toast('Dihapus dari daftar baca'); return rerender(); }
      if (aksi === 'toggle-unggah') { bukaFormUnggah = !bukaFormUnggah; return rerender(); }
      if (aksi === 'keluar-anggota') { simpanSesiAnggota(null); dataSetoranSaya = null; bukaFormUnggah = false; toast('Berhasil keluar'); return rerender(); }
      if (aksi === 'keluar-pengelola') { simpanSesiAdmin(null); resetStateAdmin(); toast('Berhasil keluar dari panel pengelola'); return rerender(); }
      if (aksi === 'ulang-admin') { galatAdmin = ''; return muatRingkasanAdmin(K, rerender, toast); }
      if (aksi === 'tab') {
        tabAdmin = b.dataset.tab;
        konfirmHapus = '';
        bukaPemilihDrive = false;
        if (tabAdmin === 'laporan' && !dataLaporan) { muatLaporanAdmin(K, rerender, toast); return; }
        return rerender();
      }
      if (aksi === 'tambah-dok') {
        editDok = editDok ? null : { id: '', status: 'Draft', tahun: new Date().getFullYear() };
        modeAlatKoleksi = '';
        bukaPemilihDrive = false;
        return rerender();
      }
      if (aksi === 'buka-impor-sheet') {
        modeAlatKoleksi = modeAlatKoleksi === 'impor' ? '' : 'impor';
        editDok = null;
        bukaPemilihDrive = false;
        return rerender();
      }
      if (aksi === 'buka-multi-upload') {
        modeAlatKoleksi = modeAlatKoleksi === 'multi' ? '' : 'multi';
        editDok = null;
        bukaPemilihDrive = false;
        return rerender();
      }
      if (aksi === 'tutup-alat-koleksi') { modeAlatKoleksi = ''; return rerender(); }
      if (aksi === 'batal-dok') { editDok = null; bukaPemilihDrive = false; return rerender(); }
      if (aksi === 'edit-dok') {
        const found = dataAdmin.koleksi.find((x) => x.id === b.dataset.id);
        if (found) { editDok = { ...found }; modeAlatKoleksi = ''; bukaPemilihDrive = false; rerender(); }
        return;
      }

      const sesi = ambilSesiAdmin();
      if (!sesi) return;

      if (aksi === 'ulang-pratinjau-impor' && imporState.sumber) {
        imporState.sibuk = true;
        imporState.hasil = null;
        rerender();
        try {
          imporState.pratinjau = await kirimApi(K.situs.api_url, 'pratinjau_impor_sheet', {
            admin_token: sesi.admin_token,
            sumber: imporState.sumber,
            nama_sheet: imporState.nama_sheet,
            peta: imporState.peta,
            bawaan: imporState.bawaan
          });
          imporState.peta = { ...imporState.pratinjau.peta };
          imporState.nama_sheet = imporState.pratinjau.sheet_aktif;
        } catch (err) { toast(err.message); }
        imporState.sibuk = false;
        return rerender();
      }

      if (aksi === 'jalankan-impor' && imporState.pratinjau) {
        imporState.sibuk = true;
        rerender();
        try {
          const r = await kirimApi(K.situs.api_url, 'impor_koleksi_sheet', {
            admin_token: sesi.admin_token,
            sumber: imporState.sumber,
            nama_sheet: imporState.nama_sheet,
            peta: imporState.peta,
            bawaan: imporState.bawaan
          });
          imporState.hasil = r;
          dataAdmin = await kirimApi(K.situs.api_url, 'ringkasan_pengelola', { admin_token: sesi.admin_token });
          imporState.pratinjau = await kirimApi(K.situs.api_url, 'pratinjau_impor_sheet', {
            admin_token: sesi.admin_token,
            sumber: imporState.sumber,
            nama_sheet: imporState.nama_sheet,
            peta: imporState.peta,
            bawaan: imporState.bawaan
          });
          toast(`${r.berhasil} dokumen berhasil diimpor ke Koleksi`);
        } catch (err) { toast(err.message); }
        imporState.sibuk = false;
        return rerender();
      }

      if (aksi === 'hapus-multi-item') {
        multiState.antrean.splice(Number(b.dataset.idx), 1);
        return rerender();
      }
      if (aksi === 'bersih-multi-pdf') {
        multiState.antrean = [];
        multiState.progres = '';
        return rerender();
      }
      if (aksi === 'mulai-multi-upload') {
        const target = multiState.antrean.filter((x) => x.status === 'siap' || x.status === 'gagal');
        if (!target.length || multiState.jalan) return;
        multiState.jalan = true;
        let okCount = 0, failCount = 0;
        for (let i = 0; i < target.length; i++) {
          const it = target[i];
          it.status = 'proses';
          it.pesan = '';
          multiState.progres = `Mengunggah ${i + 1} dari ${target.length}: ${it.nama}...`;
          rerender();
          try {
            const pdf_base64 = await bacaFileBase64(it.file);
            const up = await kirimApi(K.situs.api_url, 'unggah_pdf_pengelola', {
              admin_token: sesi.admin_token, nama_file: it.nama, pdf_base64
            });
            await kirimApi(K.situs.api_url, 'simpan_koleksi', {
              admin_token: sesi.admin_token,
              dokumen: {
                id: '',
                status: multiState.bawaan.status,
                judul: (it.judul || it.nama.replace(/\.pdf$/i, '')).trim(),
                penulis: (it.penulis || '').trim(),
                tahun: Number(multiState.bawaan.tahun) || new Date().getFullYear(),
                jenis: multiState.bawaan.jenis,
                kategori: multiState.bawaan.kategori,
                kata_kunci: '',
                abstrak: '',
                link_file: up.link,
                sorotan: false
              }
            });
            it.status = 'ok';
            okCount++;
          } catch (err) {
            it.status = 'gagal';
            it.pesan = err.message;
            failCount++;
            if (err.kode === 'AUTH_EXPIRED') { simpanSesiAdmin(null); resetStateAdmin(); toast(err.message); return rerender(); }
          }
        }
        multiState.jalan = false;
        multiState.progres = `Selesai: ${okCount} dokumen tersimpan${failCount ? ', ' + failCount + ' gagal' : ''}. Klik Terbitkan katalog ke website agar tampil.`;
        try { dataAdmin = await kirimApi(K.situs.api_url, 'ringkasan_pengelola', { admin_token: sesi.admin_token }); } catch {}
        toast(`${okCount} dokumen berhasil diunggah`);
        return rerender();
      }

      if (aksi === 'muat-file-drive') {
        simpanDraftFormDok();
        bukaPemilihDrive = !bukaPemilihDrive;
        if (!bukaPemilihDrive) return rerender();
        daftarFileDrive = null;
        rerender();
        try {
          daftarFileDrive = (await kirimApi(K.situs.api_url, 'daftar_file_drive', { admin_token: sesi.admin_token })).files;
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
        if (editDok) { editDok.link_file = link; if (!editDok.judul && nama) editDok.judul = nama; }
        bukaPemilihDrive = false;
        toast('File Drive dipilih');
        return rerender();
      }

      if (aksi === 'toggle-sorotan') {
        const id = b.dataset.id;
        const nilai = b.dataset.nilai === '1';
        b.disabled = true;
        try {
          await kirimApi(K.situs.api_url, 'toggle_sorotan', { admin_token: sesi.admin_token, id, sorotan: nilai });
          const target = dataAdmin.koleksi.find((x) => x.id === id);
          if (target) target.sorotan = nilai;
          toast(nilai ? 'Masuk carousel Sorotan. Klik Terbitkan katalog untuk tayang.' : 'Dilepas dari Sorotan. Klik Terbitkan katalog untuk memperbarui.');
          rerender();
        } catch (err) { b.disabled = false; toast(err.message); }
        return;
      }

      if (aksi === 'tambah-kat-item') {
        const grup = b.dataset.grup;
        const inp = document.querySelector('#baru-' + grup);
        const val = inp ? inp.value.trim() : '';
        if (!val) return;
        const lain = grup === 'jenis' ? 'kategori' : 'jenis';
        const inpLain = document.querySelector('#baru-' + lain);
        const simpanLain = inpLain ? inpLain.value : '';
        draftKategori[grup].push(val);
        rerender();
        const elLain = document.querySelector('#baru-' + lain);
        if (elLain && simpanLain) elLain.value = simpanLain;
        return;
      }

      if (aksi === 'hapus-kat-item') { draftKategori[b.dataset.grup].splice(Number(b.dataset.idx), 1); return rerender(); }
      if (aksi === 'reset-kategori') { draftKategori = null; return rerender(); }

      if (aksi === 'simpan-kategori') {
        b.disabled = true;
        try {
          const r = await kirimApi(K.situs.api_url, 'simpan_kategori', {
            admin_token: sesi.admin_token, jenis: draftKategori.jenis, kategori: draftKategori.kategori
          });
          dataAdmin.opsi = r.opsi;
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
          const r = await kirimApi(K.situs.api_url, 'ubah_status_anggota', { admin_token: sesi.admin_token, email, status });
          const target = dataAdmin.anggota.find((x) => x.email === email);
          if (target) { target.status = r.status; target.akses_drive = r.akses_drive; target.catatan = r.catatan; }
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
          await kirimApi(K.situs.api_url, 'hapus_koleksi', { admin_token: sesi.admin_token, id });
          dataAdmin.koleksi = dataAdmin.koleksi.filter((x) => x.id !== id);
          konfirmHapus = '';
          toast(`Dokumen ${id} dihapus dari katalog (file PDF di Drive dapat dihapus manual jika rahasia)`);
          rerender();
        } catch (err) { b.disabled = false; toast(err.message); }
        return;
      }

      if (aksi === 'terbitkan') {
        b.disabled = true;
        b.textContent = 'Menerbitkan...';
        try {
          const r = await kirimApi(K.situs.api_url, 'terbitkan_katalog', { admin_token: sesi.admin_token });
          toast(r.pesan);
        } catch (err) { toast(err.message); }
        return rerender();
      }

      if (aksi === 'periksa-izin') {
        b.disabled = true;
        try {
          hasilIzin = (await kirimApi(K.situs.api_url, 'periksa_izin', { admin_token: sesi.admin_token })).masalah;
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
      if (t.dataset.portal === 'ubah-peta-impor' && imporState.peta) {
        imporState.peta[t.dataset.bidang] = Number(t.value);
      }
      if (t.dataset.portal === 'ganti-sheet-impor' && imporState.sumber) {
        const sesi = ambilSesiAdmin();
        if (!sesi) return;
        imporState.nama_sheet = t.value;
        imporState.peta = null;
        imporState.sibuk = true;
        imporState.hasil = null;
        rerender();
        try {
          imporState.pratinjau = await kirimApi(K.situs.api_url, 'pratinjau_impor_sheet', {
            admin_token: sesi.admin_token,
            sumber: imporState.sumber,
            nama_sheet: imporState.nama_sheet,
            bawaan: imporState.bawaan
          });
          imporState.peta = { ...imporState.pratinjau.peta };
        } catch (err) { toast(err.message); }
        imporState.sibuk = false;
        rerender();
      }
      if (t.dataset.portal === 'ubah-bawaan-multi') {
        multiState.bawaan[t.dataset.k] = t.dataset.k === 'tahun' ? Number(t.value) : t.value;
      }
      if (t.dataset.portal === 'pilih-multi-pdf') {
        const files = [...(t.files || [])];
        let ditolak = 0;
        files.forEach((file) => {
          const galat = cekPdf(file);
          if (galat) { ditolak++; return; }
          const saran = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
          multiState.antrean.push({
            id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
            file, nama: file.name, judul: saran || file.name, penulis: '', status: 'siap', pesan: ''
          });
        });
        if (ditolak) toast(`${ditolak} file dilewati (bukan PDF atau ukuran > 12 MB)`);
        t.value = '';
        rerender();
      }
      if (t.dataset.portal === 'upload-pdf-admin') {
        const sesi = ambilSesiAdmin();
        const file = t.files && t.files[0];
        const info = document.querySelector('#pesan-drive-dok');
        if (!sesi || !file) return;
        const galat = cekPdf(file);
        if (galat) { if (info) info.textContent = galat; t.value = ''; return; }
        if (info) info.textContent = 'Mengunggah PDF ke folder Koleksi PDF...';
        try {
          const pdf_base64 = await bacaFileBase64(file);
          const r = await kirimApi(K.situs.api_url, 'unggah_pdf_pengelola', {
            admin_token: sesi.admin_token, nama_file: file.name, pdf_base64
          });
          const fLink = document.querySelector('#d-file');
          const fJudul = document.querySelector('#d-judul');
          const saran = r.nama.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
          if (fLink) fLink.value = r.link;
          if (fJudul && !fJudul.value.trim() && saran) fJudul.value = saran;
          simpanDraftFormDok();
          if (editDok) { editDok.link_file = r.link; if (!editDok.judul && saran) editDok.judul = saran; }
          if (info) info.textContent = 'PDF tersimpan di folder Koleksi PDF: ' + r.nama;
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
        simpanDraftFormDok();
        cariKoleksiAdmin = t.value;
        const pos = t.selectionStart;
        rerender();
        const el = document.querySelector('#cari-kol-admin');
        if (el) { el.focus(); el.setSelectionRange(pos, pos); }
      }
      if (t.dataset.portal === 'ubah-kat-item' && draftKategori) {
        draftKategori[t.dataset.grup][Number(t.dataset.idx)] = t.value;
      }
      if (t.dataset.portal === 'edit-multi-item') {
        const item = multiState.antrean[Number(t.dataset.idx)];
        if (item) item[t.dataset.k] = t.value;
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
        return muatLaporanAdmin(K, rerender, toast);
      }

      if (aksi === 'pratinjau-impor') {
        const sesi = ambilSesiAdmin();
        if (!sesi) return;
        imporState.sumber = (f.sumber || '').trim();
        imporState.bawaan = {
          status: f.status === 'Draft' ? 'Draft' : 'Terbit',
          tahun: Number(f.tahun) || new Date().getFullYear(),
          jenis: f.jenis || '',
          kategori: f.kategori || ''
        };
        imporState.nama_sheet = '';
        imporState.peta = null;
        imporState.hasil = null;
        imporState.sibuk = true;
        rerender();
        try {
          imporState.pratinjau = await kirimApi(K.situs.api_url, 'pratinjau_impor_sheet', {
            admin_token: sesi.admin_token,
            sumber: imporState.sumber,
            bawaan: imporState.bawaan
          });
          imporState.peta = { ...imporState.pratinjau.peta };
          imporState.nama_sheet = imporState.pratinjau.sheet_aktif;
        } catch (err) {
          imporState.pratinjau = null;
          toast(err.message);
        }
        imporState.sibuk = false;
        return rerender();
      }

      if (aksi === 'daftar-anggota') {
        const sesi = ambilSesiAnggota();
        if (!sesi) return;
        btn.disabled = true;
        try {
          const r = await kirimApi(K.situs.api_url, 'daftar_anggota', { id_token: sesi.id_token, nama: f.nama, unit: f.unit });
          simpanSesiAnggota({ ...sesi, anggota: r.anggota });
          toast('Pendaftaran terkirim');
          rerender();
        } catch (err) {
          if (err.kode === 'AUTH_EXPIRED') {
            simpanSesiAnggota(null);
            toast('Sesi Google berakhir. Silakan masuk ulang.');
            return rerender();
          }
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
        const galat = cekPdf(file);
        if (galat) { if (pesan) pesan.textContent = galat; return; }
        btn.disabled = true;
        btn.textContent = 'Mengunggah PDF...';
        if (pesan) pesan.textContent = 'Mengirim file ke perpustakaan, mohon tunggu sebentar...';
        try {
          const pdf_base64 = await bacaFileBase64(file);
          const r = await kirimApi(K.situs.api_url, 'unggah_setoran', {
            id_token: sesi.id_token, judul: f.judul, penulis: f.penulis, tahun: Number(f.tahun),
            jenis: f.jenis, kategori: f.kategori, kata_kunci: f.kata_kunci, abstrak: f.abstrak,
            nama_file: file.name, pdf_base64
          });
          dataSetoranSaya = { setoran: r.setoran, opsi: r.opsi };
          bukaFormUnggah = false;
          toast('Karya berhasil dikirim dan menunggu persetujuan pustakawan');
          rerender();
        } catch (err) {
          if (err.kode === 'AUTH_EXPIRED') { simpanSesiAnggota(null); toast(err.message); return rerender(); }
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
          const r = await kirimApi(K.situs.api_url, 'proses_setoran', {
            admin_token: sesi.admin_token, id_setoran, keputusan, catatan, sorotan
          });
          dataAdmin = await kirimApi(K.situs.api_url, 'ringkasan_pengelola', { admin_token: sesi.admin_token });
          toast(keputusan === 'Setujui'
            ? `Disetujui sebagai ${r.id_koleksi}. Klik Terbitkan katalog agar tampil di website.`
            : `Setoran ${id_setoran} ditolak.`);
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
          simpanSesiAdmin({ admin_token: r.admin_token, nama: r.nama, email: r.email });
          resetStateAdmin();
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
          await kirimApi(K.situs.api_url, 'simpan_koleksi', { admin_token: sesi.admin_token, dokumen: dok });
          dataAdmin = await kirimApi(K.situs.api_url, 'ringkasan_pengelola', { admin_token: sesi.admin_token });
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
    adaDiMarkah, toggleMarkah, ambilSesiAnggota, catatAktivitas,
    renderAnggota, renderPengelola, pasangGis, muatSetoranAnggota, muatRingkasanAdmin, tanganiAksi
  };
})(typeof window !== 'undefined' ? window : globalThis);
