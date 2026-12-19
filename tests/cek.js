'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const app = require(path.join(root, 'docs/assets/app.js'));
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'docs/data/catalog.json'), 'utf8'));
assert.ok(Array.isArray(catalog.koleksi), 'catalog.json harus punya array koleksi');

// 1. Uji logika pencarian, filter, urutan, sitasi, rute (pakai data uji tetap)
const contoh = [
  { id: 'U-1', judul: 'Pengelolaan Sampah Ekoteologi', penulis: ['Penulis A'], tahun: 2026, jenis: 'Laporan Aktualisasi', kategori: 'Ekoteologi', kata_kunci: ['ekoteologi'], abstrak: '', tgl: '2026-12-10' },
  { id: 'U-2', judul: 'Digitalisasi Arsip Layanan', penulis: ['Penulis B'], tahun: 2026, jenis: 'Aksi Perubahan', kategori: 'Tata Kelola dan Layanan', kata_kunci: ['arsip', 'layanan'], abstrak: '', tgl: '2026-12-08' },
  { id: 'U-3', judul: 'Modul Ekoteologi ASN', penulis: ['Penulis C'], tahun: 2025, jenis: 'Laporan Aktualisasi', kategori: 'Ekoteologi', kata_kunci: ['ekoteologi'], abstrak: '', tgl: '2025-09-20' },
];
assert.equal(app.cari(contoh, { q: 'ekoteologi' }).length, 2);
assert.equal(app.cari(contoh, { q: 'arsip layanan' }).length, 1);
assert.equal(app.cari(contoh, { q: 'tidak-ada-di-sini' }).length, 0);
assert.equal(app.cari(contoh, { jenis: 'Laporan Aktualisasi' }).length, 2);
assert.equal(app.cari(contoh, { kategori: 'Ekoteologi', tahun: '2025' }).length, 1);

const urutJudul = app.cari(contoh, { urut: 'judul' });
assert.ok(urutJudul[0].judul.localeCompare(urutJudul[1].judul, 'id') <= 0);
const urutTahun = app.cari(contoh, { urut: 'tahun' });
assert.ok(urutTahun[0].tahun >= urutTahun[urutTahun.length - 1].tahun);

assert.equal(
  app.sitasi(contoh[0], 'Balai Diklat Keagamaan Bandung'),
  'Penulis A. (2026). Pengelolaan Sampah Ekoteologi. Laporan Aktualisasi. Balai Diklat Keagamaan Bandung.'
);

assert.deepEqual(app.bacaRute('#/koleksi/REP-2026-0001'), { halaman: 'koleksi', id: 'REP-2026-0001', p: {} });
assert.deepEqual(app.bacaRute('#/jelajah?q=arsip&tahun=2026'), { halaman: 'jelajah', id: '', p: { q: 'arsip', tahun: '2026' } });
assert.deepEqual(app.bacaRute(''), { halaman: 'beranda', id: '', p: {} });
assert.deepEqual(app.bacaRute('#konten'), { halaman: 'beranda', id: '', p: {} });
assert.deepEqual(app.bacaRute('#/koleksi/100%'), { halaman: 'koleksi', id: '100%', p: {} });
assert.equal(app.amanUrl('https://drive.google.com/file/d/abc/view'), 'https://drive.google.com/file/d/abc/view');
assert.equal(app.amanUrl('javascript:alert(1)'), '');
assert.equal(app.amanUrl('sampul/REP-2025-0001.png', true), 'sampul/REP-2025-0001.png');
assert.equal(app.amanUrl('data:text/html,x', true), '');

// 2. Uji fungsi murni & keamanan Apps Script (Code.gs)
const crypto = require('node:crypto');
const gas = {
  Utilities: {
    DigestAlgorithm: { SHA_256: 'sha256' },
    Charset: { UTF_8: 'utf8' },
    computeDigest: (alg, text) => [...crypto.createHash(alg).update(text, 'utf8').digest()],
    computeHmacSha256Signature: (text, secret) => [...crypto.createHmac('sha256', secret).update(text, 'utf8').digest()],
    base64EncodeWebSafe: (v) => Buffer.from(typeof v === 'string' ? v : Uint8Array.from(v)).toString('base64url'),
    base64Decode: (s) => [...Buffer.from(s, 'base64')],
    base64DecodeWebSafe: (s) => Buffer.from(s, 'base64url'),
    newBlob: (buf) => ({ getDataAsString: () => Buffer.from(buf).toString('utf8') }),
    formatDate: (d) => new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10),
  }
};
vm.runInNewContext(fs.readFileSync(path.join(root, 'apps-script/Code.gs'), 'utf8'), gas);

assert.equal(gas.ambilFileId_('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing'), '1AbCdEfGhIjKlMnOpQrStUvWxYz');
assert.equal(gas.ambilFileId_('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz'), '1AbCdEfGhIjKlMnOpQrStUvWxYz');
assert.equal(gas.ambilFileId_('1AbCdEfGhIjKlMnOpQrStUvWxYz'), '1AbCdEfGhIjKlMnOpQrStUvWxYz');
assert.equal(gas.ambilFileId_('bukan-link'), '');
assert.equal(gas.idUrutBaru_('REP', ['REP-2026-0001', 'REP-2026-0009'], 2026), 'REP-2026-0010');
assert.equal(gas.idUrutBaru_('REP', ['REP-2026-9999'], 2026), 'REP-2026-10000');
assert.deepEqual([...gas.pisah_('A; B\nC ; ')], ['A', 'B', 'C']);

// Uji pencegahan formula injection (C-1)
assert.equal(gas.amanSel_('=HYPERLINK("https://x")'), '\'=HYPERLINK("https://x")');
assert.equal(gas.amanSel_('+1+1'), "'+1+1");
assert.equal(gas.amanSel_('  -cmd'), "'  -cmd");
assert.equal(gas.amanSel_('@SUM(A1)'), "'@SUM(A1)");
assert.equal(gas.amanSel_('Judul Normal'), 'Judul Normal');

// Uji hash sandi v2 (iterasi HMAC) & kompatibilitas hash v1 (H-2)
const h1 = gas.buatHashSandi_('garam-1', 'SandiKuat123');
const h2 = gas.buatHashSandi_('garam-1', 'SandiKuat123');
const h3 = gas.buatHashSandi_('garam-1', 'SandiSalah');
assert.ok(h1.startsWith('v2:'), 'Hash baru harus memakai format v2');
assert.equal(h1, h2);
assert.notEqual(h1, h3);
assert.equal(gas.verifikasiSandi_('garam-1', 'SandiKuat123', h1), true);
assert.equal(gas.verifikasiSandi_('garam-1', 'SandiSalah', h1), false);
const hashV1 = gas.Utilities.base64EncodeWebSafe(gas.Utilities.computeDigest('sha256', 'garam-1:SandiLama'));
assert.equal(gas.verifikasiSandi_('garam-1', 'SandiLama', hashV1), true);
assert.equal(gas.verifikasiSandi_('garam-1', 'Salah', hashV1), false);
assert.equal(gas.samaTetap_(h1, h2), true);
assert.equal(gas.samaTetap_(h1, h3), false);

const tok = gas.buatTokenSesi_({ sub: 'admin@kemenag.go.id', nama: 'Admin' }, 'rahasia-uji', 600);
const klaim = gas.verifikasiTokenSesi_(tok, 'rahasia-uji');
assert.equal(klaim.sub, 'admin@kemenag.go.id');
assert.equal(gas.verifikasiTokenSesi_(tok + 'x', 'rahasia-uji'), null);
assert.equal(gas.verifikasiTokenSesi_(tok, 'rahasia-lain'), null);
const tokHabis = gas.buatTokenSesi_({ sub: 'admin', nama: 'Admin' }, 'rahasia-uji', -10);
assert.equal(gas.verifikasiTokenSesi_(tokHabis, 'rahasia-uji'), null);

// Uji validasi input koleksi & setoran PDF
assert.throws(() => gas.validasiKoleksiInput_({ status: 'Terbit', judul: 'Ada Judul', link_file: 'bukan-id' }));
assert.throws(() => gas.validasiKoleksiInput_({ status: 'Draft', judul: '' }));
assert.throws(() => gas.validasiKoleksiInput_({ status: 'Draft', judul: 'Valid', tahun: 1800 }));
assert.throws(() => gas.validasiKoleksiInput_({ status: 'Draft', judul: 'Valid', tahun: 'bukan-angka' }));
assert.throws(() => gas.validasiKoleksiInput_({ status: 'Draft', judul: 'Valid', tahun: 2025.5 }));
assert.equal(gas.validasiKoleksiInput_({ status: 'Draft', judul: 'Draft Boleh Tanpa File', link_file: '' }).status, 'Draft');

const pdfAsli = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n').toString('base64');
const bukanPdf = Buffer.from('<html>bukan pdf</html>').toString('base64');
const opsiResmi = { jenis: ['Laporan Aktualisasi', 'Aksi Perubahan'], kategori: ['Ekoteologi', 'Tata Kelola dan Layanan'] };
assert.throws(() => gas.validasiSetoranInput_({ judul: 'Uji', jenis: 'Laporan Aktualisasi', pdf_base64: bukanPdf }, opsiResmi));
assert.throws(() => gas.validasiSetoranInput_({ judul: '', jenis: 'Laporan Aktualisasi', pdf_base64: pdfAsli }, opsiResmi));
assert.throws(() => gas.validasiSetoranInput_({ judul: 'Uji', jenis: '', pdf_base64: pdfAsli }, opsiResmi));
assert.throws(() => gas.validasiSetoranInput_({ judul: 'Uji', jenis: '=FORMULA()', pdf_base64: pdfAsli }, opsiResmi));
assert.throws(() => gas.validasiSetoranInput_({ judul: 'Uji', jenis: 'Laporan Aktualisasi', kategori: 'Kategori Liar', pdf_base64: pdfAsli }, opsiResmi));
const strOk = gas.validasiSetoranInput_({ judul: 'Laporan Uji', jenis: 'Laporan Aktualisasi', kategori: 'Ekoteologi', nama_file: 'laporan<jahat>', pdf_base64: pdfAsli }, opsiResmi);
assert.equal(strOk.nama_file, 'laporanjahat.pdf');
assert.equal(gas.idUrutBaru_('STR', ['STR-2026-0001', 'STR-2026-0004'], 2026), 'STR-2026-0005');
assert.equal(gas.ubahUkuranThumb_('https://lh3.googleusercontent.com/abc=s220', 480), 'https://lh3.googleusercontent.com/abc=s480');
assert.deepEqual([...gas.bersihkanDaftarTeks_([' Ekoteologi ', 'ekoteologi', '', 'Layanan'])], ['Ekoteologi', 'Layanan']);

// Uji agregasi statistik harian & penyusunan laporan
let rowStat = ['2026-12-12', 0, 0, 0, 0, '', '{}'];
rowStat = gas.perbaruiBarisStatistik_(rowStat, 'sesi', 'v1', '');
rowStat = gas.perbaruiBarisStatistik_(rowStat, 'sesi', 'v1', '');
rowStat = gas.perbaruiBarisStatistik_(rowStat, 'sesi', 'v2', '');
rowStat = gas.perbaruiBarisStatistik_(rowStat, 'buka', 'v1', 'REP-2025-0001');
rowStat = gas.perbaruiBarisStatistik_(rowStat, 'unduh', 'v1', 'REP-2025-0001');
assert.equal(rowStat[1], 3);
assert.equal(rowStat[2], 2);
assert.equal(rowStat[3], 1);
assert.equal(rowStat[4], 1);
const lap = gas.susunLaporanStatistik_([rowStat], 'bulan_ini', '2026-12-12', '', '', { 'REP-2025-0001': { judul: 'SIMPEL', jenis: 'Laporan Aktualisasi' } });
assert.equal(lap.ringkasan.sesi, 3);
assert.equal(lap.ringkasan.pengunjung_unik, 2);
assert.equal(lap.ringkasan.pembukaan, 1);
assert.equal(lap.ringkasan.unduhan, 1);
assert.equal(lap.harian.length, 12);
assert.equal(lap.top_karya[0].judul, 'SIMPEL');
assert.equal(gas.normTanggal_('2026-12-12'), '2026-12-12');
assert.equal(gas.normTanggal_(new Date('2026-12-12T00:00:00+07:00')), '2026-12-12');
assert.equal(gas.normTanggal_('Sat Dec 12 2026 00:00:00 GMT+0700 (Western Indonesia Time)'), '2026-12-12');
const lapGabung = gas.susunLaporanStatistik_([
  ['2026-12-12', 1, 1, 1, 0, 'v1', '{"REP-2025-0001":1}'],
  ['2026-12-12', 2, 1, 1, 1, 'v2', '{"REP-2025-0001":2}'],
], 'bulan_ini', '2026-12-12', '', '', { 'REP-2025-0001': { judul: 'SIMPEL', jenis: 'Laporan Aktualisasi' } });
assert.equal(lapGabung.ringkasan.sesi, 3);
assert.equal(lapGabung.ringkasan.pengunjung_unik, 2);
assert.equal(lapGabung.ringkasan.pembukaan, 2);
assert.equal(lapGabung.top_karya[0].pembukaan, 3);

const idx = gas.indeksKolom_(gas.KOLOM_KOLEKSI, gas.KOLOM_KOLEKSI);
const statRingkas = gas.ringkasStatistikSemua_([rowStat]);
const hasil = gas.susunKatalog_([
  ['REP-2026-0001', 'Terbit', 'Judul Sah', 'A; B', 2026, 'Laporan Aktualisasi', 'Ekoteologi', 'k1; k2', 'Abstrak', 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view', true, '2026-12-01'],
  ['REP-2026-0002', 'Draft', 'Masih Draft', 'C', 2026, 'Aksi Perubahan', 'Ekoteologi', '', '', '1AbCdEfGhIjKlMnOpQrStUvWxYz', false, '2026-12-02'],
  ['REP-2026-0003', 'Terbit', 'Tanpa File', 'D', 2026, 'Aksi Perubahan', 'Ekoteologi', '', '', 'kosong', false, '2026-12-03'],
], idx, { nama_repo: 'Repo Uji', nama_instansi: 'Balai Diklat Keagamaan Bandung', alamat: 'Jl. Soekarno Hatta No. 716 Kota Bandung' }, statRingkas);
assert.equal(hasil.katalog.koleksi.length, 1);
assert.equal(hasil.katalog.situs.alamat, 'Jl. Soekarno Hatta No. 716 Kota Bandung');
assert.equal(hasil.katalog.statistik.sesi, 3);
assert.equal(hasil.katalog.statistik.pembukaan, 1);
assert.equal(hasil.katalog.statistik.unduhan, 1);
assert.equal(hasil.dilewati.length, 1);

// Uji batas ukuran sel karya_json <= 45.000 karakter (H-4)
const besar = JSON.stringify({ ['X'.repeat(44990)]: 1 });
assert.ok(besar.length <= 45000);
const rowBesar = gas.perbaruiBarisStatistik_(['2026-12-12', 0, 0, 0, 0, '', besar], 'buka', 'v1', 'REP-2026-9999');
assert.ok(rowBesar[6].length <= 45000, 'karya_json tidak boleh melebihi 45.000 karakter');
assert.ok(!rowBesar[6].includes('REP-2026-9999'), 'docId baru tidak boleh ditambahkan jika melewati batas 45.000 karakter');

// Uji Impor Batch Google Form / Sheets (ekstraksi ID, deteksi kolom, anti-duplikat, validasi)
assert.equal(gas.ambilSpreadsheetId_('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz1234567890/edit#gid=0'), '1AbCdEfGhIjKlMnOpQrStUvWxYz1234567890');
assert.equal(gas.ambilSpreadsheetId_('1AbCdEfGhIjKlMnOpQrStUvWxYz1234567890'), '1AbCdEfGhIjKlMnOpQrStUvWxYz1234567890');
assert.equal(gas.ambilSpreadsheetId_('bukan-sheet'), '');

const petaAuto = gas.deteksiPemetaanKolom_(['Timestamp', 'Nama Lengkap Peserta', 'Judul Laporan Aktualisasi', 'Upload File PDF', 'Tahun', 'Kategori Topik']);
assert.equal(petaAuto.penulis, 1);
assert.equal(petaAuto.judul, 2);
assert.equal(petaAuto.link_file, 3);
assert.equal(petaAuto.tahun, 4);
assert.equal(petaAuto.kategori, 5);

const evImpor = gas.evaluasiBarisImpor_([
  ['2026-12-19', 'Peserta A', 'Digitalisasi Arsip', 'https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz', 2026, 'Tata Kelola dan Layanan'],
  ['2026-12-19', 'Peserta B', 'Duplikat Lama', 'https://drive.google.com/file/d/1OldFileIdAlreadyInSheet12345/view', 2026, 'Ekoteologi'],
  ['2026-12-19', 'Peserta C', 'Duplikat Batch', 'https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz', 2026, 'Ekoteologi'],
  ['2026-12-19', 'Peserta D', '', 'https://drive.google.com/open?id=1NewValidIdWithoutTitle123456', 2026, 'Ekoteologi'],
  ['2026-12-19', 'Peserta E', 'Tanpa Link PDF', 'kosong', 2026, 'Ekoteologi'],
], petaAuto, { status: 'Terbit', tahun: 2026, jenis: 'Laporan Aktualisasi', kategori: 'Ekoteologi' }, { '1OldFileIdAlreadyInSheet12345': 'REP-2025-0001' });
assert.equal(evImpor.ringkasan.total, 5);
assert.equal(evImpor.ringkasan.siap, 1);
assert.equal(evImpor.ringkasan.duplikat, 2);
assert.equal(evImpor.ringkasan.tidak_lengkap, 2);
assert.equal(evImpor.item[0].jenis, 'Laporan Aktualisasi');
assert.equal(evImpor.item[0].file_id, '1AbCdEfGhIjKlMnOpQrStUvWxYz');

// 3. Uji kontras WCAG 2.x (R-25) untuk tema Kabut Priangan (terang) & Basal Gelap (gelap)
function lum(hex) {
  const rgb = hex.replace('#', '').match(/../g).map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function rasio(a, b) {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const pasangan = [
  // Tema terang (Kabut Priangan)
  ['terang: tinta / kertas', '#0F201E', '#E9EFEC', 4.5],
  ['terang: tinta / permukaan', '#0F201E', '#F7FAF8', 4.5],
  ['terang: redup / kertas', '#3C504C', '#E9EFEC', 4.5],
  ['terang: redup / permukaan', '#3C504C', '#F7FAF8', 4.5],
  ['terang: tautan / kertas', '#0E5A4F', '#E9EFEC', 4.5],
  ['terang: tautan / permukaan', '#0E5A4F', '#F7FAF8', 4.5],
  ['terang: aksen teks / kertas', '#8A5706', '#E9EFEC', 4.5],
  ['terang: aksen teks / permukaan', '#8A5706', '#F7FAF8', 4.5],
  ['terang: tombol utama', '#FFFFFF', '#0E5A4F', 4.5],
  ['terang: tombol utama hover', '#FFFFFF', '#09443C', 4.5],
  ['terang: sampul-0', '#F4F7F5', '#0E5A4F', 4.5],
  ['terang: sampul-1', '#F4F7F5', '#1C4B5C', 4.5],
  ['terang: sampul-2', '#F4F7F5', '#5A4329', 4.5],
  ['terang: batas kontrol / kertas', '#677A75', '#E9EFEC', 3.0],
  ['terang: batas kontrol / permukaan', '#677A75', '#F7FAF8', 3.0],
  ['panel ajak: judul / latar', '#EFF6F4', '#0F2D28', 4.5],
  ['panel ajak: isi / latar', '#B6CEC8', '#0F2D28', 4.5],
  ['panel ajak: tombol aksen', '#0C1D1A', '#E6B552', 4.5],
  ['terang: lencana aktif', '#0B4A40', '#D6EFE8', 4.5],
  ['terang: lencana tunggu', '#744704', '#F6E9C8', 4.5],
  ['terang: lencana mati', '#7D2020', '#F7DFDF', 4.5],
  ['terang: lencana netral', '#2E403C', '#DCE5E1', 4.5],
  // Tema gelap (Basal Gelap)
  ['gelap: tinta / kertas', '#E6F1EE', '#091312', 4.5],
  ['gelap: tinta / permukaan', '#E6F1EE', '#11201E', 4.5],
  ['gelap: redup / kertas', '#9AB3AC', '#091312', 4.5],
  ['gelap: redup / permukaan', '#9AB3AC', '#11201E', 4.5],
  ['gelap: tautan / kertas', '#5AD4B8', '#091312', 4.5],
  ['gelap: tautan / permukaan', '#5AD4B8', '#11201E', 4.5],
  ['gelap: aksen teks / kertas', '#E2B24E', '#091312', 4.5],
  ['gelap: aksen teks / permukaan', '#E2B24E', '#11201E', 4.5],
  ['gelap: tombol utama', '#061815', '#5AD4B8', 4.5],
  ['gelap: tombol utama hover', '#061815', '#7BE0C8', 4.5],
  ['gelap: sampul-0', '#F4F7F5', '#144840', 4.5],
  ['gelap: sampul-1', '#F4F7F5', '#1A3D4B', 4.5],
  ['gelap: sampul-2', '#F4F7F5', '#4A3722', 4.5],
  ['gelap: batas kontrol / kertas', '#68807A', '#091312', 3.0],
  ['gelap: batas kontrol / permukaan', '#68807A', '#11201E', 3.0],
  ['gelap panel ajak: isi / latar', '#B6CEC8', '#132B27', 4.5],
  ['gelap: lencana aktif', '#8CE4CE', '#13362F', 4.5],
  ['gelap: lencana tunggu', '#F0CA73', '#3A2B0E', 4.5],
  ['gelap: lencana mati', '#F6A8A8', '#3F1B1B', 4.5],
  ['gelap: lencana netral', '#C3D4CF', '#1E2E2B', 4.5],
];

const gagalKontras = [];
for (const [nama, fg, bg, min] of pasangan) {
  const r = rasio(fg, bg);
  if (r < min) gagalKontras.push(`${nama}: ${r.toFixed(2)} < ${min}`);
  console.log(`  [${r >= min ? 'PASS' : 'FAIL'}] ${nama}: ${r.toFixed(2)}:1 (min ${min}:1)`);
}
assert.deepEqual(gagalKontras, [], 'Kontras gagal: ' + gagalKontras.join('; '));

// 4. Cek bebas em-dash (R-02), bebas rahasia/token, batas glassmorphism (R-10), logo & semantik dasar (R-39)
const polaRahasia = /(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|GOCSPX-[A-Za-z0-9_-]{10,}|BEGIN (RSA |EC )?PRIVATE KEY)/;
for (const f of ['PRD.md', 'DESIGN.md', 'AGENTS.md', 'README.md', 'docs/index.html', 'docs/assets/app.js', 'docs/assets/panduan.js', 'docs/assets/portal.js', 'docs/assets/style.css', 'docs/data/catalog.json', 'apps-script/Code.gs']) {
  const isi = fs.readFileSync(path.join(root, f), 'utf8');
  assert.ok(!isi.includes('\u2014'), 'Ditemukan em-dash di ' + f);
  assert.ok(!polaRahasia.test(isi), 'Terdeteksi pola token/rahasia di ' + f);
}
const css = fs.readFileSync(path.join(root, 'docs/assets/style.css'), 'utf8');
const jmlKaca = (css.match(/(?<!-)backdrop-filter:/g) || []).length;
assert.ok(jmlKaca >= 1 && jmlKaca <= 2, 'R-10: backdrop-filter harus 1-2 elemen, ditemukan ' + jmlKaca);

const html = fs.readFileSync(path.join(root, 'docs/index.html'), 'utf8');
assert.ok(html.includes('<html lang="id">'), 'html lang wajib ada');
assert.ok(html.includes('<header') && html.includes('<nav') && html.includes('<main') && html.includes('<footer'), 'landmark wajib lengkap');
assert.ok(html.includes('assets/logo-kemenag.png'), 'logo Kemenag wajib terpasang');
assert.ok(fs.existsSync(path.join(root, 'docs/assets/logo-kemenag.png')), 'file logo Kemenag harus ada');
assert.ok(!/user-scalable\s*=\s*no|maximum-scale\s*=\s*1\b/i.test(html), 'viewport tidak boleh mengunci zoom');

console.log(`Semua pengujian lulus (glassmorphism: ${jmlKaca} elemen).`);
