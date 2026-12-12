/**
 * Repositori Perpustakaan BDK Bandung, sisi admin & API (Google Sheets + Apps Script).
 * Pengunjung katalog publik membaca catalog.json statis (tidak menyentuh script ini).
 * Script ini berjalan untuk:
 *   1. Menu "Repositori" di Google Sheets.
 *   2. Web App API (doPost) bagi halaman Anggota (login Google) & Panel Pengelola di website.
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

var PENGATURAN_AWAL = [
  ['nama_repo', 'Repositori Perpustakaan', 'Judul besar di beranda'],
  ['nama_instansi', 'Balai Diklat Keagamaan Bandung', 'Tampil di kepala dan kaki halaman'],
  ['alamat', 'Jl. Soekarno Hatta No. 716 Kota Bandung', 'Alamat kantor di kaki halaman'],
  ['deskripsi', 'Kumpulan laporan aktualisasi, aksi perubahan, dan karya tulis pegawai serta peserta pelatihan di lingkungan Balai Diklat Keagamaan Bandung.', 'Kalimat pembuka di beranda'],
  ['link_daftar', '', 'Opsional: link Google Form pendaftaran anggota jika tidak pakai daftar langsung di web'],
  ['email_kontak', '', 'Email perpustakaan untuk pertanyaan'],
  ['folder_koleksi_id', '', 'ID folder Drive tempat semua PDF koleksi'],
  ['folder_setoran_id', '', 'ID folder Drive karantina untuk unggahan peserta yang belum disetujui'],
  ['sheet_form', '', 'Opsional: nama tab jawaban Google Form anggota, misalnya: Form Responses 1'],
  ['github_repo', 'bdkbandung/repo-perpustakaan', 'Format: pemilik/nama-repo'],
  ['github_branch', 'main', ''],
  ['github_path', 'docs/data/catalog.json', 'Lokasi file katalog di repo'],
  ['api_url', '', 'URL Web App hasil Deploy > Aplikasi Web (untuk login anggota & panel pengelola)'],
  ['google_client_id', '', 'OAuth 2.0 Client ID (Web) dari Google Cloud Console untuk Masuk dengan Google']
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
  c('jenis').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(kat.getRange('A2:A'), true).build());
  c('kategori').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(kat.getRange('B2:B'), true).build());
  c('sorotan').insertCheckboxes();
  c('abstrak').setWrap(true);

  var ang = ambilAtauBuat_(ss, SHEET.ANGGOTA, KOLOM_ANGGOTA);
  ang.getRange(2, 4, ang.getMaxRows() - 1, 1)
    .setDataValidation(daftar_(['Menunggu', 'Aktif', 'Nonaktif', 'Ditolak']));

  var str = ambilAtauBuat_(ss, SHEET.SETORAN, KOLOM_SETORAN);
  str.getRange(2, KOLOM_SETORAN.indexOf('status') + 1, str.getMaxRows() - 1, 1)
    .setDataValidation(daftar_(['Menunggu', 'Disetujui', 'Ditolak']));

  ambilAtauBuat_(ss, SHEET.STATISTIK, KOLOM_STATISTIK);

  var pgl = ambilAtauBuat_(ss, SHEET.PENGELOLA, KOLOM_PENGELOLA);
  pgl.getRange(2, 3, pgl.getMaxRows() - 1, 1)
    .setDataValidation(daftar_(['Aktif', 'Nonaktif']));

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
  var props = PropertiesService.getScriptProperties();
  props.setProperties({
    ADMIN_USER: user,
    ADMIN_SALT: salt,
    ADMIN_HASH: hash,
    SESSION_SECRET: props.getProperty('SESSION_SECRET') || (Utilities.getUuid() + Utilities.getUuid())
  });
  ui.alert('Akun pengelola tersimpan aman sebagai hash di Script Properties.');
}

// ---------- Web App API (Anggota & Pengelola) ----------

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
    if (aksi === 'daftar_anggota') return responJson_(apiDaftarAnggota_(req, cfg));
    if (aksi === 'daftar_setoran_saya') return responJson_(apiDaftarSetoranSaya_(req, cfg));
    if (aksi === 'unggah_setoran') return responJson_(apiUnggahSetoran_(req, cfg));
    if (aksi === 'masuk_pengelola') return responJson_(apiMasukPengelola_(req, cfg));

    // Aksi di bawah ini khusus pengelola terautentikasi
    var admin = wajibPengelola_(req, cfg);
    if (aksi === 'ringkasan_pengelola') return responJson_(apiRingkasanPengelola_(admin, cfg));
    if (aksi === 'ubah_status_anggota') return responJson_(apiUbahStatusAnggota_(req, cfg));
    if (aksi === 'proses_setoran') return responJson_(apiProsesSetoran_(req, cfg));
    if (aksi === 'daftar_file_drive') return responJson_(apiDaftarFileDrive_(cfg));
    if (aksi === 'unggah_pdf_pengelola') return responJson_(apiUnggahPdfPengelola_(req, cfg));
    if (aksi === 'simpan_kategori') return responJson_(apiSimpanKategori_(req));
    if (aksi === 'laporan_statistik') return responJson_(apiLaporanStatistik_(req));
    if (aksi === 'simpan_koleksi') return responJson_(apiSimpanKoleksi_(req));
    if (aksi === 'hapus_koleksi') return responJson_(apiHapusKoleksi_(req));
    if (aksi === 'terbitkan_katalog') return responJson_(apiTerbitkanKatalog_(cfg));
    if (aksi === 'periksa_izin') return responJson_({ ok: true, masalah: periksaIzinFileData_() });

    return responJson_({ ok: false, pesan: 'Aksi tidak dikenali.' });
  } catch (err) {
    return responJson_({ ok: false, pesan: err && err.message ? err.message : 'Terjadi kesalahan di server.' });
  }
}

function responJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// --- API Anggota ---

function apiStatusAnggota_(req, cfg) {
  var g = verifikasiGoogle_(req.id_token, cfg);
  var sh = SpreadsheetApp.getActive().getSheetByName(SHEET.ANGGOTA);
  var baris = cariAnggota_(sh, g.email);
  return {
    ok: true,
    anggota: {
      email: g.email,
      nama: (baris && baris.data[1]) || g.nama,
      unit: (baris && baris.data[2]) || '',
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
  if (!nama || !unit) throw new Error('Nama lengkap dan unit kerja wajib diisi.');

  var sh = SpreadsheetApp.getActive().getSheetByName(SHEET.ANGGOTA);
  var ada = cariAnggota_(sh, g.email);
  if (ada) {
    var st = String(ada.data[3] || '');
    if (st === 'Aktif') throw new Error('Akun ini sudah berstatus Aktif.');
    if (st === 'Nonaktif') throw new Error('Akun ini dinonaktifkan. Hubungi pustakawan untuk mengaktifkan kembali.');
    sh.getRange(ada.baris, 2, 1, 3).setValues([[nama, unit, 'Menunggu']]);
  } else {
    sh.appendRow([g.email, nama, unit, 'Menunggu', '', new Date(), 'Daftar lewat web']);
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
  var ang = cariAnggota_(ss.getSheetByName(SHEET.ANGGOTA), g.email);
  if (!ang || String(ang.data[3] || '').trim() !== 'Aktif') {
    throw new Error('Hanya anggota berstatus Aktif yang dapat mengunggah dokumen.');
  }
  var folderTargetId = cfg.folder_setoran_id || cfg.folder_koleksi_id;
  if (!folderTargetId) throw new Error('Folder penyimpanan setoran belum diatur oleh pustakawan.');

  var sh = ambilAtauBuat_(ss, SHEET.SETORAN, KOLOM_SETORAN);
  var raw = sh.getDataRange().getValues();
  var idx = indeksKolom_(raw.shift(), KOLOM_SETORAN);
  var menungguSaya = raw.filter(function (r) {
    return String(r[idx.email] || '').trim().toLowerCase() === g.email && String(r[idx.status] || '').trim() === 'Menunggu';
  }).length;
  if (menungguSaya >= MAKS_ANTREAN_ANGGOTA) {
    throw new Error('Anda masih memiliki ' + MAKS_ANTREAN_ANGGOTA + ' setoran yang menunggu persetujuan. Tunggu diproses pustakawan.');
  }

  var d = validasiSetoranInput_(req);
  var idSetoran = idSetoranBaru_(raw.map(function (r) { return String(r[idx.id_setoran] || ''); }), d.tahun);
  var blob = Utilities.newBlob(d.bytes, 'application/pdf', idSetoran + ' - ' + d.nama_file);
  var file = DriveApp.getFolderById(folderTargetId).createFile(blob);
  try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) {}

  var namaPenyetor = String(ang.data[1] || g.nama || g.email).trim();
  sh.appendRow([
    idSetoran, new Date(), g.email, namaPenyetor, d.judul, d.penulis || namaPenyetor,
    d.tahun, d.jenis, d.kategori, d.kata_kunci, d.abstrak, file.getId(), d.nama_file,
    'Menunggu', '', ''
  ]);
  var res = apiDaftarSetoranSaya_(req, cfg);
  res.id_setoran = idSetoran;
  return res;
}

// --- API Pengelola ---

function apiMasukPengelola_(req, cfg) {
  if (req.id_token) {
    var g = verifikasiGoogle_(req.id_token, cfg);
    if (!cekEmailPengelola_(g.email)) {
      throw new Error('Akun Google ' + g.email + ' belum terdaftar sebagai pengelola aktif.');
    }
    var token = buatTokenSesi_({ sub: g.email, nama: g.nama, cara: 'google' }, ambilSecretSesi_());
    return { ok: true, admin_token: token, nama: g.nama, email: g.email };
  }

  var user = String(req.username || '').trim().toLowerCase();
  var sandi = String(req.password || '');
  var props = PropertiesService.getScriptProperties();
  var simpanUser = props.getProperty('ADMIN_USER');
  var salt = props.getProperty('ADMIN_SALT');
  var hash = props.getProperty('ADMIN_HASH');
  if (!simpanUser || !salt || !hash) {
    throw new Error('Akun username/sandi pengelola belum diatur. Jalankan menu Repositori > Atur akun pengelola di Sheets.');
  }
  if (user !== simpanUser || !samaTetap_(buatHashSandi_(salt, sandi), hash)) {
    throw new Error('Username atau kata sandi salah.');
  }
  var sesi = buatTokenSesi_({ sub: user, nama: 'Pengelola (' + user + ')', cara: 'sandi' }, ambilSecretSesi_());
  return { ok: true, admin_token: sesi, nama: 'Pengelola (' + user + ')', email: user };
}

function apiRingkasanPengelola_(admin, cfg) {
  var ss = SpreadsheetApp.getActive();
  var shKol = ss.getSheetByName(SHEET.KOLEKSI);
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
      tgl: r[idx.tgl_input] instanceof Date ? r[idx.tgl_input].toISOString().slice(0, 10) : String(r[idx.tgl_input] || '')
    };
  });

  var shAng = ss.getSheetByName(SHEET.ANGGOTA);
  var rawAng = shAng.getDataRange().getValues().slice(1);
  var anggota = rawAng.filter(function (r) { return String(r[0] || '').trim(); }).map(function (r) {
    return {
      email: String(r[0]).trim().toLowerCase(),
      nama: String(r[1] || '').trim(),
      unit: String(r[2] || '').trim(),
      status: String(r[3] || 'Menunggu').trim(),
      akses_drive: String(r[4] || '').trim(),
      tgl_daftar: r[5] instanceof Date ? r[5].toISOString().slice(0, 10) : String(r[5] || ''),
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
      folder_setoran_siap: !!cfg.folder_setoran_id,
      google_siap: !!cfg.google_client_id
    }
  };
}

function apiProsesSetoran_(req, cfg) {
  var idSetoran = String(req.id_setoran || '').trim();
  var keputusan = String(req.keputusan || '').trim();
  var catatan = String(req.catatan || '').trim().slice(0, 300);
  if (keputusan !== 'Setujui' && keputusan !== 'Tolak') throw new Error('Keputusan harus Setujui atau Tolak.');

  var ss = SpreadsheetApp.getActive();
  var shStr = ss.getSheetByName(SHEET.SETORAN);
  if (!shStr || shStr.getLastRow() < 2) throw new Error('Tab Setoran masih kosong.');
  var raw = shStr.getDataRange().getValues();
  var idx = indeksKolom_(raw.shift(), KOLOM_SETORAN);

  var barisNo = -1, baris = null;
  for (var i = 0; i < raw.length; i++) {
    if (String(raw[i][idx.id_setoran] || '').trim() === idSetoran) {
      barisNo = i + 2;
      baris = raw[i];
      break;
    }
  }
  if (barisNo < 0) throw new Error('Setoran tidak ditemukan: ' + idSetoran);
  if (String(baris[idx.status] || '').trim() !== 'Menunggu') {
    throw new Error('Setoran ' + idSetoran + ' sudah diproses sebelumnya.');
  }

  var fileId = String(baris[idx.file_id] || '').trim();
  if (keputusan === 'Tolak') {
    if (fileId) { try { DriveApp.getFileById(fileId).setTrashed(true); } catch (e) {} }
    shStr.getRange(barisNo, idx.status + 1, 1, 2).setValues([['Ditolak', catatan || 'Perlu perbaikan dokumen.']]);
    return { ok: true, id_setoran: idSetoran, status: 'Ditolak', catatan_admin: catatan || 'Perlu perbaikan dokumen.' };
  }

  if (!cfg.folder_koleksi_id) throw new Error('folder_koleksi_id belum diisi di tab Pengaturan.');
  var shKol = ss.getSheetByName(SHEET.KOLEKSI);
  var kolRaw = shKol.getDataRange().getValues();
  var kolHead = kolRaw.shift();
  var kolIdx = indeksKolom_(kolHead, KOLOM_KOLEKSI);
  var idKol = idBaru_(kolRaw.map(function (r) { return String(r[kolIdx.id] || ''); }), baris[idx.tahun]);

  if (fileId) {
    var file = DriveApp.getFileById(fileId);
    file.setName(idKol + '.pdf');
    file.moveTo(DriveApp.getFolderById(cfg.folder_koleksi_id));
  }

  var baruKol = new Array(kolHead.length).fill('');
  baruKol[kolIdx.id] = idKol;
  baruKol[kolIdx.status] = 'Terbit';
  baruKol[kolIdx.judul] = String(baris[idx.judul] || '').trim();
  baruKol[kolIdx.penulis] = String(baris[idx.penulis] || '').trim();
  baruKol[kolIdx.tahun] = baris[idx.tahun] ? Number(baris[idx.tahun]) : '';
  baruKol[kolIdx.jenis] = String(baris[idx.jenis] || '').trim();
  baruKol[kolIdx.kategori] = String(baris[idx.kategori] || '').trim();
  baruKol[kolIdx.kata_kunci] = String(baris[idx.kata_kunci] || '').trim();
  baruKol[kolIdx.abstrak] = String(baris[idx.abstrak] || '').trim();
  baruKol[kolIdx.link_file] = fileId ? 'https://drive.google.com/file/d/' + fileId + '/view' : '';
  baruKol[kolIdx.sorotan] = req.sorotan === true;
  baruKol[kolIdx.tgl_input] = new Date();
  shKol.appendRow(baruKol);

  shStr.getRange(barisNo, idx.status + 1, 1, 3).setValues([['Disetujui', catatan, idKol]]);
  return { ok: true, id_setoran: idSetoran, status: 'Disetujui', id_koleksi: idKol, catatan_admin: catatan };
}

function apiUbahStatusAnggota_(req, cfg) {
  var email = String(req.email || '').trim().toLowerCase();
  var status = String(req.status || '').trim();
  if (['Menunggu', 'Aktif', 'Nonaktif', 'Ditolak'].indexOf(status) < 0) throw new Error('Status anggota tidak valid.');

  var sh = SpreadsheetApp.getActive().getSheetByName(SHEET.ANGGOTA);
  var ada = cariAnggota_(sh, email);
  if (!ada) throw new Error('Anggota tidak ditemukan: ' + email);

  sh.getRange(ada.baris, 4).setValue(status);
  var hasilDrive = { akses: String(ada.data[4] || ''), catatan: '' };
  if (cfg.folder_koleksi_id) {
    var ingin = status === 'Aktif';
    var punya = String(ada.data[4] || '').trim() === 'Ya';
    if (ingin !== punya) {
      hasilDrive = sinkronIzinSatuAnggota_(email, ingin, cfg.folder_koleksi_id);
      sh.getRange(ada.baris, 5, 1, 3).setValues([[hasilDrive.akses, ada.data[5] || new Date(), hasilDrive.catatan]]);
    }
  }
  return { ok: true, email: email, status: status, akses_drive: hasilDrive.akses, catatan: hasilDrive.catatan };
}

function apiSimpanKoleksi_(req) {
  var d = validasiKoleksiInput_(req.dokumen || {});
  var sh = SpreadsheetApp.getActive().getSheetByName(SHEET.KOLEKSI);
  var data = sh.getDataRange().getValues();
  var head = data.shift();
  var idx = indeksKolom_(head, KOLOM_KOLEKSI);

  var barisEdit = -1;
  var ids = data.map(function (r, i) {
    var cur = String(r[idx.id] || '');
    if (d.id && cur === d.id) barisEdit = i + 2;
    return cur;
  });

  var id = d.id || idBaru_(ids, d.tahun);
  var tgl = (barisEdit > 0 && data[barisEdit - 2][idx.tgl_input]) || new Date();
  var baris = new Array(head.length).fill('');
  baris[idx.id] = id;
  baris[idx.status] = d.status;
  baris[idx.judul] = d.judul;
  baris[idx.penulis] = d.penulis;
  baris[idx.tahun] = d.tahun;
  baris[idx.jenis] = d.jenis;
  baris[idx.kategori] = d.kategori;
  baris[idx.kata_kunci] = d.kata_kunci;
  baris[idx.abstrak] = d.abstrak;
  baris[idx.link_file] = d.link_file;
  baris[idx.sorotan] = d.sorotan;
  baris[idx.tgl_input] = tgl;

  if (barisEdit > 0) sh.getRange(barisEdit, 1, 1, head.length).setValues([baris]);
  else sh.appendRow(baris);

  return { ok: true, id: id, baru: barisEdit < 0 };
}

function apiHapusKoleksi_(req) {
  var id = String(req.id || '').trim();
  if (!id) throw new Error('Kode dokumen wajib diisi.');
  var sh = SpreadsheetApp.getActive().getSheetByName(SHEET.KOLEKSI);
  var data = sh.getDataRange().getValues();
  var idx = indeksKolom_(data.shift(), KOLOM_KOLEKSI);
  for (var i = 0; i < data.length; i++) {
    if (String(data[i][idx.id] || '') === id) {
      sh.deleteRow(i + 2);
      return { ok: true, id: id };
    }
  }
  throw new Error('Dokumen tidak ditemukan: ' + id);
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
  if (!cfg.folder_koleksi_id) throw new Error('folder_koleksi_id belum diisi di tab Pengaturan.');
  var ss = SpreadsheetApp.getActive();
  var shKol = ss.getSheetByName(SHEET.KOLEKSI);
  var terpakai = {};
  if (shKol && shKol.getLastRow() >= 2) {
    var raw = shKol.getDataRange().getValues();
    var idx = indeksKolom_(raw.shift(), KOLOM_KOLEKSI);
    raw.forEach(function (r) {
      var fid = ambilFileId_(r[idx.link_file]);
      if (fid) terpakai[fid] = String(r[idx.id] || 'terdaftar');
    });
  }
  var q = "'" + cfg.folder_koleksi_id.replace(/'/g, '') + "' in parents and trashed = false and mimeType = 'application/pdf'";
  var res = Drive.Files.list({
    q: q,
    orderBy: 'modifiedTime desc',
    pageSize: 100,
    fields: 'files(id,name,size,modifiedTime)',
    supportsAllDrives: true,
    includeItemsFromAllDrives: true
  });
  var files = (res.files || []).map(function (f) {
    return {
      id: f.id,
      nama: f.name,
      ukuran: Number(f.size) || 0,
      tgl: String(f.modifiedTime || '').slice(0, 10),
      link: 'https://drive.google.com/file/d/' + f.id + '/view',
      kode_koleksi: terpakai[f.id] || ''
    };
  });
  return { ok: true, files: files };
}

function apiUnggahPdfPengelola_(req, cfg) {
  if (!cfg.folder_koleksi_id) throw new Error('folder_koleksi_id belum diisi di tab Pengaturan.');
  var d = validasiPdfBiner_(req.pdf_base64, req.nama_file);
  var blob = Utilities.newBlob(d.bytes, 'application/pdf', d.nama_file);
  var file = DriveApp.getFolderById(cfg.folder_koleksi_id).createFile(blob);
  try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) {}
  return {
    ok: true,
    id: file.getId(),
    nama: file.getName(),
    link: 'https://drive.google.com/file/d/' + file.getId() + '/view'
  };
}

function apiSimpanKategori_(req) {
  var jenis = bersihkanDaftarTeks_(req.jenis || []);
  var kategori = bersihkanDaftarTeks_(req.kategori || []);
  if (!jenis.length) throw new Error('Minimal harus ada 1 jenis dokumen.');
  if (!kategori.length) throw new Error('Minimal harus ada 1 kategori.');

  var ss = SpreadsheetApp.getActive();
  var sh = ambilAtauBuat_(ss, SHEET.KATEGORI, ['jenis', 'kategori']);
  var maks = Math.max(jenis.length, kategori.length);
  var baris = [];
  for (var i = 0; i < maks; i++) baris.push([jenis[i] || '', kategori[i] || '']);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).clearContent();
  sh.getRange(2, 1, baris.length, 2).setValues(baris);
  return { ok: true, opsi: { jenis: jenis, kategori: kategori } };
}

function apiCatatAktivitas_(req) {
  var tipe = String(req.tipe || '').trim();
  if (['sesi', 'buka', 'unduh'].indexOf(tipe) < 0) return { ok: true, diabaikan: true };
  var visitor = String(req.visitor || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
  var docId = String(req.doc_id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
  var tgl = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(4000)) return { ok: true, sibuk: true };
  try {
    var ss = SpreadsheetApp.getActive();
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
    if (barisNo > 0) {
      sh.getRange(barisNo, 1).setNumberFormat('@');
      sh.getRange(barisNo, 1, 1, KOLOM_STATISTIK.length).setValues([hasil]);
    } else {
      sh.getRange(last + 1, 1).setNumberFormat('@');
      sh.getRange(last + 1, 1, 1, KOLOM_STATISTIK.length).setValues([hasil]);
    }
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function apiLaporanStatistik_(req) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(SHEET.STATISTIK);
  var raw = (sh && sh.getLastRow() >= 2) ? sh.getDataRange().getValues().slice(1) : [];
  var baris = raw.map(function (r) {
    return [normTanggal_(r[0]), Number(r[1]) || 0, Number(r[2]) || 0, Number(r[3]) || 0, Number(r[4]) || 0, String(r[5] || ''), String(r[6] || '{}')];
  }).filter(function (r) { return /^\d{4}-\d{2}-\d{2}$/.test(r[0]); });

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

// ---------- Terbitkan katalog (dipakai menu Sheets & API Pengelola) ----------

function terbitkanKatalog() {
  var ui = SpreadsheetApp.getUi();
  var hasil = bangunDanKirimKatalog_(bacaPengaturan_());
  var pesan = hasil.katalog.koleksi.length + ' dokumen diterbitkan. Website diperbarui dalam 1 sampai 2 menit.';
  if (hasil.dilewati.length) pesan += '\n\nDilewati karena belum lengkap:\n' + hasil.dilewati.join('\n');
  ui.alert(pesan);
}

function bangunDanKirimKatalog_(cfg) {
  var sh = SpreadsheetApp.getActive().getSheetByName(SHEET.KOLEKSI);
  var data = sh.getDataRange().getValues();
  var head = data.shift();
  var idx = indeksKolom_(head, KOLOM_KOLEKSI);

  var ids = data.map(function (r) { return String(r[idx.id] || ''); });
  var berubah = false;
  data.forEach(function (r, i) {
    if (!String(r[idx.judul]).trim()) return;
    if (!r[idx.id]) { r[idx.id] = idBaru_(ids, r[idx.tahun]); ids[i] = r[idx.id]; berubah = true; }
    if (!r[idx.tgl_input]) { r[idx.tgl_input] = new Date(); berubah = true; }
  });
  if (berubah) sh.getRange(2, 1, data.length, head.length).setValues(data);

  var hasil = susunKatalog_(data, idx, cfg);
  if (!hasil.katalog.koleksi.length) {
    throw new Error('Belum ada baris berstatus Terbit yang lengkap. Tidak ada yang diterbitkan.');
  }
  sinkronSampulKeGitHub_(hasil.katalog.koleksi, cfg);
  kirimKeGitHub_(JSON.stringify(hasil.katalog), cfg);
  return hasil;
}

/** Murni (tanpa layanan Google) supaya bisa diuji di luar Apps Script. */
function susunKatalog_(rows, idx, cfg) {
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
      tgl: r[idx.tgl_input] instanceof Date ? r[idx.tgl_input].toISOString().slice(0, 10) : String(r[idx.tgl_input] || '')
    });
  });
  koleksi.sort(function (a, b) { return b.tgl < a.tgl ? -1 : b.tgl > a.tgl ? 1 : 0; });
  return {
    katalog: {
      diperbarui: new Date().toISOString(),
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
  if (!token) throw new Error('Token GitHub belum disimpan. Pakai menu Repositori > Simpan token GitHub.');
  if (!cfg.github_repo) throw new Error('Isi github_repo di tab Pengaturan.');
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
    throw new Error('GitHub menolak (' + res.getResponseCode() + '). Cek token dan github_repo. Detail: ' + res.getContentText().slice(0, 300));
  }
}

/**
 * Mengambil gambar sampul halaman 1 PDF dari Drive (hanya untuk dokumen baru yang
 * belum punya file di docs/sampul/) lalu mengunggahnya ke GitHub Pages agar pengunjung
 * publik tetap melihat sampul asli sementara PDF lengkap tetap Dibatasi di Drive.
 */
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
    if (ada[it.id]) { it.sampul = ada[it.id]; return; }
    if (baru >= MAKS_SAMPUL_PER_TERBIT || !it.file) return;
    try {
      var gbr = ambilThumbnailDrive_(it.file);
      if (!gbr) return;
      var nama = it.id + '.' + gbr.ext;
      unggahFileGitHub_('docs/sampul/' + nama, Utilities.base64Encode(gbr.bytes), 'Tambah sampul ' + it.id, cfg);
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
  var sh = ss.getSheetByName(SHEET.ANGGOTA);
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
    if (!ingin && !cacheIzin) {
      cacheIzin = Drive.Permissions.list(cfg.folder_koleksi_id,
        { fields: 'permissions(id,emailAddress)', supportsAllDrives: true }).permissions || [];
    }
    var res = sinkronIzinSatuAnggota_(email, ingin, cfg.folder_koleksi_id, cacheIzin);
    if (res.gagal) {
      gagal++;
      baris.setValues([[r[4], r[5], res.catatan]]);
    } else {
      ingin ? diberi++ : dicabut++;
      baris.setValues([[res.akses, r[5], '']]);
    }
  });

  ui.alert('Selesai.\nPendaftar baru dari Form: ' + masuk + '\nAkses diberikan: ' + diberi +
    '\nAkses dicabut: ' + dicabut + (gagal ? '\nGagal: ' + gagal + ' (lihat kolom catatan)' : ''));
}

function sinkronIzinSatuAnggota_(email, beri, folderId, daftarIzin) {
  try {
    if (beri) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('format email salah');
      Drive.Permissions.create({ role: 'reader', type: 'user', emailAddress: email },
        folderId, { sendNotificationEmail: false, supportsAllDrives: true });
      return { akses: 'Ya', catatan: '', gagal: false };
    }
    var izin = daftarIzin || (Drive.Permissions.list(folderId,
      { fields: 'permissions(id,emailAddress)', supportsAllDrives: true }).permissions || []);
    var p = izin.filter(function (x) { return String(x.emailAddress || '').toLowerCase() === email; })[0];
    if (p) Drive.Permissions.remove(folderId, p.id, { supportsAllDrives: true });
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
  if (iEmail < 0) throw new Error('Kolom email tidak ditemukan di tab ' + form.getName() + '. Aktifkan "Kumpulkan alamat email" di Google Form.');

  var sudah = {};
  anggota.getDataRange().getValues().slice(1).forEach(function (r) { sudah[String(r[0]).trim().toLowerCase()] = true; });
  var baru = [];
  data.forEach(function (r) {
    var email = String(r[iEmail]).trim().toLowerCase();
    if (!email || sudah[email]) return;
    sudah[email] = true;
    baru.push([email, iNama > -1 ? r[iNama] : '', iUnit > -1 ? r[iUnit] : '', 'Menunggu', '', r[0] || new Date(), '']);
  });
  if (baru.length) anggota.getRange(anggota.getLastRow() + 1, 1, baru.length, baru[0].length).setValues(baru);
  return baru.length;
}

// ---------- Pemeriksaan izin file ----------

function periksaIzinFile() {
  var masalah = periksaIzinFileData_();
  SpreadsheetApp.getUi().alert(masalah.length
    ? 'Perlu dibenahi (ubah ke "Dibatasi" di Drive):\n' + masalah.join('\n')
    : 'Semua file koleksi sudah dibatasi untuk anggota.');
}

function periksaIzinFileData_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(SHEET.KOLEKSI);
  var data = sh.getDataRange().getValues();
  var idx = indeksKolom_(data.shift(), KOLOM_KOLEKSI);
  var masalah = [];
  data.forEach(function (r, i) {
    var id = ambilFileId_(r[idx.link_file]);
    if (!id) return;
    try {
      var akses = DriveApp.getFileById(id).getSharingAccess();
      if (akses === DriveApp.Access.ANYONE || akses === DriveApp.Access.ANYONE_WITH_LINK) {
        masalah.push('Baris ' + (i + 2) + ' (' + (r[idx.id] || 'tanpa kode') + '): terbuka untuk siapa saja yang punya link');
      }
    } catch (e) {
      masalah.push('Baris ' + (i + 2) + ' (' + (r[idx.id] || 'tanpa kode') + '): file tidak ditemukan atau tidak bisa diakses');
    }
  });
  return masalah;
}

// ---------- Keamanan & Autentikasi ----------

function verifikasiGoogle_(idToken, cfg) {
  if (!idToken) throw new Error('Token Google tidak ditemukan. Silakan masuk ulang.');
  if (!cfg.google_client_id) throw new Error('google_client_id belum diisi di tab Pengaturan.');
  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Sesi Google tidak valid atau kedaluwarsa. Silakan masuk ulang.');
  var d = JSON.parse(res.getContentText());
  if (d.aud !== cfg.google_client_id) throw new Error('Token Google bukan untuk aplikasi ini.');
  if (String(d.email_verified) !== 'true' || !d.email) throw new Error('Email Google belum terverifikasi.');
  if (Number(d.exp) * 1000 < Date.now()) throw new Error('Sesi Google sudah kedaluwarsa.');
  return { email: String(d.email).trim().toLowerCase(), nama: String(d.name || d.email).trim() };
}

function wajibPengelola_(req, cfg) {
  if (req.admin_token) {
    var klaim = verifikasiTokenSesi_(req.admin_token, ambilSecretSesi_());
    if (klaim) return klaim;
  }
  if (req.id_token) {
    var g = verifikasiGoogle_(req.id_token, cfg);
    if (cekEmailPengelola_(g.email)) return { sub: g.email, nama: g.nama, cara: 'google' };
  }
  throw new Error('Akses ditolak. Silakan masuk sebagai pengelola.');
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

function buatHashSandi_(salt, sandi) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + sandi, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(bytes);
}

function buatTokenSesi_(muatan, secret, durasiDetik) {
  var isi = {
    sub: muatan.sub,
    nama: muatan.nama,
    cara: muatan.cara || 'sandi',
    exp: Math.floor(Date.now() / 1000) + (durasiDetik || 8 * 3600)
  };
  var enc = Utilities.base64EncodeWebSafe(JSON.stringify(isi));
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
    if (!isi || !isi.exp || isi.exp < Math.floor(Date.now() / 1000)) return null;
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

function validasiKoleksiInput_(d) {
  var status = String(d.status || 'Draft').trim();
  if (status !== 'Draft' && status !== 'Terbit') throw new Error('Status dokumen harus Draft atau Terbit.');
  var judul = String(d.judul || '').trim();
  if (!judul) throw new Error('Judul dokumen wajib diisi.');
  var link = String(d.link_file || '').trim();
  if (status === 'Terbit' && !ambilFileId_(link)) throw new Error('Dokumen berstatus Terbit wajib memiliki tautan atau ID Google Drive yang valid.');
  var th = d.tahun ? Number(d.tahun) : '';
  if (th && (th < 1900 || th > 2100)) throw new Error('Tahun terbit tidak masuk akal.');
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
  if (!b64) throw new Error('File PDF wajib dilampirkan.');
  if (b64.length > Math.ceil(MAKS_PDF_BYTE * 4 / 3) + 16) {
    throw new Error('Ukuran file PDF melebihi batas maksimal 12 MB.');
  }
  var bytes = Utilities.base64Decode(b64);
  if (bytes.length > MAKS_PDF_BYTE) throw new Error('Ukuran file PDF melebihi batas maksimal 12 MB.');
  if (bytes.length < 5 || bytes[0] !== 37 || bytes[1] !== 80 || bytes[2] !== 68 || bytes[3] !== 70 || bytes[4] !== 45) {
    throw new Error('File bukan PDF yang valid. Pastikan mengunggah berkas berekstensi .pdf asli.');
  }
  var namaBersih = String(namaFile || 'dokumen.pdf').replace(/[^A-Za-z0-9._ -]/g, '').trim() || 'dokumen.pdf';
  if (!/\.pdf$/i.test(namaBersih)) namaBersih += '.pdf';
  return { bytes: bytes, nama_file: namaBersih.slice(0, 120) };
}

function validasiSetoranInput_(d) {
  var judul = String(d.judul || '').trim().slice(0, 240);
  if (!judul) throw new Error('Judul dokumen wajib diisi.');
  var jenis = String(d.jenis || '').trim();
  if (!jenis) throw new Error('Jenis dokumen wajib dipilih.');
  var th = d.tahun ? Number(d.tahun) : new Date().getFullYear();
  if (th < 1900 || th > 2100) throw new Error('Tahun terbit tidak masuk akal.');
  var pdf = validasiPdfBiner_(d.pdf_base64, d.nama_file);
  return {
    judul: judul,
    penulis: String(d.penulis || '').trim().slice(0, 200),
    tahun: th,
    jenis: jenis,
    kategori: String(d.kategori || '').trim(),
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
      // Simpan maks 1200 ID per hari agar sel Google Sheets tidak melebihi batas 50.000 karakter.
      if (ids.length < 1200) ids.push(visitor);
      unik++;
    }
  } else if (tipe === 'buka') {
    buka++;
    if (docId) karya[docId] = (Number(karya[docId]) || 0) + 1;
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
      prev[1] += r[1];
      prev[2] += r[2];
      prev[3] += r[3];
      prev[4] += r[4];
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

  var unikUnik = Object.keys(unikSet).length;
  var topKarya = Object.keys(karyaTotal).map(function (id) {
    var info = (judulMap && judulMap[id]) || {};
    return { id: id, judul: info.judul || id, jenis: info.jenis || '', pembukaan: karyaTotal[id] };
  }).sort(function (a, b) { return b.pembukaan - a.pembukaan; }).slice(0, 15);

  return {
    periode: periode,
    label_periode: label,
    dari: dari,
    sampai: sampai,
    ringkasan: {
      sesi: totalSesi,
      pengunjung_unik: Math.max(unikUnik, totalUnikFallback > 0 && unikUnik === 0 ? totalUnikFallback : unikUnik),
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
    tgl_setor: r[idx.tgl_setor] instanceof Date ? r[idx.tgl_setor].toISOString().slice(0, 10) : String(r[idx.tgl_setor] || ''),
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

function idSetoranBaru_(idAda, tahun) {
  var th = Number(tahun) || new Date().getFullYear();
  var maks = idAda.reduce(function (m, id) {
    var x = String(id).match(/^STR-\d{4}-(\d+)$/);
    return x ? Math.max(m, Number(x[1])) : m;
  }, 0);
  return 'STR-' + th + '-' + ('000' + (maks + 1)).slice(-4);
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

function idBaru_(idAda, tahun) {
  var th = Number(tahun) || new Date().getFullYear();
  var maks = idAda.reduce(function (m, id) {
    var x = String(id).match(/^REP-\d{4}-(\d+)$/);
    return x ? Math.max(m, Number(x[1])) : m;
  }, 0);
  return 'REP-' + th + '-' + ('000' + (maks + 1)).slice(-4);
}

function pisah_(teks) {
  return String(teks || '').split(/[;\n]/).map(function (s) { return s.trim(); }).filter(String);
}

function indeksKolom_(head, wajib) {
  var idx = {};
  wajib.forEach(function (k) {
    idx[k] = head.indexOf(k);
    if (idx[k] < 0) throw new Error('Kolom "' + k + '" tidak ada. Jalankan menu Siapkan sheet.');
  });
  return idx;
}

function bacaPengaturan_() {
  var cfg = {};
  var sh = SpreadsheetApp.getActive().getSheetByName(SHEET.PENGATURAN);
  if (!sh) throw new Error('Tab Pengaturan belum ada. Jalankan menu Siapkan sheet.');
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
