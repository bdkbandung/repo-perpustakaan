/**
 * Repositori Perpustakaan BDK Bandung, sisi admin & API (Google Sheets + Apps Script).
 * Pengunjung katalog publik membaca catalog.json statis (tidak menyentuh script ini).
 * Script ini berjalan untuk:
 *   1. Menu "Repositori" di Google Sheets.
 *   2. Web App API (doPost) bagi halaman Anggota, Panel Pengelola, dan statistik ringan.
 */

var SHEET = {
  KOLEKSI: 'Koleksi',
  KATEGORI: 'Kategori',
  ANGGOTA: 'Anggota',
  SETORAN: 'Setoran',
  STATISTIK: 'Statistik',
  PENGELOLA: 'Pengelola',
  PENGATURAN: 'Pengaturan'
};

var KOLOM_KOLEKSI = ['id', 'status', 'judul', 'penulis', 'tahun', 'jenis', 'kategori',
  'kata_kunci', 'abstrak', 'link_file', 'sorotan', 'tgl_input'];
var KOLOM_ANGGOTA = ['email', 'nama', 'unit', 'status', 'akses_drive', 'tgl_daftar', 'catatan'];
var KOLOM_SETORAN = ['id_setoran', 'tgl_setor', 'email', 'nama_penyetor', 'judul', 'penulis',
  'tahun', 'jenis', 'kategori', 'kata_kunci', 'abstrak', 'file_id', 'nama_file', 'status', 'catatan_admin', 'id_koleksi'];
var KOLOM_STATISTIK = ['tanggal', 'sesi', 'pengunjung_unik', 'pembukaan', 'unduhan', 'pengunjung_ids', 'karya_json'];
var KOLOM_PENGELOLA = ['email', 'nama', 'status'];

var MAKS_PDF_BYTE = 12 * 1024 * 1024;
var MAKS_ANTREAN_ANGGOTA = 5;
var MAKS_SAMPUL_PER_TERBIT = 15;
var MAKS_IMPOR_PER_KLIK = 50;
var PUTARAN_HASH = 2000; // iterasi HMAC-SHA256 di V8 Apps Script (<120ms)

var PENGATURAN_AWAL = [
  ['nama_repo', 'Repositori Perpustakaan', 'Judul besar di beranda'],
  ['nama_instansi', 'Balai Diklat Keagamaan Bandung', 'Tampil di kepala dan kaki halaman'],
  ['alamat', 'Jl. Soekarno Hatta No. 716 Kota Bandung', 'Alamat kantor di kaki halaman'],
  ['deskripsi', 'Kumpulan laporan aktualisasi, aksi perubahan, dan karya tulis pegawai serta peserta pelatihan di lingkungan Balai Diklat Keagamaan Bandung.', 'Kalimat pembuka di beranda'],
  ['link_daftar', '', 'Opsional: link Google Form pendaftaran anggota'],
  ['email_kontak', '', 'Email perpustakaan untuk pertanyaan'],
  ['folder_koleksi_id', '', 'ID folder Drive tempat semua PDF koleksi (Dibatasi)'],
  ['folder_setoran_id', '', 'ID folder Drive karantina untuk unggahan peserta (wajib beda dari folder koleksi)'],
  ['sheet_form', '', 'Opsional: nama tab jawaban Google Form anggota'],
  ['github_repo', 'bdkbandung/repo-perpustakaan', 'Format: pemilik/nama-repo'],
  ['github_branch', 'main', ''],
  ['github_path', 'docs/data/catalog.json', 'Lokasi file katalog di repo'],
  ['api_url', '', 'URL Web App hasil Deploy > Aplikasi Web'],
  ['google_client_id', '', 'OAuth 2.0 Client ID (Web) dari Google Cloud Console']
];

var KATEGORI_AWAL = [
  ['Laporan Aktualisasi', 'Pengembangan SDM'],
  ['Aksi Perubahan', 'Pendidikan Agama'],
  ['Karya Tulis Ilmiah', 'Moderasi Beragama'],
  ['Modul dan Bahan Ajar', 'Ekoteologi'],
  ['', 'Tata Kelola dan Layanan']
];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Repositori')
    .addItem('Terbitkan katalog ke website', 'terbitkanKatalog')
    .addItem('Proses anggota (beri/cabut akses)', 'prosesAnggota')
    .addItem('Periksa izin file koleksi', 'periksaIzinFile')
    .addSeparator()
    .addItem('Siapkan sheet (sekali di awal)', 'siapkanSheet')
    .addItem('Simpan token GitHub', 'simpanTokenGitHub')
    .addItem('Atur akun pengelola (username & sandi)', 'aturAkunPengelola')
    .addToUi();
}

// ---------- Penyiapan ----------

function siapkanSheet() {
  var ss = SpreadsheetApp.getActive();

  var kat = ambilAtauBuat_(ss, SHEET.KATEGORI, ['jenis', 'kategori']);
  if (kat.getLastRow() < 2) kat.getRange(2, 1, KATEGORI_AWAL.length, 2).setValues(KATEGORI_AWAL);

  var kol = ambilAtauBuat_(ss, SHEET.KOLEKSI, KOLOM_KOLEKSI);
  var n = kol.getMaxRows() - 1;
  var c = function (nama) { return kol.getRange(2, KOLOM_KOLEKSI.indexOf(nama) + 1, n, 1); };
  c('status').setDataValidation(daftar_(['Draft', 'Terbit']));
  c('jenis').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(kat.getRange('A2:A'), true).build());
  c('kategori').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(kat.getRange('B2:B'), true).build());
  c('sorotan').insertCheckboxes();
  c('abstrak').setWrap(true);

  var ang = ambilAtauBuat_(ss, SHEET.ANGGOTA, KOLOM_ANGGOTA);
  ang.getRange(2, 4, ang.getMaxRows() - 1, 1).setDataValidation(daftar_(['Menunggu', 'Aktif', 'Nonaktif', 'Ditolak']));

  var str = ambilAtauBuat_(ss, SHEET.SETORAN, KOLOM_SETORAN);
  str.getRange(2, KOLOM_SETORAN.indexOf('status') + 1, str.getMaxRows() - 1, 1)
    .setDataValidation(daftar_(['Menunggu', 'Disetujui', 'Ditolak']));

  ambilAtauBuat_(ss, SHEET.STATISTIK, KOLOM_STATISTIK);

  var pgl = ambilAtauBuat_(ss, SHEET.PENGELOLA, KOLOM_PENGELOLA);
  pgl.getRange(2, 3, pgl.getMaxRows() - 1, 1).setDataValidation(daftar_(['Aktif', 'Nonaktif']));

  var pg = ambilAtauBuat_(ss, SHEET.PENGATURAN, ['kunci', 'nilai', 'keterangan']);
  if (pg.getLastRow() < 2) {
    pg.getRange(2, 1, PENGATURAN_AWAL.length, 3).setValues(PENGATURAN_AWAL);
  } else {
    var ada = {};
    pg.getDataRange().getValues().slice(1).forEach(function (r) { if (r[0]) ada[String(r[0]).trim()] = true; });
    var tambah = PENGATURAN_AWAL.filter(function (r) { return !ada[r[0]]; });
    if (tambah.length) pg.getRange(pg.getLastRow() + 1, 1, tambah.length, 3).setValues(tambah);
  }

  SpreadsheetApp.getUi().alert('Sheet siap. Lengkapi tab Pengaturan, tambah email admin di tab Pengelola, lalu simpan token GitHub.');
}

function simpanTokenGitHub() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Token GitHub', 'Tempel fine-grained token dengan izin Contents: Read and write untuk repo website.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK || !r.getResponseText().trim()) return;
  PropertiesService.getScriptProperties().setProperty('GITHUB_TOKEN', r.getResponseText().trim());
  ui.alert('Token tersimpan. Token tidak terlihat oleh pengguna lain di Sheets ini.');
}

function aturAkunPengelola() {
  var ui = SpreadsheetApp.getUi();
  var u = ui.prompt('Username pengelola', 'Masukkan username untuk masuk Panel Pengelola di website (minimal 4 huruf):', ui.ButtonSet.OK_CANCEL);
  if (u.getSelectedButton() !== ui.Button.OK) return;
  var user = u.getResponseText().trim().toLowerCase();
  if (user.length < 4) { ui.alert('Username minimal 4 karakter.'); return; }

  var p = ui.prompt('Kata sandi pengelola', 'Masukkan kata sandi baru (minimal 8 karakter):', ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK) return;
  var sandi = p.getResponseText();
  if (sandi.length < 8) { ui.alert('Kata sandi minimal 8 karakter.'); return; }

  var salt = Utilities.getUuid();
  var hash = buatHashSandi_(salt, sandi);
  // Rotasi SESSION_SECRET setiap ganti sandi agar sesi lama langsung dicabut (H-3).
  PropertiesService.getScriptProperties().setProperties({
    ADMIN_USER: user,
    ADMIN_SALT: salt,
    ADMIN_HASH: hash,
    SESSION_SECRET: Utilities.getUuid() + Utilities.getUuid()
  });
  ui.alert('Akun pengelola tersimpan aman dan semua sesi pengelola sebelumnya telah direset.');
}

// ---------- Web App API ----------

function doGet() {
  return responJson_({ ok: true, layanan: 'Repositori Perpustakaan BDK Bandung' });
}

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var aksi = String(req.aksi || '');
    var cfg = bacaPengaturan_();

    if (aksi === 'catat_aktivitas') return responJson_(apiCatatAktivitas_(req));
    if (aksi === 'status_anggota') return responJson_(apiStatusAnggota_(req, cfg));
    if (aksi === 'daftar_anggota') return responJson_(denganKunci_(function () { return apiDaftarAnggota_(req, cfg); }));
    if (aksi === 'daftar_setoran_saya') return responJson_(apiDaftarSetoranSaya_(req, cfg));
    if (aksi === 'unggah_setoran') return responJson_(denganKunci_(function () { return apiUnggahSetoran_(req, cfg); }));
    if (aksi === 'masuk_pengelola') return responJson_(apiMasukPengelola_(req, cfg));

    var admin = wajibPengelola_(req, cfg);
    if (aksi === 'ringkasan_pengelola') return responJson_(apiRingkasanPengelola_(admin, cfg));
    if (aksi === 'ubah_status_anggota') return responJson_(denganKunci_(function () { return apiUbahStatusAnggota_(req, cfg); }));
    if (aksi === 'proses_setoran') return responJson_(denganKunci_(function () { return apiProsesSetoran_(req, cfg); }));
    if (aksi === 'daftar_file_drive') return responJson_(apiDaftarFileDrive_(cfg));
    if (aksi === 'unggah_pdf_pengelola') return responJson_(apiUnggahPdfPengelola_(req, cfg));
    if (aksi === 'simpan_kategori') return responJson_(denganKunci_(function () { return apiSimpanKategori_(req); }));
    if (aksi === 'laporan_statistik') return responJson_(apiLaporanStatistik_(req));
    if (aksi === 'simpan_koleksi') return responJson_(denganKunci_(function () { return apiSimpanKoleksi_(req); }));
    if (aksi === 'toggle_sorotan') return responJson_(denganKunci_(function () { return apiToggleSorotan_(req); }));
    if (aksi === 'hapus_koleksi') return responJson_(denganKunci_(function () { return apiHapusKoleksi_(req); }));
    if (aksi === 'pratinjau_impor_sheet') return responJson_(apiPratinjauImporSheet_(req));
    if (aksi === 'impor_koleksi_sheet') return responJson_(denganKunci_(function () { return apiImporKoleksiSheet_(req, cfg); }));
    if (aksi === 'terbitkan_katalog') return responJson_(denganKunci_(function () { return apiTerbitkanKatalog_(cfg); }));
    if (aksi === 'periksa_izin') return responJson_({ ok: true, masalah: periksaIzinFileData_(cfg) });

    return responJson_({ ok: false, pesan: 'Aksi tidak dikenali.' });
  } catch (err) {
    if (!(err && err.aman)) console.error('doPost [' + (aksi || '?') + ']:', err && err.stack ? err.stack : err);
    var kode = (err && err.kode) || '';
    var pesan = (err && err.aman) ? err.message : 'Terjadi kesalahan saat memproses permintaan.';
    return responJson_({ ok: false, kode: kode, pesan: pesan });
  }
}

function responJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function errAman_(pesan, kode) {
  var e = new Error(pesan);
  e.aman = true;
  if (kode) e.kode = kode;
  return e;
}

function denganKunci_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw errAman_('Server sedang memproses permintaan lain. Coba beberapa detik lagi.');
  try { return fn(); } finally { lock.releaseLock(); }
}

// --- API Anggota ---

function apiStatusAnggota_(req, cfg) {
  var g = verifikasiGoogle_(req.id_token, cfg);
  var sh = wajibSheet_(SpreadsheetApp.getActive(), SHEET.ANGGOTA);
  var baris = cariAnggota_(sh, g.email);
  return {
    ok: true,
    anggota: {
      email: g.email,
      nama: (baris && String(baris.data[1] || '')) || g.nama,
      unit: (baris && String(baris.data[2] || '')) || '',
      terdaftar: !!baris,
      status: baris ? String(baris.data[3] || 'Menunggu') : 'Belum terdaftar',
      akses_drive: baris ? String(baris.data[4] || '') === 'Ya' : false,
      adalah_pengelola: cekEmailPengelola_(g.email)
    }
  };
}

function apiDaftarAnggota_(req, cfg) {
  var g = verifikasiGoogle_(req.id_token, cfg);
  var nama = String(req.nama || g.nama || '').trim().slice(0, 120);
  var unit = String(req.unit || '').trim().slice(0, 160);
  if (!nama || !unit) throw errAman_('Nama lengkap dan unit kerja wajib diisi.');

  var sh = wajibSheet_(SpreadsheetApp.getActive(), SHEET.ANGGOTA);
  var ada = cariAnggota_(sh, g.email);
  if (ada) {
    var st = String(ada.data[3] || '');
    if (st === 'Aktif') throw errAman_('Akun ini sudah berstatus Aktif.');
    if (st === 'Nonaktif') throw errAman_('Akun ini dinonaktifkan. Hubungi pustakawan untuk mengaktifkan kembali.');
    sh.getRange(ada.baris, 2, 1, 3).setValues([[amanSel_(nama), amanSel_(unit), 'Menunggu']]);
  } else {
    sh.appendRow([amanSel_(g.email), amanSel_(nama), amanSel_(unit), 'Menunggu', '', new Date(), 'Daftar lewat web']);
  }
  return apiStatusAnggota_(req, cfg);
}

function apiDaftarSetoranSaya_(req, cfg) {
  var g = verifikasiGoogle_(req.id_token, cfg);
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(SHEET.SETORAN);
  var daftar = [];
  if (sh && sh.getLastRow() >= 2) {
    var raw = sh.getDataRange().getValues();
    var idx = indeksKolom_(raw.shift(), KOLOM_SETORAN);
    raw.forEach(function (r) {
      if (String(r[idx.email] || '').trim().toLowerCase() !== g.email) return;
      daftar.push(petaBarisSetoran_(r, idx));
    });
    daftar.reverse();
  }
  return { ok: true, setoran: daftar, opsi: bacaOpsiKategori_(ss) };
}

function apiUnggahSetoran_(req, cfg) {
  var g = verifikasiGoogle_(req.id_token, cfg);
  var ss = SpreadsheetApp.getActive();
  var ang = cariAnggota_(wajibSheet_(ss, SHEET.ANGGOTA), g.email);
  if (!ang || String(ang.data[3] || '').trim() !== 'Aktif') {
    throw errAman_('Hanya anggota berstatus Aktif yang dapat mengunggah dokumen.');
  }
  // Wajib folder karantina terpisah dari Koleksi PDF agar PDF mentah tidak bocor ke anggota lain (C-2).
  if (!cfg.folder_setoran_id || cfg.folder_setoran_id === cfg.folder_koleksi_id) {
    throw errAman_('Folder karantina Setoran Masuk belum diatur terpisah dari Koleksi PDF. Hubungi pustakawan.');
  }

  var sh = ambilAtauBuat_(ss, SHEET.SETORAN, KOLOM_SETORAN);
  var raw = sh.getDataRange().getValues();
  var idx = indeksKolom_(raw.shift(), KOLOM_SETORAN);
  var menungguSaya = raw.filter(function (r) {
    return String(r[idx.email] || '').trim().toLowerCase() === g.email && String(r[idx.status] || '').trim() === 'Menunggu';
  }).length;
  if (menungguSaya >= MAKS_ANTREAN_ANGGOTA) {
    throw errAman_('Anda masih memiliki ' + MAKS_ANTREAN_ANGGOTA + ' setoran yang menunggu persetujuan. Tunggu diproses pustakawan.');
  }

  var d = validasiSetoranInput_(req, bacaOpsiKategori_(ss));
  var idSetoran = idUrutBaru_('STR', raw.map(function (r) { return String(r[idx.id_setoran] || ''); }), d.tahun);
  var blob = Utilities.newBlob(d.bytes, 'application/pdf', idSetoran + ' - ' + d.nama_file);
  var file = DriveApp.getFolderById(cfg.folder_setoran_id).createFile(blob);
  try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) {}

  var namaPenyetor = String(ang.data[1] || g.nama || g.email).trim();
  try {
    sh.appendRow([
      idSetoran, new Date(), amanSel_(g.email), amanSel_(namaPenyetor), amanSel_(d.judul),
      amanSel_(d.penulis || namaPenyetor), d.tahun, amanSel_(d.jenis), amanSel_(d.kategori),
      amanSel_(d.kata_kunci), amanSel_(d.abstrak), file.getId(), amanSel_(d.nama_file),
      'Menunggu', '', ''
    ]);
  } catch (e) {
    try { file.setTrashed(true); } catch (ignored) {}
    throw e;
  }
  var res = apiDaftarSetoranSaya_(req, cfg);
  res.id_setoran = idSetoran;
  return res;
}

// --- API Pengelola ---

function apiMasukPengelola_(req, cfg) {
  if (req.id_token) {
    var g = verifikasiGoogle_(req.id_token, cfg);
    if (!cekEmailPengelola_(g.email)) {
      throw errAman_('Akun Google ' + g.email + ' belum terdaftar sebagai pengelola aktif.', 'AUTH_EXPIRED');
    }
    var token = buatTokenSesi_({ sub: g.email, nama: g.nama, cara: 'google' }, ambilSecretSesi_());
    return { ok: true, admin_token: token, nama: g.nama, email: g.email };
  }

  // Batasi percobaan login gagal (H-2: 5 gagal -> kunci 15 menit).
  var cache = CacheService.getScriptCache();
  var gagal = Number(cache.get('ADMIN_LOGIN_FAIL') || 0);
  if (gagal >= 5) {
    throw errAman_('Terlalu banyak percobaan login gagal. Coba lagi dalam 15 menit atau gunakan Login dengan Google.', 'AUTH_LOCKED');
  }

  var user = String(req.username || '').trim().toLowerCase();
  var sandi = String(req.password || '');
  var props = PropertiesService.getScriptProperties();
  var simpanUser = props.getProperty('ADMIN_USER');
  var salt = props.getProperty('ADMIN_SALT');
  var hash = props.getProperty('ADMIN_HASH');
  if (!simpanUser || !salt || !hash) {
    throw errAman_('Akun username/sandi pengelola belum diatur. Jalankan menu Repositori > Atur akun pengelola di Sheets.');
  }

  var userCocok = samaTetap_(user, simpanUser);
  var sandiCocok = verifikasiSandi_(salt, sandi, hash);
  if (!userCocok || !sandiCocok) {
    cache.put('ADMIN_LOGIN_FAIL', String(gagal + 1), 900);
    Utilities.sleep(500);
    throw errAman_('Username atau kata sandi salah.', 'AUTH_EXPIRED');
  }
  cache.remove('ADMIN_LOGIN_FAIL');
  var sesi = buatTokenSesi_({ sub: user, nama: 'Pengelola (' + user + ')', cara: 'sandi' }, ambilSecretSesi_());
  return { ok: true, admin_token: sesi, nama: 'Pengelola (' + user + ')', email: user };
}

function apiRingkasanPengelola_(admin, cfg) {
  var ss = SpreadsheetApp.getActive();
  var shKol = wajibSheet_(ss, SHEET.KOLEKSI);
  var rawKol = shKol.getDataRange().getValues();
  var idx = indeksKolom_(rawKol.shift(), KOLOM_KOLEKSI);
  var koleksi = rawKol.filter(function (r) { return String(r[idx.judul] || '').trim(); }).map(function (r) {
    return {
      id: String(r[idx.id] || ''),
      status: String(r[idx.status] || 'Draft'),
      judul: String(r[idx.judul] || '').trim(),
      penulis: String(r[idx.penulis] || '').trim(),
      tahun: r[idx.tahun] ? Number(r[idx.tahun]) : '',
      jenis: String(r[idx.jenis] || '').trim(),
      kategori: String(r[idx.kategori] || '').trim(),
      kata_kunci: String(r[idx.kata_kunci] || '').trim(),
      abstrak: String(r[idx.abstrak] || '').trim(),
      link_file: String(r[idx.link_file] || '').trim(),
      sorotan: r[idx.sorotan] === true,
      tgl: normTanggal_(r[idx.tgl_input])
    };
  });

  var shAng = wajibSheet_(ss, SHEET.ANGGOTA);
  var rawAng = shAng.getDataRange().getValues().slice(1);
  var anggota = rawAng.filter(function (r) { return String(r[0] || '').trim(); }).map(function (r) {
    return {
      email: String(r[0]).trim().toLowerCase(),
      nama: String(r[1] || '').trim(),
      unit: String(r[2] || '').trim(),
      status: String(r[3] || 'Menunggu').trim(),
      akses_drive: String(r[4] || '').trim(),
      tgl_daftar: normTanggal_(r[5]),
      catatan: String(r[6] || '').trim()
    };
  });

  var shStr = ss.getSheetByName(SHEET.SETORAN);
  var setoran = [];
  if (shStr && shStr.getLastRow() >= 2) {
    var rawStr = shStr.getDataRange().getValues();
    var idxStr = indeksKolom_(rawStr.shift(), KOLOM_SETORAN);
    setoran = rawStr.filter(function (r) { return String(r[idxStr.id_setoran] || '').trim(); })
      .map(function (r) { return petaBarisSetoran_(r, idxStr); }).reverse();
  }

  return {
    ok: true,
    admin: { nama: admin.nama, email: admin.sub },
    koleksi: koleksi,
    anggota: anggota,
    setoran: setoran,
    opsi: bacaOpsiKategori_(ss),
    pengaturan: {
      nama_instansi: cfg.nama_instansi || '',
      alamat: cfg.alamat || '',
      github_repo: cfg.github_repo || '',
      folder_siap: !!cfg.folder_koleksi_id,
      folder_setoran_siap: Boolean(cfg.folder_setoran_id && cfg.folder_setoran_id !== cfg.folder_koleksi_id),
      google_siap: !!cfg.google_client_id
    }
  };
}

function apiProsesSetoran_(req, cfg) {
  var idSetoran = String(req.id_setoran || '').trim();
  var keputusan = String(req.keputusan || '').trim();
  var catatan = String(req.catatan || '').trim().slice(0, 300);
  if (keputusan !== 'Setujui' && keputusan !== 'Tolak') throw errAman_('Keputusan harus Setujui atau Tolak.');

  var ss = SpreadsheetApp.getActive();
  var shStr = ss.getSheetByName(SHEET.SETORAN);
  if (!shStr || shStr.getLastRow() < 2) throw errAman_('Tab Setoran masih kosong.');
  var raw = shStr.getDataRange().getValues();
  var idx = indeksKolom_(raw.shift(), KOLOM_SETORAN);

  var barisNo = -1, baris = null;
  for (var i = 0; i < raw.length; i++) {
    if (String(raw[i][idx.id_setoran] || '').trim() === idSetoran) { barisNo = i + 2; baris = raw[i]; break; }
  }
  if (barisNo < 0) throw errAman_('Setoran tidak ditemukan: ' + idSetoran);
  if (String(baris[idx.status] || '').trim() !== 'Menunggu') throw errAman_('Setoran ' + idSetoran + ' sudah diproses sebelumnya.');

  var fileId = String(baris[idx.file_id] || '').trim();
  if (keputusan === 'Tolak') {
    if (fileId) { try { DriveApp.getFileById(fileId).setTrashed(true); } catch (e) {} }
    var alasan = catatan || 'Perlu perbaikan dokumen.';
    shStr.getRange(barisNo, idx.status + 1).setValue('Ditolak');
    shStr.getRange(barisNo, idx.catatan_admin + 1).setValue(amanSel_(alasan));
    return { ok: true, id_setoran: idSetoran, status: 'Ditolak', catatan_admin: alasan };
  }

  if (!cfg.folder_koleksi_id) throw errAman_('folder_koleksi_id belum diisi di tab Pengaturan.');
  var shKol = wajibSheet_(ss, SHEET.KOLEKSI);
  var kolRaw = shKol.getDataRange().getValues();
  var kolHead = kolRaw.shift();
  var kolIdx = indeksKolom_(kolHead, KOLOM_KOLEKSI);
  var idKol = idUrutBaru_('REP', kolRaw.map(function (r) { return String(r[kolIdx.id] || ''); }), baris[idx.tahun]);

  if (fileId) {
    var file = DriveApp.getFileById(fileId);
    file.setName(idKol + '.pdf');
    file.moveTo(DriveApp.getFolderById(cfg.folder_koleksi_id));
  }

  var baruKol = new Array(kolHead.length).fill('');
  baruKol[kolIdx.id] = idKol;
  baruKol[kolIdx.status] = 'Terbit';
  baruKol[kolIdx.judul] = amanSel_(String(baris[idx.judul] || '').trim());
  baruKol[kolIdx.penulis] = amanSel_(String(baris[idx.penulis] || '').trim());
  baruKol[kolIdx.tahun] = baris[idx.tahun] ? Number(baris[idx.tahun]) : '';
  baruKol[kolIdx.jenis] = amanSel_(String(baris[idx.jenis] || '').trim());
  baruKol[kolIdx.kategori] = amanSel_(String(baris[idx.kategori] || '').trim());
  baruKol[kolIdx.kata_kunci] = amanSel_(String(baris[idx.kata_kunci] || '').trim());
  baruKol[kolIdx.abstrak] = amanSel_(String(baris[idx.abstrak] || '').trim());
  baruKol[kolIdx.link_file] = fileId ? linkDrive_(fileId) : '';
  baruKol[kolIdx.sorotan] = req.sorotan === true;
  baruKol[kolIdx.tgl_input] = new Date();
  shKol.appendRow(baruKol);
  CacheService.getScriptCache().remove('KOLEKSI_IDS_V1');

  shStr.getRange(barisNo, idx.status + 1).setValue('Disetujui');
  shStr.getRange(barisNo, idx.catatan_admin + 1).setValue(amanSel_(catatan));
  shStr.getRange(barisNo, idx.id_koleksi + 1).setValue(idKol);
  return { ok: true, id_setoran: idSetoran, status: 'Disetujui', id_koleksi: idKol, catatan_admin: catatan };
}

function apiUbahStatusAnggota_(req, cfg) {
  var email = String(req.email || '').trim().toLowerCase();
  var status = String(req.status || '').trim();
  if (['Menunggu', 'Aktif', 'Nonaktif', 'Ditolak'].indexOf(status) < 0) throw errAman_('Status anggota tidak valid.');

  var sh = wajibSheet_(SpreadsheetApp.getActive(), SHEET.ANGGOTA);
  var ada = cariAnggota_(sh, email);
  if (!ada) throw errAman_('Anggota tidak ditemukan: ' + email);

  var hasilDrive = { akses: String(ada.data[4] || ''), catatan: '', gagal: false };
  if (cfg.folder_koleksi_id) {
    var ingin = status === 'Aktif';
    var punya = String(ada.data[4] || '').trim() === 'Ya';
    if (ingin !== punya) {
      hasilDrive = sinkronIzinSatuAnggota_(email, ingin, cfg.folder_koleksi_id);
      if (hasilDrive.gagal) {
        sh.getRange(ada.baris, 7).setValue(amanSel_(hasilDrive.catatan));
        throw errAman_('Gagal menyinkronkan izin Google Drive: ' + hasilDrive.catatan);
      }
      sh.getRange(ada.baris, 5, 1, 3).setValues([[hasilDrive.akses, ada.data[5] || new Date(), '']]);
    }
  }
  sh.getRange(ada.baris, 4).setValue(status);
  return { ok: true, email: email, status: status, akses_drive: hasilDrive.akses, catatan: '' };
}

function apiSimpanKoleksi_(req) {
  var d = validasiKoleksiInput_(req.dokumen || {});
  var sh = wajibSheet_(SpreadsheetApp.getActive(), SHEET.KOLEKSI);
  var data = sh.getDataRange().getValues();
  var head = data.shift();
  var idx = indeksKolom_(head, KOLOM_KOLEKSI);

  var barisEdit = -1;
  var ids = data.map(function (r, i) {
    var cur = String(r[idx.id] || '');
    if (d.id && cur === d.id) barisEdit = i + 2;
    return cur;
  });

  var id = d.id || idUrutBaru_('REP', ids, d.tahun);
  var tgl = (barisEdit > 0 && data[barisEdit - 2][idx.tgl_input]) || new Date();
  var baris = new Array(head.length).fill('');
  baris[idx.id] = id;
  baris[idx.status] = d.status;
  baris[idx.judul] = amanSel_(d.judul);
  baris[idx.penulis] = amanSel_(d.penulis);
  baris[idx.tahun] = d.tahun;
  baris[idx.jenis] = amanSel_(d.jenis);
  baris[idx.kategori] = amanSel_(d.kategori);
  baris[idx.kata_kunci] = amanSel_(d.kata_kunci);
  baris[idx.abstrak] = amanSel_(d.abstrak);
  baris[idx.link_file] = d.link_file;
  baris[idx.sorotan] = d.sorotan;
  baris[idx.tgl_input] = tgl;

  if (barisEdit > 0) sh.getRange(barisEdit, 1, 1, head.length).setValues([baris]);
  else sh.appendRow(baris);
  CacheService.getScriptCache().remove('KOLEKSI_IDS_V1');
  return { ok: true, id: id, baru: barisEdit < 0 };
}

function apiToggleSorotan_(req) {
  var id = String(req.id || '').trim();
  if (!id) throw errAman_('Kode dokumen wajib diisi.');
  var nilai = req.sorotan === true;
  var sh = wajibSheet_(SpreadsheetApp.getActive(), SHEET.KOLEKSI);
  var data = sh.getDataRange().getValues();
  var idx = indeksKolom_(data.shift(), KOLOM_KOLEKSI);
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][idx.id] || '') === id) {
      sh.getRange(i + 2, idx.sorotan + 1).setValue(nilai);
      return { ok: true, id: id, sorotan: nilai };
    }
  }
  throw errAman_('Dokumen tidak ditemukan: ' + id);
}

function apiHapusKoleksi_(req) {
  var id = String(req.id || '').trim();
  if (!id) throw errAman_('Kode dokumen wajib diisi.');
  var sh = wajibSheet_(SpreadsheetApp.getActive(), SHEET.KOLEKSI);
  var data = sh.getDataRange().getValues();
  var idx = indeksKolom_(data.shift(), KOLOM_KOLEKSI);
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][idx.id] || '') === id) {
      var fid = ambilFileId_(data[i][idx.link_file]);
      sh.deleteRow(i + 2);
      CacheService.getScriptCache().remove('KOLEKSI_IDS_V1');
      if (req.hapus_file === true && fid) {
        try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) {}
      }
      return { ok: true, id: id };
    }
  }
  throw errAman_('Dokumen tidak ditemukan: ' + id);
}

function apiTerbitkanKatalog_(cfg) {
  var hasil = bangunDanKirimKatalog_(cfg);
  return {
    ok: true,
    jumlah: hasil.katalog.koleksi.length,
    dilewati: hasil.dilewati,
    pesan: hasil.katalog.koleksi.length + ' dokumen diterbitkan ke GitHub. Website terbarui dalam 1 sampai 2 menit.'
  };
}

// --- API Drive Picker, Upload Pengelola, Kategori, & Statistik ---

function apiDaftarFileDrive_(cfg) {
  if (!cfg.folder_koleksi_id) throw errAman_('folder_koleksi_id belum diisi di tab Pengaturan.');
  var ss = SpreadsheetApp.getActive();
  var shKol = wajibSheet_(ss, SHEET.KOLEKSI);
  var terpakai = {};
  if (shKol.getLastRow() >= 2) {
    var raw = shKol.getDataRange().getValues();
    var idx = indeksKolom_(raw.shift(), KOLOM_KOLEKSI);
    raw.forEach(function (r) {
      var fid = ambilFileId_(r[idx.link_file]);
      if (fid) terpakai[fid] = String(r[idx.id] || 'terdaftar');
    });
  }
  var q = "'" + cfg.folder_koleksi_id.replace(/'/g, '') + "' in parents and trashed = false and mimeType = 'application/pdf'";
  var semua = [], pageToken = '';
  do {
    var params = {
      q: q, orderBy: 'modifiedTime desc', pageSize: 100,
      fields: 'nextPageToken,files(id,name,size,modifiedTime)',
      supportsAllDrives: true, includeItemsFromAllDrives: true
    };
    if (pageToken) params.pageToken = pageToken;
    var res = Drive.Files.list(params);
    (res.files || []).forEach(function (f) { semua.push(f); });
    pageToken = res.nextPageToken || '';
  } while (pageToken && semua.length < 500);

  return {
    ok: true,
    files: semua.map(function (f) {
      return {
        id: f.id, nama: f.name, ukuran: Number(f.size) || 0,
        tgl: String(f.modifiedTime || '').slice(0, 10),
        link: linkDrive_(f.id), kode_koleksi: terpakai[f.id] || ''
      };
    })
  };
}

function apiUnggahPdfPengelola_(req, cfg) {
  if (!cfg.folder_koleksi_id) throw errAman_('folder_koleksi_id belum diisi di tab Pengaturan.');
  var d = validasiPdfBiner_(req.pdf_base64, req.nama_file);
  var blob = Utilities.newBlob(d.bytes, 'application/pdf', d.nama_file);
  var file = DriveApp.getFolderById(cfg.folder_koleksi_id).createFile(blob);
  try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) {}
  return { ok: true, id: file.getId(), nama: file.getName(), link: linkDrive_(file.getId()) };
}

// --- API Impor Batch dari Google Form / Google Sheets ---

function petaFileTerpakaiKoleksi_(ss) {
  var shKol = wajibSheet_(ss, SHEET.KOLEKSI);
  var terpakai = {};
  if (shKol.getLastRow() >= 2) {
    var raw = shKol.getDataRange().getValues();
    var idx = indeksKolom_(raw.shift(), KOLOM_KOLEKSI);
    raw.forEach(function (r) {
      var fid = ambilFileId_(r[idx.link_file]);
      if (fid) terpakai[fid] = String(r[idx.id] || 'terdaftar');
    });
  }
  return terpakai;
}

function bacaSumberImporSheet_(sumber, namaSheet) {
  var ssId = ambilSpreadsheetId_(sumber);
  if (!ssId) throw errAman_('Tautan atau ID Google Sheets tidak dikenali.');
  var ssSumber;
  try {
    ssSumber = SpreadsheetApp.openById(ssId);
  } catch (e) {
    throw errAman_('Google Sheets tidak dapat dibuka. Pastikan file sudah dibagikan minimal sebagai Viewer ke akun perpustakaan.');
  }
  var sheets = ssSumber.getSheets().map(function (s) { return s.getName(); });
  if (!sheets.length) throw errAman_('Google Sheets tidak memiliki tab.');
  var sh = (namaSheet && ssSumber.getSheetByName(namaSheet)) || ssSumber.getSheets()[0];
  var raw = sh.getLastRow() >= 1 ? sh.getDataRange().getValues() : [];
  if (raw.length < 2) throw errAman_('Tab "' + sh.getName() + '" belum memiliki data (minimal 1 baris header dan 1 baris isi).');
  var headers = raw.shift().map(function (h, i) { return String(h || '').trim() || ('Kolom ' + (i + 1)); });
  return {
    ss_id: ssId,
    nama_spreadsheet: ssSumber.getName(),
    sheets: sheets,
    sheet_aktif: sh.getName(),
    headers: headers,
    rows: raw.slice(0, 500)
  };
}

function apiPratinjauImporSheet_(req) {
  var src = bacaSumberImporSheet_(req.sumber, req.nama_sheet);
  var peta = req.peta ? normalisasiPetaImpor_(req.peta, src.headers.length) : deteksiPemetaanKolom_(src.headers);
  var bawaan = {
    status: String((req.bawaan && req.bawaan.status) || 'Terbit').trim() === 'Draft' ? 'Draft' : 'Terbit',
    tahun: Number(req.bawaan && req.bawaan.tahun) || new Date().getFullYear(),
    jenis: String((req.bawaan && req.bawaan.jenis) || '').trim(),
    kategori: String((req.bawaan && req.bawaan.kategori) || '').trim()
  };
  var terpakai = petaFileTerpakaiKoleksi_(SpreadsheetApp.getActive());
  var ev = evaluasiBarisImpor_(src.rows, peta, bawaan, terpakai);
  return {
    ok: true,
    nama_spreadsheet: src.nama_spreadsheet,
    sheets: src.sheets,
    sheet_aktif: src.sheet_aktif,
    headers: src.headers,
    peta: peta,
    ringkasan: ev.ringkasan,
    contoh: ev.item.slice(0, 10)
  };
}

function apiImporKoleksiSheet_(req, cfg) {
  if (!cfg.folder_koleksi_id) throw errAman_('folder_koleksi_id belum diisi di tab Pengaturan.');
  var src = bacaSumberImporSheet_(req.sumber, req.nama_sheet);
  var peta = req.peta ? normalisasiPetaImpor_(req.peta, src.headers.length) : deteksiPemetaanKolom_(src.headers);
  var bawaan = {
    status: String((req.bawaan && req.bawaan.status) || 'Terbit').trim() === 'Draft' ? 'Draft' : 'Terbit',
    tahun: Number(req.bawaan && req.bawaan.tahun) || new Date().getFullYear(),
    jenis: String((req.bawaan && req.bawaan.jenis) || '').trim(),
    kategori: String((req.bawaan && req.bawaan.kategori) || '').trim()
  };

  var ss = SpreadsheetApp.getActive();
  var shKol = wajibSheet_(ss, SHEET.KOLEKSI);
  var kolRaw = shKol.getDataRange().getValues();
  var kolHead = kolRaw.shift();
  var kolIdx = indeksKolom_(kolHead, KOLOM_KOLEKSI);
  var ids = kolRaw.map(function (r) { return String(r[kolIdx.id] || ''); });
  var terpakai = {};
  kolRaw.forEach(function (r) {
    var fid = ambilFileId_(r[kolIdx.link_file]);
    if (fid) terpakai[fid] = String(r[kolIdx.id] || 'terdaftar');
  });

  var ev = evaluasiBarisImpor_(src.rows, peta, bawaan, terpakai);
  var siapSemua = ev.item.filter(function (x) { return x.status_impor === 'siap'; });
  var proses = siapSemua.slice(0, MAKS_IMPOR_PER_KLIK);
  var folderKoleksi = DriveApp.getFolderById(cfg.folder_koleksi_id);

  var barisBaru = [];
  var rincianGagal = [];
  var now = new Date();

  proses.forEach(function (it) {
    var idKol = idUrutBaru_('REP', ids, it.tahun);
    var fileIdFinal = it.file_id;
    if (fileIdFinal) {
      try {
        var file = DriveApp.getFileById(fileIdFinal);
        var sudahDiFolder = false;
        var parents = file.getParents();
        while (parents.hasNext()) {
          if (parents.next().getId() === cfg.folder_koleksi_id) { sudahDiFolder = true; break; }
        }
        if (!sudahDiFolder) {
          try {
            file.moveTo(folderKoleksi);
          } catch (moveErr) {
            // Jika file milik akun panitia lain (akses Viewer), salin ke folder Koleksi PDF.
            file = file.makeCopy(idKol + '.pdf', folderKoleksi);
            fileIdFinal = file.getId();
          }
        }
        try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) {}
      } catch (fileErr) {
        rincianGagal.push('Baris ' + it.baris + ' (' + it.judul.slice(0, 40) + '): file Drive tidak dapat diakses.');
        return;
      }
    }

    ids.push(idKol);
    var baris = new Array(kolHead.length).fill('');
    baris[kolIdx.id] = idKol;
    baris[kolIdx.status] = it.status_dok;
    baris[kolIdx.judul] = amanSel_(it.judul);
    baris[kolIdx.penulis] = amanSel_(it.penulis);
    baris[kolIdx.tahun] = it.tahun;
    baris[kolIdx.jenis] = amanSel_(it.jenis);
    baris[kolIdx.kategori] = amanSel_(it.kategori);
    baris[kolIdx.kata_kunci] = amanSel_(it.kata_kunci);
    baris[kolIdx.abstrak] = amanSel_(it.abstrak);
    baris[kolIdx.link_file] = fileIdFinal ? linkDrive_(fileIdFinal) : '';
    baris[kolIdx.sorotan] = false;
    baris[kolIdx.tgl_input] = now;
    barisBaru.push(baris);
  });

  if (barisBaru.length) {
    shKol.getRange(shKol.getLastRow() + 1, 1, barisBaru.length, kolHead.length).setValues(barisBaru);
    CacheService.getScriptCache().remove('KOLEKSI_IDS_V1');
  }

  return {
    ok: true,
    berhasil: barisBaru.length,
    duplikat: ev.ringkasan.duplikat,
    tidak_lengkap: ev.ringkasan.tidak_lengkap,
    gagal: rincianGagal.length,
    sisa: Math.max(0, siapSemua.length - proses.length),
    rincian_gagal: rincianGagal.slice(0, 10)
  };
}

function apiSimpanKategori_(req) {
  var jenis = bersihkanDaftarTeks_(req.jenis || []);
  var kategori = bersihkanDaftarTeks_(req.kategori || []);
  if (!jenis.length) throw errAman_('Minimal harus ada 1 jenis dokumen.');
  if (!kategori.length) throw errAman_('Minimal harus ada 1 kategori.');

  var ss = SpreadsheetApp.getActive();
  var sh = ambilAtauBuat_(ss, SHEET.KATEGORI, ['jenis', 'kategori']);
  var maks = Math.max(jenis.length, kategori.length);
  var baris = [];
  for (var i = 0; i < maks; i++) baris.push([amanSel_(jenis[i] || ''), amanSel_(kategori[i] || '')]);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).clearContent();
  sh.getRange(2, 1, baris.length, 2).setValues(baris);
  return { ok: true, opsi: { jenis: jenis, kategori: kategori } };
}

function apiCatatAktivitas_(req) {
  var tipe = String(req.tipe || '').trim();
  if (['sesi', 'buka', 'unduh'].indexOf(tipe) < 0) return { ok: true, diabaikan: true };
  var visitor = String(req.visitor || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
  var docId = String(req.doc_id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);

  // Rate limit ringan per visitor (H-4) agar spam tidak menguras kuota Sheets.
  var cache = CacheService.getScriptCache();
  if (visitor) {
    var ck = 'STAT_RL_' + tipe + '_' + visitor + (docId ? '_' + docId : '');
    if (cache.get(ck)) return { ok: true, dibatasi: true };
    cache.put(ck, '1', tipe === 'sesi' ? 300 : 15);
  }

  // Validasi doc_id terhadap daftar ID Koleksi yang sah (H-4).
  var ss = SpreadsheetApp.getActive();
  if (docId) {
    var validMap = ambilIdKoleksiSah_(ss, cache);
    if (!validMap[docId]) docId = '';
  }

  var tgl = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(4000)) return { ok: true, sibuk: true };
  try {
    var sh = ambilAtauBuat_(ss, SHEET.STATISTIK, KOLOM_STATISTIK);
    var last = sh.getLastRow();
    var barisNo = -1, cur = null;
    if (last >= 2) {
      var tanggalList = sh.getRange(2, 1, last - 1, 1).getValues();
      for (var i = tanggalList.length - 1; i >= 0; i--) {
        if (normTanggal_(tanggalList[i][0]) === tgl) { barisNo = i + 2; break; }
      }
    }
    if (barisNo > 0) {
      cur = sh.getRange(barisNo, 1, 1, KOLOM_STATISTIK.length).getValues()[0];
      cur[0] = tgl;
    } else {
      cur = [tgl, 0, 0, 0, 0, '', '{}'];
    }
    var hasil = perbaruiBarisStatistik_(cur, tipe, visitor, docId);
    var targetRow = barisNo > 0 ? barisNo : last + 1;
    sh.getRange(targetRow, 1).setNumberFormat('@');
    sh.getRange(targetRow, 1, 1, KOLOM_STATISTIK.length).setValues([hasil]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function ambilIdKoleksiSah_(ss, cache) {
  var cached = cache.get('KOLEKSI_IDS_V1');
  if (cached) { try { return JSON.parse(cached); } catch (e) {} }
  var sh = ss.getSheetByName(SHEET.KOLEKSI);
  var peta = {};
  if (sh && sh.getLastRow() >= 2) {
    var raw = sh.getDataRange().getValues();
    var idx = indeksKolom_(raw.shift(), KOLOM_KOLEKSI);
    raw.forEach(function (r) { if (r[idx.id]) peta[String(r[idx.id]).trim()] = 1; });
  }
  try { cache.put('KOLEKSI_IDS_V1', JSON.stringify(peta), 300); } catch (e) {}
  return peta;
}

function apiLaporanStatistik_(req) {
  var ss = SpreadsheetApp.getActive();
  var baris = bacaBarisStatistik_(ss);
  var judulMap = {};
  var shKol = ss.getSheetByName(SHEET.KOLEKSI);
  if (shKol && shKol.getLastRow() >= 2) {
    var kRaw = shKol.getDataRange().getValues();
    var kIdx = indeksKolom_(kRaw.shift(), KOLOM_KOLEKSI);
    kRaw.forEach(function (r) {
      if (r[kIdx.id]) judulMap[String(r[kIdx.id])] = { judul: String(r[kIdx.judul] || ''), jenis: String(r[kIdx.jenis] || '') };
    });
  }
  var hariIni = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  var lap = susunLaporanStatistik_(baris, String(req.periode || 'tahun_ini'), hariIni, req.dari, req.sampai, judulMap);
  lap.ok = true;
  lap.waktu_cetak = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd MMM yyyy HH:mm:ss');
  return lap;
}

function bacaBarisStatistik_(ss) {
  var sh = ss.getSheetByName(SHEET.STATISTIK);
  var raw = (sh && sh.getLastRow() >= 2) ? sh.getDataRange().getValues().slice(1) : [];
  return raw.map(function (r) {
    return [normTanggal_(r[0]), Number(r[1]) || 0, Number(r[2]) || 0, Number(r[3]) || 0, Number(r[4]) || 0, String(r[5] || ''), String(r[6] || '{}')];
  }).filter(function (r) { return /^\d{4}-\d{2}-\d{2}$/.test(r[0]); });
}

function ringkasStatistikSemua_(baris) {
  var sesi = 0, buka = 0, unduh = 0, unikFallback = 0, unikSet = {};
  baris.forEach(function (r) {
    sesi += r[1]; unikFallback += r[2]; buka += r[3]; unduh += r[4];
    if (r[5]) r[5].split(',').filter(Boolean).forEach(function (id) { unikSet[id] = true; });
  });
  return {
    sesi: sesi,
    pengunjung_unik: Object.keys(unikSet).length || unikFallback,
    pembukaan: buka,
    unduhan: unduh
  };
}

// ---------- Terbitkan katalog (menu Sheets & API Pengelola) ----------

function terbitkanKatalog() {
  var ui = SpreadsheetApp.getUi();
  var hasil = denganKunci_(function () { return bangunDanKirimKatalog_(bacaPengaturan_()); });
  var pesan = hasil.katalog.koleksi.length + ' dokumen diterbitkan. Website diperbarui dalam 1 sampai 2 menit.';
  if (hasil.dilewati.length) pesan += '\n\nDilewati karena belum lengkap:\n' + hasil.dilewati.join('\n');
  ui.alert(pesan);
}

function bangunDanKirimKatalog_(cfg) {
  var ss = SpreadsheetApp.getActive();
  var sh = wajibSheet_(ss, SHEET.KOLEKSI);
  var data = sh.getDataRange().getValues();
  var head = data.shift();
  var idx = indeksKolom_(head, KOLOM_KOLEKSI);

  // Perbarui hanya sel id / tgl_input yang kosong agar tidak menimpa edit bersamaan (H-5).
  var ids = data.map(function (r) { return String(r[idx.id] || ''); });
  data.forEach(function (r, i) {
    if (!String(r[idx.judul]).trim()) return;
    if (!r[idx.id]) {
      r[idx.id] = idUrutBaru_('REP', ids, r[idx.tahun]);
      ids[i] = r[idx.id];
      sh.getRange(i + 2, idx.id + 1).setValue(r[idx.id]);
    }
    if (!r[idx.tgl_input]) {
      r[idx.tgl_input] = new Date();
      sh.getRange(i + 2, idx.tgl_input + 1).setValue(r[idx.tgl_input]);
    }
  });

  var statRingkas = ringkasStatistikSemua_(bacaBarisStatistik_(ss));
  var hasil = susunKatalog_(data, idx, cfg, statRingkas);
  if (!hasil.katalog.koleksi.length) {
    throw errAman_('Belum ada baris berstatus Terbit yang lengkap. Tidak ada yang diterbitkan.');
  }
  sinkronSampulKeGitHub_(hasil.katalog.koleksi, cfg);
  kirimKeGitHub_(JSON.stringify(hasil.katalog), cfg);
  return hasil;
}

/** Murni (tanpa layanan Google) supaya bisa diuji di luar Apps Script. */
function susunKatalog_(rows, idx, cfg, statRingkas) {
  var koleksi = [], dilewati = [];
  rows.forEach(function (r, i) {
    if (String(r[idx.status]).trim() !== 'Terbit') return;
    var baris = 'Baris ' + (i + 2);
    var file = ambilFileId_(r[idx.link_file]);
    if (!String(r[idx.judul]).trim()) { dilewati.push(baris + ': judul kosong'); return; }
    if (!file) { dilewati.push(baris + ': link file tidak dikenali'); return; }
    koleksi.push({
      id: String(r[idx.id]),
      judul: String(r[idx.judul]).trim(),
      penulis: pisah_(r[idx.penulis]),
      tahun: Number(r[idx.tahun]) || null,
      jenis: String(r[idx.jenis]).trim(),
      kategori: String(r[idx.kategori]).trim(),
      kata_kunci: pisah_(r[idx.kata_kunci]),
      abstrak: String(r[idx.abstrak]).trim(),
      file: file,
      sorotan: r[idx.sorotan] === true,
      tgl: normTanggal_(r[idx.tgl_input])
    });
  });
  koleksi.sort(function (a, b) { return b.tgl < a.tgl ? -1 : b.tgl > a.tgl ? 1 : 0; });
  return {
    katalog: {
      diperbarui: new Date().toISOString(),
      statistik: statRingkas || { sesi: 0, pengunjung_unik: 0, pembukaan: 0, unduhan: 0 },
      situs: {
        nama_repo: cfg.nama_repo || 'Repositori Perpustakaan',
        nama_instansi: cfg.nama_instansi || 'Balai Diklat Keagamaan Bandung',
        alamat: cfg.alamat || '',
        deskripsi: cfg.deskripsi || '',
        link_daftar: cfg.link_daftar || '',
        email_kontak: cfg.email_kontak || '',
        api_url: cfg.api_url || '',
        google_client_id: cfg.google_client_id || ''
      },
      koleksi: koleksi
    },
    dilewati: dilewati
  };
}

function kirimKeGitHub_(json, cfg) {
  var b64 = Utilities.base64Encode(json, Utilities.Charset.UTF_8);
  var pesan = 'Terbitkan katalog ' + Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm');
  unggahFileGitHub_(cfg.github_path || 'docs/data/catalog.json', b64, pesan, cfg);
}

function unggahFileGitHub_(jalur, kontenBase64, pesan, cfg) {
  var token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw errAman_('Token GitHub belum disimpan. Pakai menu Repositori > Simpan token GitHub.');
  if (!cfg.github_repo) throw errAman_('Isi github_repo di tab Pengaturan.');
  var branch = cfg.github_branch || 'main';
  var url = 'https://api.github.com/repos/' + cfg.github_repo + '/contents/' + jalur;
  var headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };

  var lama = UrlFetchApp.fetch(url + '?ref=' + encodeURIComponent(branch), { headers: headers, muteHttpExceptions: true });
  var body = { message: pesan, content: kontenBase64, branch: branch };
  if (lama.getResponseCode() === 200) body.sha = JSON.parse(lama.getContentText()).sha;

  var res = UrlFetchApp.fetch(url, {
    method: 'put', headers: headers, contentType: 'application/json',
    payload: JSON.stringify(body), muteHttpExceptions: true
  });
  if (res.getResponseCode() >= 300) {
    throw errAman_('GitHub menolak pembaruan katalog (HTTP ' + res.getResponseCode() + '). Periksa token dan github_repo.');
  }
}

function sinkronSampulKeGitHub_(koleksi, cfg) {
  var token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token || !cfg.github_repo) return;
  var branch = cfg.github_branch || 'main';
  var headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };

  var ada = {};
  try {
    var listUrl = 'https://api.github.com/repos/' + cfg.github_repo + '/contents/docs/sampul?ref=' + encodeURIComponent(branch);
    var resList = UrlFetchApp.fetch(listUrl, { headers: headers, muteHttpExceptions: true });
    if (resList.getResponseCode() === 200) {
      JSON.parse(resList.getContentText()).forEach(function (f) {
        if (f && f.name) ada[f.name.replace(/\.[^.]+$/, '')] = 'sampul/' + f.name;
      });
    }
  } catch (e) {}

  var baru = 0;
  koleksi.forEach(function (it) {
    var idAman = String(it.id || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (!idAman) return;
    if (ada[idAman]) { it.sampul = ada[idAman]; return; }
    if (baru >= MAKS_SAMPUL_PER_TERBIT || !it.file) return;
    try {
      var gbr = ambilThumbnailDrive_(it.file);
      if (!gbr) return;
      var nama = idAman + '.' + gbr.ext;
      unggahFileGitHub_('docs/sampul/' + nama, Utilities.base64Encode(gbr.bytes), 'Tambah sampul ' + idAman, cfg);
      it.sampul = 'sampul/' + nama;
      baru++;
    } catch (e) {}
  });
}

function ambilThumbnailDrive_(fileId) {
  var meta = Drive.Files.get(fileId, { fields: 'thumbnailLink', supportsAllDrives: true });
  if (!meta || !meta.thumbnailLink) return null;
  var url = ubahUkuranThumb_(meta.thumbnailLink, 480);
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) {
    res = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  }
  if (res.getResponseCode() !== 200) return null;
  var ct = String(res.getHeaders()['Content-Type'] || res.getHeaders()['content-type'] || '').toLowerCase();
  var ext = ct.indexOf('png') > -1 ? 'png' : ct.indexOf('webp') > -1 ? 'webp' : ct.indexOf('jpeg') > -1 || ct.indexOf('jpg') > -1 ? 'jpg' : '';
  if (!ext) return null;
  var bytes = res.getContent();
  if (!bytes || bytes.length < 1000) return null;
  return { bytes: bytes, ext: ext };
}

function ubahUkuranThumb_(url, lebar) {
  var s = String(url || '');
  return /=s\d+/.test(s) ? s.replace(/=s\d+/, '=s' + lebar) : s;
}

// ---------- Anggota & Izin Drive ----------

function prosesAnggota() {
  var ui = SpreadsheetApp.getUi();
  var cfg = bacaPengaturan_();
  if (!cfg.folder_koleksi_id) { ui.alert('Isi folder_koleksi_id di tab Pengaturan dulu.'); return; }

  var ss = SpreadsheetApp.getActive();
  var sh = wajibSheet_(ss, SHEET.ANGGOTA);
  var masuk = cfg.sheet_form ? imporDariForm_(ss.getSheetByName(cfg.sheet_form), sh) : 0;

  var data = sh.getDataRange().getValues();
  data.shift();
  var cacheIzin = null;
  var diberi = 0, dicabut = 0, gagal = 0;

  data.forEach(function (r, i) {
    var email = String(r[0]).trim().toLowerCase();
    if (!email) return;
    var ingin = String(r[3]).trim() === 'Aktif';
    var punya = String(r[4]).trim() === 'Ya';
    if (ingin === punya) return;
    var baris = sh.getRange(i + 2, 5, 1, 3);
    if (!ingin && !cacheIzin) cacheIzin = daftarSemuaIzinDrive_(cfg.folder_koleksi_id);
    var res = sinkronIzinSatuAnggota_(email, ingin, cfg.folder_koleksi_id, cacheIzin);
    if (res.gagal) {
      gagal++;
      baris.setValues([[r[4], r[5], amanSel_(res.catatan)]]);
    } else {
      ingin ? diberi++ : dicabut++;
      baris.setValues([[res.akses, r[5], '']]);
    }
  });

  ui.alert('Selesai.\nPendaftar baru dari Form: ' + masuk + '\nAkses diberikan: ' + diberi +
    '\nAkses dicabut: ' + dicabut + (gagal ? '\nGagal: ' + gagal + ' (lihat kolom catatan)' : ''));
}

/** Paginasi penuh Drive.Permissions.list agar pencabutan izin tidak gagal di atas 100 anggota (H-1). */
function daftarSemuaIzinDrive_(folderId) {
  var semua = [], pageToken = '';
  do {
    var params = { fields: 'nextPageToken,permissions(id,emailAddress)', pageSize: 100, supportsAllDrives: true };
    if (pageToken) params.pageToken = pageToken;
    var res = Drive.Permissions.list(folderId, params);
    (res.permissions || []).forEach(function (p) { semua.push(p); });
    pageToken = res.nextPageToken || '';
  } while (pageToken);
  return semua;
}

function sinkronIzinSatuAnggota_(email, beri, folderId, daftarIzin) {
  try {
    if (beri) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('format email salah');
      Drive.Permissions.create({ role: 'reader', type: 'user', emailAddress: email },
        folderId, { sendNotificationEmail: false, supportsAllDrives: true });
      return { akses: 'Ya', catatan: '', gagal: false };
    }
    var izin = daftarIzin || daftarSemuaIzinDrive_(folderId);
    var cocok = izin.filter(function (x) { return String(x.emailAddress || '').toLowerCase() === email; });
    cocok.forEach(function (p) { Drive.Permissions.remove(folderId, p.id, { supportsAllDrives: true }); });
    return { akses: 'Tidak', catatan: '', gagal: false };
  } catch (e) {
    return { akses: beri ? 'Tidak' : 'Ya', catatan: 'Gagal: ' + e.message, gagal: true };
  }
}

function imporDariForm_(form, anggota) {
  if (!form || form.getLastRow() < 2) return 0;
  var data = form.getDataRange().getValues();
  var head = data.shift().map(function (h) { return String(h).toLowerCase(); });
  var cari = function (kata) { return head.findIndex(function (h) { return kata.some(function (k) { return h.indexOf(k) > -1; }); }); };
  var iEmail = cari(['email']), iNama = cari(['nama']), iUnit = cari(['unit', 'instansi', 'satker']);
  if (iEmail < 0) throw errAman_('Kolom email tidak ditemukan di tab ' + form.getName() + '.');

  var sudah = {};
  anggota.getDataRange().getValues().slice(1).forEach(function (r) { sudah[String(r[0]).trim().toLowerCase()] = true; });
  var baru = [];
  data.forEach(function (r) {
    var email = String(r[iEmail]).trim().toLowerCase();
    if (!email || sudah[email]) return;
    sudah[email] = true;
    baru.push([amanSel_(email), amanSel_(iNama > -1 ? r[iNama] : ''), amanSel_(iUnit > -1 ? r[iUnit] : ''), 'Menunggu', '', r[0] || new Date(), '']);
  });
  if (baru.length) anggota.getRange(anggota.getLastRow() + 1, 1, baru.length, baru[0].length).setValues(baru);
  return baru.length;
}

// ---------- Pemeriksaan izin file ----------

function periksaIzinFile() {
  var masalah = periksaIzinFileData_(bacaPengaturan_());
  SpreadsheetApp.getUi().alert(masalah.length
    ? 'Perlu dibenahi (ubah ke "Dibatasi" di Drive):\n' + masalah.join('\n')
    : 'Semua file koleksi sudah dibatasi untuk anggota.');
}

function periksaIzinFileData_() {
  var sh = wajibSheet_(SpreadsheetApp.getActive(), SHEET.KOLEKSI);
  var data = sh.getDataRange().getValues();
  var idx = indeksKolom_(data.shift(), KOLOM_KOLEKSI);
  var masalah = [];
  data.forEach(function (r, i) {
    var id = ambilFileId_(r[idx.link_file]);
    if (!id) return;
    try {
      var akses = DriveApp.getFileById(id).getSharingAccess();
      if (akses === DriveApp.Access.ANYONE || akses === DriveApp.Access.ANYONE_WITH_LINK ||
          akses === DriveApp.Access.DOMAIN || akses === DriveApp.Access.DOMAIN_WITH_LINK) {
        masalah.push('Baris ' + (i + 2) + ' (' + (r[idx.id] || 'tanpa kode') + '): berbagi terlalu terbuka (' + akses + ')');
      }
    } catch (e) {
      masalah.push('Baris ' + (i + 2) + ' (' + (r[idx.id] || 'tanpa kode') + '): file tidak ditemukan atau tidak bisa diakses');
    }
  });
  return masalah;
}

// ---------- Keamanan & Autentikasi ----------

function verifikasiGoogle_(idToken, cfg) {
  if (!idToken) throw errAman_('Token Google tidak ditemukan. Silakan masuk ulang.', 'AUTH_EXPIRED');
  if (!cfg.google_client_id) throw errAman_('google_client_id belum diisi di tab Pengaturan.');
  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw errAman_('Sesi Google tidak valid atau kedaluwarsa. Silakan masuk ulang.', 'AUTH_EXPIRED');
  var d = JSON.parse(res.getContentText());
  if (d.aud !== cfg.google_client_id) throw errAman_('Token Google bukan untuk aplikasi ini.', 'AUTH_EXPIRED');
  if (d.iss !== 'https://accounts.google.com' && d.iss !== 'accounts.google.com') throw errAman_('Penerbit token Google tidak valid.', 'AUTH_EXPIRED');
  if (String(d.email_verified) !== 'true' || !d.email) throw errAman_('Email Google belum terverifikasi.', 'AUTH_EXPIRED');
  var expMs = Number(d.exp) * 1000;
  if (!isFinite(expMs) || expMs <= Date.now()) throw errAman_('Sesi Google sudah kedaluwarsa. Silakan masuk ulang.', 'AUTH_EXPIRED');
  return { email: String(d.email).trim().toLowerCase(), nama: String(d.name || d.email).trim() };
}

function wajibPengelola_(req) {
  if (req.admin_token) {
    var klaim = verifikasiTokenSesi_(req.admin_token, ambilSecretSesi_());
    if (klaim) {
      if (klaim.cara === 'google' && !cekEmailPengelola_(klaim.sub)) {
        throw errAman_('Hak pengelola untuk akun ini telah dicabut.', 'AUTH_EXPIRED');
      }
      return klaim;
    }
  }
  throw errAman_('Sesi pengelola berakhir atau tidak valid. Silakan masuk ulang.', 'AUTH_EXPIRED');
}

function cekEmailPengelola_(email) {
  var sh = SpreadsheetApp.getActive().getSheetByName(SHEET.PENGELOLA);
  if (!sh || sh.getLastRow() < 2) return false;
  var target = String(email || '').trim().toLowerCase();
  return sh.getDataRange().getValues().slice(1).some(function (r) {
    return String(r[0] || '').trim().toLowerCase() === target && String(r[2] || '').trim() === 'Aktif';
  });
}

function ambilSecretSesi_() {
  var props = PropertiesService.getScriptProperties();
  var s = props.getProperty('SESSION_SECRET');
  if (!s) {
    s = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('SESSION_SECRET', s);
  }
  return s;
}

function buatHashSandi_(salt, sandi, putaran) {
  var n = putaran || PUTARAN_HASH;
  var val = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(sandi, salt));
  for (var i = 1; i < n; i++) {
    val = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(val + ':' + sandi, salt));
  }
  return 'v2:' + n + ':' + val;
}

function verifikasiSandi_(salt, sandi, hashTersimpan) {
  var h = String(hashTersimpan || '');
  if (h.indexOf('v2:') === 0) {
    var p = h.split(':');
    var n = Math.min(Math.max(Number(p[1]) || PUTARAN_HASH, 1), 10000);
    return samaTetap_(buatHashSandi_(salt, sandi, n), h);
  }
  // Kompatibilitas hash v1 bila akun pengelola sudah dibuat sebelumnya.
  var lama = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + sandi, Utilities.Charset.UTF_8));
  return samaTetap_(lama, h);
}

function buatTokenSesi_(muatan, secret, durasiDetik) {
  var isi = {
    sub: muatan.sub,
    nama: muatan.nama,
    cara: muatan.cara || 'sandi',
    exp: Math.floor(Date.now() / 1000) + (durasiDetik || 8 * 3600)
  };
  var enc = Utilities.base64EncodeWebSafe(JSON.stringify(isi), Utilities.Charset.UTF_8);
  var sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(enc, secret));
  return enc + '.' + sig;
}

function verifikasiTokenSesi_(token, secret) {
  var bagian = String(token || '').split('.');
  if (bagian.length !== 2) return null;
  var ulang = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(bagian[0], secret));
  if (!samaTetap_(bagian[1], ulang)) return null;
  try {
    var isi = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(bagian[0])).getDataAsString());
    if (!isi || !isFinite(isi.exp) || isi.exp < Math.floor(Date.now() / 1000)) return null;
    return isi;
  } catch (e) {
    return null;
  }
}

function samaTetap_(a, b) {
  a = String(a || ''); b = String(b || '');
  if (a.length !== b.length) return false;
  var beda = 0;
  for (var i = 0; i < a.length; i++) beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return beda === 0;
}

// ---------- Utilitas & Validasi ----------

/** Mencegah formula injection Google Sheets (=, +, -, @, tab, CR) (C-1). */
function amanSel_(v) {
  var s = String(v == null ? '' : v);
  return /^\s*[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function linkDrive_(fileId) {
  return 'https://drive.google.com/file/d/' + fileId + '/view';
}

function validasiKoleksiInput_(d) {
  var status = String(d.status || 'Draft').trim();
  if (status !== 'Draft' && status !== 'Terbit') throw errAman_('Status dokumen harus Draft atau Terbit.');
  var judul = String(d.judul || '').trim();
  if (!judul) throw errAman_('Judul dokumen wajib diisi.');
  var link = String(d.link_file || '').trim();
  if (status === 'Terbit' && !ambilFileId_(link)) throw errAman_('Dokumen berstatus Terbit wajib memiliki tautan atau ID Google Drive yang valid.');
  var th = '';
  if (d.tahun !== '' && d.tahun !== null && d.tahun !== undefined) {
    th = Number(d.tahun);
    if (!Number.isInteger(th) || th < 1900 || th > 2100) throw errAman_('Tahun terbit harus berupa angka bulat antara 1900 dan 2100.');
  }
  return {
    id: String(d.id || '').trim(),
    status: status,
    judul: judul,
    penulis: String(d.penulis || '').trim(),
    tahun: th,
    jenis: String(d.jenis || '').trim(),
    kategori: String(d.kategori || '').trim(),
    kata_kunci: String(d.kata_kunci || '').trim(),
    abstrak: String(d.abstrak || '').trim(),
    link_file: link,
    sorotan: d.sorotan === true
  };
}

function validasiPdfBiner_(pdfBase64, namaFile) {
  var b64 = String(pdfBase64 || '').replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  if (!b64) throw errAman_('File PDF wajib dilampirkan.');
  if (b64.length > Math.ceil(MAKS_PDF_BYTE * 4 / 3) + 16) throw errAman_('Ukuran file PDF melebihi batas maksimal 12 MB.');
  var bytes = Utilities.base64Decode(b64);
  if (bytes.length > MAKS_PDF_BYTE) throw errAman_('Ukuran file PDF melebihi batas maksimal 12 MB.');
  if (bytes.length < 5 || bytes[0] !== 37 || bytes[1] !== 80 || bytes[2] !== 68 || bytes[3] !== 70 || bytes[4] !== 45) {
    throw errAman_('File bukan PDF yang valid. Pastikan mengunggah berkas berekstensi .pdf asli.');
  }
  var namaBersih = String(namaFile || 'dokumen.pdf').replace(/[^A-Za-z0-9._ -]/g, '').trim() || 'dokumen.pdf';
  if (!/\.pdf$/i.test(namaBersih)) namaBersih += '.pdf';
  return { bytes: bytes, nama_file: namaBersih.slice(0, 120) };
}

function validasiSetoranInput_(d, opsi) {
  var judul = String(d.judul || '').trim().slice(0, 240);
  if (!judul) throw errAman_('Judul dokumen wajib diisi.');
  var jenis = String(d.jenis || '').trim();
  if (!jenis) throw errAman_('Jenis dokumen wajib dipilih.');
  var kategori = String(d.kategori || '').trim();
  if (opsi && opsi.jenis && opsi.jenis.length && opsi.jenis.indexOf(jenis) < 0) {
    throw errAman_('Jenis dokumen tidak ada di daftar resmi perpustakaan.');
  }
  if (kategori && opsi && opsi.kategori && opsi.kategori.length && opsi.kategori.indexOf(kategori) < 0) {
    throw errAman_('Kategori tidak ada di daftar resmi perpustakaan.');
  }
  var th = d.tahun !== '' && d.tahun !== null && d.tahun !== undefined ? Number(d.tahun) : new Date().getFullYear();
  if (!Number.isInteger(th) || th < 1900 || th > 2100) throw errAman_('Tahun terbit tidak valid.');
  var pdf = validasiPdfBiner_(d.pdf_base64, d.nama_file);
  return {
    judul: judul,
    penulis: String(d.penulis || '').trim().slice(0, 200),
    tahun: th,
    jenis: jenis,
    kategori: kategori,
    kata_kunci: String(d.kata_kunci || '').trim().slice(0, 200),
    abstrak: String(d.abstrak || '').trim().slice(0, 3000),
    nama_file: pdf.nama_file,
    bytes: pdf.bytes
  };
}

function bersihkanDaftarTeks_(arr) {
  var lihat = {}, hasil = [];
  (Array.isArray(arr) ? arr : []).forEach(function (x) {
    var s = String(x || '').trim().slice(0, 80);
    if (!s) return;
    var k = s.toLowerCase();
    if (!lihat[k]) { lihat[k] = true; hasil.push(s); }
  });
  return hasil;
}

/** Murni (tanpa layanan Google) supaya bisa diuji di luar Apps Script. */
function perbaruiBarisStatistik_(cur, tipe, visitor, docId) {
  var tgl = String(cur[0]);
  var sesi = Number(cur[1]) || 0;
  var unik = Number(cur[2]) || 0;
  var buka = Number(cur[3]) || 0;
  var unduh = Number(cur[4]) || 0;
  var ids = String(cur[5] || '').split(',').filter(Boolean);
  var karya = {};
  try { karya = JSON.parse(String(cur[6] || '{}')) || {}; } catch (e) { karya = {}; }

  if (tipe === 'sesi') {
    sesi++;
    if (visitor && ids.indexOf(visitor) < 0) {
      if (ids.length < 1200) ids.push(visitor);
      unik++;
    }
  } else if (tipe === 'buka') {
    buka++;
    if (docId) {
      var kBaru = Object.assign({}, karya);
      kBaru[docId] = (Number(kBaru[docId]) || 0) + 1;
      // Jaga batas sel Google Sheets 50.000 karakter (H-4).
      if (JSON.stringify(kBaru).length <= 45000) karya = kBaru;
    }
  } else if (tipe === 'unduh') {
    unduh++;
  }
  return [tgl, sesi, unik, buka, unduh, ids.join(','), JSON.stringify(karya)];
}

function normTanggal_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  var s = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (s) {
    var d = new Date(s);
    if (!isNaN(d.getTime())) return Utilities.formatDate(d, 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  return '';
}

function susunLaporanStatistik_(baris, periode, hariIni, dariIn, sampaiIn, judulMap) {
  var tahun = hariIni.slice(0, 4);
  var bulan = hariIni.slice(0, 7);
  var dari = tahun + '-01-01', sampai = hariIni, label = 'Tahun Ini (' + tahun + ')';

  if (periode === 'bulan_ini') {
    dari = bulan + '-01';
    label = 'Bulan Ini (' + bulan + ')';
  } else if (periode === '30_hari') {
    var dt = new Date(hariIni + 'T00:00:00Z');
    dt.setUTCDate(dt.getUTCDate() - 29);
    dari = dt.toISOString().slice(0, 10);
    label = '30 Hari Terakhir (' + dari + ' s.d. ' + sampai + ')';
  } else if (periode === 'rentang' && /^\d{4}-\d{2}-\d{2}$/.test(String(dariIn || '')) && /^\d{4}-\d{2}-\d{2}$/.test(String(sampaiIn || ''))) {
    dari = String(dariIn);
    sampai = String(sampaiIn);
    if (dari > sampai) { var tmp = dari; dari = sampai; sampai = tmp; }
    label = dari + ' s.d. ' + sampai;
  }

  var peta = {};
  baris.forEach(function (r) {
    var k = r[0];
    if (!peta[k]) {
      peta[k] = [k, r[1], r[2], r[3], r[4], r[5], r[6]];
    } else {
      var prev = peta[k];
      prev[1] += r[1]; prev[2] += r[2]; prev[3] += r[3]; prev[4] += r[4];
      prev[5] = [prev[5], r[5]].filter(Boolean).join(',');
      try {
        var o1 = JSON.parse(prev[6] || '{}') || {};
        var o2 = JSON.parse(r[6] || '{}') || {};
        Object.keys(o2).forEach(function (id) { o1[id] = (Number(o1[id]) || 0) + (Number(o2[id]) || 0); });
        prev[6] = JSON.stringify(o1);
      } catch (e) {}
    }
  });

  var harian = [];
  var totalSesi = 0, totalBuka = 0, totalUnduh = 0, totalUnikFallback = 0;
  var unikSet = {}, karyaTotal = {};

  var cur = new Date(dari + 'T00:00:00Z');
  var akhir = new Date(sampai + 'T00:00:00Z');
  var batasHari = 0;
  while (cur <= akhir && batasHari < 400) {
    var k = cur.toISOString().slice(0, 10);
    var r = peta[k];
    var s = r ? r[1] : 0, u = r ? r[2] : 0, b = r ? r[3] : 0, d = r ? r[4] : 0;
    totalSesi += s; totalBuka += b; totalUnduh += d; totalUnikFallback += u;
    if (r && r[5]) r[5].split(',').filter(Boolean).forEach(function (id) { unikSet[id] = true; });
    if (r && r[6]) {
      try {
        var obj = JSON.parse(r[6]) || {};
        Object.keys(obj).forEach(function (id) { karyaTotal[id] = (karyaTotal[id] || 0) + (Number(obj[id]) || 0); });
      } catch (e) {}
    }
    harian.push({ tanggal: k, sesi: s, pengunjung_unik: u, pembukaan: b, unduhan: d });
    cur.setUTCDate(cur.getUTCDate() + 1);
    batasHari++;
  }

  var topKarya = Object.keys(karyaTotal).map(function (id) {
    var info = (judulMap && judulMap[id]) || {};
    return { id: id, judul: info.judul || id, jenis: info.jenis || '', pembukaan: karyaTotal[id] };
  }).sort(function (a, b) { return b.pembukaan - a.pembukaan; }).slice(0, 15);

  return {
    periode: periode,
    label_periode: label,
    dari: dari,
    sampai: sampai,
    terpotong: cur <= akhir,
    ringkasan: {
      sesi: totalSesi,
      pengunjung_unik: Object.keys(unikSet).length || totalUnikFallback,
      pembukaan: totalBuka,
      unduhan: totalUnduh
    },
    harian: harian,
    top_karya: topKarya
  };
}

function petaBarisSetoran_(r, idx) {
  return {
    id_setoran: String(r[idx.id_setoran] || ''),
    tgl_setor: normTanggal_(r[idx.tgl_setor]),
    email: String(r[idx.email] || '').trim().toLowerCase(),
    nama_penyetor: String(r[idx.nama_penyetor] || '').trim(),
    judul: String(r[idx.judul] || '').trim(),
    penulis: String(r[idx.penulis] || '').trim(),
    tahun: r[idx.tahun] ? Number(r[idx.tahun]) : '',
    jenis: String(r[idx.jenis] || '').trim(),
    kategori: String(r[idx.kategori] || '').trim(),
    kata_kunci: String(r[idx.kata_kunci] || '').trim(),
    abstrak: String(r[idx.abstrak] || '').trim(),
    file_id: String(r[idx.file_id] || '').trim(),
    nama_file: String(r[idx.nama_file] || '').trim(),
    status: String(r[idx.status] || 'Menunggu').trim(),
    catatan_admin: String(r[idx.catatan_admin] || '').trim(),
    id_koleksi: String(r[idx.id_koleksi] || '').trim()
  };
}

function bacaOpsiKategori_(ss) {
  var shKat = ss.getSheetByName(SHEET.KATEGORI);
  var rawKat = shKat ? shKat.getDataRange().getValues().slice(1) : [];
  return {
    jenis: rawKat.map(function (r) { return String(r[0] || '').trim(); }).filter(String),
    kategori: rawKat.map(function (r) { return String(r[1] || '').trim(); }).filter(String)
  };
}

function idUrutBaru_(prefix, idAda, tahun) {
  var th = Number(tahun) || new Date().getFullYear();
  var re = new RegExp('^' + prefix + '-\\d{4}-(\\d+)$');
  var maks = idAda.reduce(function (m, id) {
    var x = String(id).match(re);
    return x ? Math.max(m, Number(x[1])) : m;
  }, 0);
  return prefix + '-' + th + '-' + String(maks + 1).padStart(4, '0');
}

function cariAnggota_(sh, email) {
  if (!sh || sh.getLastRow() < 2) return null;
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim().toLowerCase() === email) return { baris: i + 1, data: rows[i] };
  }
  return null;
}

function ambilFileId_(teks) {
  var s = String(teks || '').trim();
  var m = s.match(/\/d\/([-\w]{20,})/) || s.match(/[?&]id=([-\w]{20,})/) || s.match(/^([-\w]{20,})$/);
  return m ? m[1] : '';
}

function ambilSpreadsheetId_(teks) {
  var s = String(teks || '').trim();
  var m = s.match(/\/spreadsheets\/d\/([-\w]{20,})/) || s.match(/\/d\/([-\w]{20,})/) || s.match(/^([-\w]{20,})$/);
  return m ? m[1] : '';
}

var BIDANG_IMPOR = ['judul', 'penulis', 'tahun', 'jenis', 'kategori', 'kata_kunci', 'abstrak', 'link_file'];

function normalisasiPetaImpor_(peta, jmlKolom) {
  var hasil = {};
  BIDANG_IMPOR.forEach(function (k) {
    var v = peta && peta[k] !== undefined && peta[k] !== '' && peta[k] !== null ? Number(peta[k]) : -1;
    hasil[k] = Number.isInteger(v) && v >= 0 && v < jmlKolom ? v : -1;
  });
  return hasil;
}

/** Deteksi indeks kolom secara otomatis dari baris header Google Form / Sheets. */
function deteksiPemetaanKolom_(headers) {
  var low = (headers || []).map(function (h) { return String(h || '').trim().toLowerCase(); });
  var dipakai = {};
  var cari = function (kata) {
    for (var i = 0; i < low.length; i++) {
      if (dipakai[i]) continue;
      for (var j = 0; j < kata.length; j++) {
        if (low[i].indexOf(kata[j]) > -1) { dipakai[i] = true; return i; }
      }
    }
    return -1;
  };
  return {
    link_file: cari(['link_file', 'link file', 'tautan', 'upload', 'unggah', 'berkas', 'pdf', 'drive', 'lampiran', 'file']),
    judul: cari(['judul', 'title', 'nama karya', 'laporan', 'karya']),
    penulis: cari(['penulis', 'nama peserta', 'nama lengkap', 'penyusun', 'author', 'nama']),
    tahun: cari(['tahun', 'year']),
    jenis: cari(['jenis', 'tipe', 'type']),
    kategori: cari(['kategori', 'topik', 'bidang', 'tema']),
    kata_kunci: cari(['kata kunci', 'kata_kunci', 'keyword', 'tag']),
    abstrak: cari(['abstrak', 'ringkasan', 'deskripsi', 'sinopsis'])
  };
}

/** Evaluasi murni seluruh baris impor batch (validasi + anti-duplikat) agar mudah diuji. */
function evaluasiBarisImpor_(rows, peta, bawaan, terpakai) {
  var statusDefault = bawaan && bawaan.status === 'Draft' ? 'Draft' : 'Terbit';
  var tahunDefault = (bawaan && Number.isInteger(Number(bawaan.tahun)) && Number(bawaan.tahun) >= 1900 && Number(bawaan.tahun) <= 2100)
    ? Number(bawaan.tahun) : new Date().getFullYear();
  var jenisDefault = String((bawaan && bawaan.jenis) || '').trim();
  var katDefault = String((bawaan && bawaan.kategori) || '').trim();
  var sudah = Object.assign({}, terpakai || {});
  var ambil = function (r, k) {
    var i = peta && peta[k] >= 0 ? peta[k] : -1;
    return i >= 0 && i < r.length ? String(r[i] == null ? '' : r[i]).trim() : '';
  };

  var ringkasan = { total: 0, siap: 0, duplikat: 0, tidak_lengkap: 0 };
  var item = [];
  (rows || []).forEach(function (r, idx) {
    var adaIsi = r.some(function (sel) { return String(sel == null ? '' : sel).trim() !== ''; });
    if (!adaIsi) return;
    ringkasan.total++;
    var judul = ambil(r, 'judul').slice(0, 240);
    var penulis = ambil(r, 'penulis').slice(0, 200);
    var thRaw = Number(ambil(r, 'tahun'));
    var tahun = Number.isInteger(thRaw) && thRaw >= 1900 && thRaw <= 2100 ? thRaw : tahunDefault;
    var jenis = ambil(r, 'jenis') || jenisDefault;
    var kategori = ambil(r, 'kategori') || katDefault;
    var kata_kunci = ambil(r, 'kata_kunci').slice(0, 200);
    var abstrak = ambil(r, 'abstrak').slice(0, 3000);
    var fileId = ambilFileId_(ambil(r, 'link_file'));

    var statusImpor = 'siap';
    var alasan = '';
    if (!judul) {
      statusImpor = 'tidak_lengkap';
      alasan = 'Judul kosong';
    } else if (statusDefault === 'Terbit' && !fileId) {
      statusImpor = 'tidak_lengkap';
      alasan = 'Link PDF Drive tidak valid';
    } else if (fileId && sudah[fileId]) {
      statusImpor = 'duplikat';
      alasan = 'File sudah ada (' + sudah[fileId] + ')';
    } else if (fileId) {
      sudah[fileId] = 'batch ini';
    }

    ringkasan[statusImpor]++;
    item.push({
      baris: idx + 2,
      judul: judul,
      penulis: penulis,
      tahun: tahun,
      jenis: jenis,
      kategori: kategori,
      kata_kunci: kata_kunci,
      abstrak: abstrak,
      file_id: fileId,
      status_dok: statusDefault,
      status_impor: statusImpor,
      alasan: alasan
    });
  });
  return { ringkasan: ringkasan, item: item };
}

function pisah_(teks) {
  return String(teks || '').split(/[;\n]/).map(function (s) { return s.trim(); }).filter(String);
}

function indeksKolom_(head, wajib) {
  var idx = {};
  wajib.forEach(function (k) {
    idx[k] = head.indexOf(k);
    if (idx[k] < 0) throw errAman_('Kolom "' + k + '" tidak ada. Jalankan menu Siapkan sheet.');
  });
  return idx;
}

function wajibSheet_(ss, nama) {
  var sh = ss.getSheetByName(nama);
  if (!sh) throw errAman_('Tab "' + nama + '" tidak ditemukan. Jalankan menu Repositori > Siapkan sheet.');
  return sh;
}

function bacaPengaturan_() {
  var cfg = {};
  var sh = wajibSheet_(SpreadsheetApp.getActive(), SHEET.PENGATURAN);
  sh.getDataRange().getValues().slice(1).forEach(function (r) { if (r[0]) cfg[String(r[0]).trim()] = String(r[1]).trim(); });
  return cfg;
}

function ambilAtauBuat_(ss, nama, header) {
  var sh = ss.getSheetByName(nama) || ss.insertSheet(nama);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function daftar_(nilai) {
  return SpreadsheetApp.newDataValidation().requireValueInList(nilai, true).build();
}
