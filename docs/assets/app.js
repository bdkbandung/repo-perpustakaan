'use strict';

const PER_HALAMAN = 12;

// ---------- Logika murni (diuji di tests/cek.js) ----------

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function cari(koleksi, f = {}) {
  const kata = norm(f.q).split(/\s+/).filter(Boolean);
  let hasil = koleksi.filter((it) =>
    (!f.jenis || it.jenis === f.jenis) &&
    (!f.kategori || it.kategori === f.kategori) &&
    (!f.tahun || String(it.tahun) === String(f.tahun)));

  if (kata.length) {
    hasil = hasil
      .map((it) => {
        const judul = norm(it.judul);
        const kuat = norm([it.penulis.join(' '), it.kata_kunci.join(' ')].join(' '));
        const semua = norm([it.judul, kuat, it.abstrak, it.jenis, it.kategori, it.tahun, it.id].join(' '));
        let skor = 0;
        for (const k of kata) {
          if (!semua.includes(k)) return null;
          skor += judul.includes(k) ? 3 : kuat.includes(k) ? 2 : 1;
        }
        return { it, skor };
      })
      .filter(Boolean)
      .sort((a, b) => b.skor - a.skor)
      .map((x) => x.it);
    if (!f.urut) return hasil;
  }

  const urut = {
    tahun: (a, b) => (b.tahun || 0) - (a.tahun || 0),
    judul: (a, b) => a.judul.localeCompare(b.judul, 'id'),
    terbaru: (a, b) => String(b.tgl).localeCompare(String(a.tgl)),
  }[f.urut || 'terbaru'];
  return [...hasil].sort(urut);
}

function sitasi(it, instansi) {
  const penulis = it.penulis.length ? it.penulis.join(', ') : 'Anonim';
  return `${penulis}. (${it.tahun || 't.t.'}). ${it.judul}. ${it.jenis}${instansi ? '. ' + instansi : ''}.`;
}

function bacaRute(hash) {
  const [jalur, kueri = ''] = String(hash).replace(/^#\/?/, '').split('?');
  const [halaman = '', id = ''] = jalur.split('/');
  return { halaman: halaman || 'beranda', id: decodeURIComponent(id), p: Object.fromEntries(new URLSearchParams(kueri)) };
}

if (typeof module !== 'undefined') module.exports = { cari, sitasi, bacaRute, norm };

// ---------- Tampilan ----------

if (typeof document !== 'undefined') {
  const $ = (s, el = document) => el.querySelector(s);
  const main = $('#konten');
  let K = null;
  let pertama = true;

  const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tglID = (iso) => iso ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const unik = (arr) => [...new Set(arr.filter(Boolean))];
  const hitung = (arr) => arr.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {});
  const nadaSampul = (jenis) => [...String(jenis)].reduce((n, c) => n + c.charCodeAt(0), 0) % 3;

  function toast(pesan) {
    const t = $('.toast');
    t.textContent = pesan;
    t.classList.add('tampil');
    clearTimeout(toast.j);
    toast.j = setTimeout(() => t.classList.remove('tampil'), 2600);
  }

  async function salin(teks, pesan) {
    try { await navigator.clipboard.writeText(teks); toast(pesan); }
    catch { toast('Gagal menyalin. Salin manual: ' + teks); }
  }

  const sampul = (it, kecil, prioritas) => `
    <div class="sampul nada-${nadaSampul(it.jenis)}${kecil ? ' kecil' : ''}${it.sampul ? ' bergambar' : ''}" aria-hidden="true">
      ${it.sampul ? `<img class="sampul-img" src="${e(it.sampul)}" alt="" width="${kecil ? 48 : 210}" height="${kecil ? 68 : 297}" loading="${prioritas ? 'eager' : 'lazy'}"${prioritas ? ' fetchpriority="high"' : ''} onerror="this.remove()">` : ''}
      <span class="sampul-jenis">${e(it.jenis)}</span>
      ${kecil ? '' : `<span class="sampul-judul">${e(it.judul)}</span>`}
      <span class="sampul-tahun">${e(it.tahun || '')}</span>
    </div>`;

  const baris = (it) => `
    <li><a class="baris" href="#/koleksi/${encodeURIComponent(it.id)}">
      ${sampul(it, true)}
      <span class="baris-teks">
        <span class="baris-judul">${e(it.judul)}</span>
        <span class="baris-meta">${e(it.penulis.join(', ') || 'Tanpa nama penulis')} · ${e(it.tahun || 't.t.')} · ${e(it.jenis)}</span>
      </span>
    </a></li>`;

  const barisIndeks = (it) => `
    <li><a class="baris-indeks" href="#/koleksi/${encodeURIComponent(it.id)}">
      <span class="indeks-tahun">${e(it.tahun || 't.t.')}</span>
      <span class="baris-teks">
        <span class="baris-judul">${e(it.judul)}</span>
        <span class="baris-meta">${e(it.penulis.join(', ') || 'Tanpa nama penulis')} · ${e(it.jenis)}${it.kategori ? ' · ' + e(it.kategori) : ''}</span>
      </span>
    </a></li>`;

  const kartu = (it) => `
    <a class="kartu" href="#/koleksi/${encodeURIComponent(it.id)}">
      ${sampul(it)}
      <span class="kartu-judul">${e(it.judul)}</span>
      <span class="kartu-penulis">${e(it.penulis.join(', '))}</span>
    </a>`;

  // --- Beranda ---
  function beranda() {
    const s = K.situs, kol = K.koleksi;
    const jenis = Object.entries(hitung(kol.map((x) => x.jenis)));
    const sorotan = kol.filter((x) => x.sorotan);
    const unggulan = sorotan[0] || kol[0] || null;
    const rakSorotan = sorotan.slice(1, 7);
    document.title = s.nama_repo + (s.nama_instansi ? ' · ' + s.nama_instansi : '');
    return `
      <section class="sambut">
        <div class="wadah sambut-grid">
          <div class="sambut-utama">
            <p class="kicker">${e(s.nama_instansi || 'Balai Diklat Keagamaan Bandung')} · Kementerian Agama RI</p>
            <h1>${e(s.nama_repo)}</h1>
            ${s.deskripsi ? `<p class="pembuka">${e(s.deskripsi)}</p>` : ''}
            <div class="cari-kaca">
              <form class="cari-besar" role="search" data-aksi="cari">
                <label for="q-beranda">Cari judul, penulis, atau kata kunci</label>
                <div class="cari-baris">
                  <input id="q-beranda" name="q" type="search" autocomplete="off" placeholder="Contoh: ekoteologi, moderasi beragama">
                  <button class="tombol utama" type="submit">Cari dokumen</button>
                </div>
              </form>
              <p class="cari-bantu">${kol.length} dokumen terindeks. <a href="#/jelajah">Buka saringan lengkap</a></p>
            </div>
          </div>
          ${unggulan ? `<aside class="unggulan" aria-label="Sorotan utama">
            <p class="unggulan-label">Sorotan utama</p>
            <a class="unggulan-tautan" href="#/koleksi/${encodeURIComponent(unggulan.id)}">
              ${sampul(unggulan, false, true)}
              <div class="unggulan-isi">
                <span class="unggulan-meta">${e(unggulan.jenis)} · ${e(unggulan.tahun || 't.t.')}</span>
                <span class="unggulan-judul">${e(unggulan.judul)}</span>
                <span class="unggulan-penulis">${e(unggulan.penulis.join(', ') || 'Tanpa nama penulis')}</span>
              </div>
            </a>
          </aside>` : ''}
        </div>
      </section>
      ${jenis.length ? `<section class="indeks-jenis" aria-label="Indeks jenis koleksi">
        <div class="wadah"><ul class="ledger">${jenis.map(([j, n]) =>
          `<li><a href="#/jelajah?jenis=${encodeURIComponent(j)}"><span class="ledger-angka">${n}</span><span class="ledger-nama">${e(j)}</span></a></li>`).join('')}</ul></div>
      </section>` : ''}
      ${!kol.length ? `<section class="wadah blok"><div class="kosong"><h2>Belum ada dokumen terbit</h2>
        <p>Katalog masih kosong. Pustakawan dapat menerbitkan dokumen dari menu Repositori di Google Sheets.</p></div></section>` : ''}
      ${rakSorotan.length ? `<section class="wadah blok">
        <div class="blok-kepala"><div><h2>Sorotan pilihan</h2><p class="sub">Karya terpilih pustakawan untuk rujukan cepat.</p></div></div>
        <div class="rak">${rakSorotan.map(kartu).join('')}</div>
      </section>` : ''}
      ${kol.length ? `<section class="wadah blok terbaru-tata">
        <div class="terbaru-samping">
          <h2>Baru diterbitkan</h2>
          <p class="sub">Urutan pembaruan terakhir dari perpustakaan.</p>
          <a class="tombol" href="#/jelajah">Lihat semua ${kol.length} dokumen</a>
        </div>
        <ol class="daftar-indeks">${kol.slice(0, 6).map(barisIndeks).join('')}</ol>
      </section>` : ''}
      <section class="ajak"><div class="wadah ajak-isi">
        <div>
          <h2>Akses dokumen lengkap khusus anggota</h2>
          <p>Metadata dan abstrak terbuka untuk siapa saja. Masuk dengan akun Google di halaman Anggota untuk mendaftar, mengecek status aktif, dan menyimpan daftar bacaan.</p>
        </div>
        <div class="ajak-aksi">
          <a class="tombol aksen" href="#/anggota">Masuk atau daftar anggota</a>
          <a class="tautan-terang" href="#/pengelola">Masuk sebagai pengelola</a>
        </div>
      </div></section>`;
  }

  // --- Jelajah ---
  function jelajah(p) {
    const kol = K.koleksi;
    const pilih = (nama, label, opsi, semua) => `
      <div class="medan"><label for="f-${nama}">${label}</label>
      <select id="f-${nama}" name="${nama}"><option value="">${semua}</option>
      ${opsi.map((o) => `<option${String(p[nama] || '') === String(o) ? ' selected' : ''}>${e(o)}</option>`).join('')}</select></div>`;
    document.title = 'Jelajah koleksi · ' + K.situs.nama_repo;
    return `
      <div class="wadah jelajah">
        <h1>Jelajah koleksi</h1>
        <div class="jelajah-tata">
          <form class="saring" data-aksi="saring">
            <div class="medan lebar"><label for="f-q">Kata kunci</label>
              <input id="f-q" name="q" type="search" autocomplete="off" value="${e(p.q || '')}" placeholder="Judul, penulis, topik"></div>
            ${pilih('jenis', 'Jenis', unik(kol.map((x) => x.jenis)).sort(), 'Semua jenis')}
            ${pilih('kategori', 'Kategori', unik(kol.map((x) => x.kategori)).sort(), 'Semua kategori')}
            ${pilih('tahun', 'Tahun', unik(kol.map((x) => x.tahun)).sort((a, b) => b - a), 'Semua tahun')}
            <div class="medan"><label for="f-urut">Urutkan</label>
              <select id="f-urut" name="urut">
                <option value="">${p.q ? 'Paling cocok' : 'Terbaru diterbitkan'}</option>
                <option value="tahun"${p.urut === 'tahun' ? ' selected' : ''}>Tahun terbit</option>
                <option value="judul"${p.urut === 'judul' ? ' selected' : ''}>Judul A sampai Z</option>
              </select></div>
            <button class="tombol" type="reset">Hapus saringan</button>
          </form>
          <div class="hasil"><p class="jumlah" aria-live="polite"></p><ol class="daftar"></ol>
            <button class="tombol lagi" type="button" hidden>Tampilkan lebih banyak</button></div>
        </div>
      </div>`;
  }

  function isiHasil(batas = PER_HALAMAN) {
    const form = $('.saring');
    const f = Object.fromEntries(new FormData(form));
    const hasil = cari(K.koleksi, f);
    const adaSaring = Object.values(f).some(Boolean);
    $('.jumlah').textContent = hasil.length
      ? `${hasil.length} dokumen${adaSaring ? ' cocok' : ''}`
      : '';
    $('.hasil .daftar').innerHTML = hasil.length
      ? hasil.slice(0, batas).map(baris).join('')
      : `<li class="kosong"><h2>Tidak ada dokumen yang cocok</h2>
         <p>${f.q ? `Tidak ada hasil untuk "${e(f.q)}". ` : ''}Coba kata lain yang lebih umum, atau hapus saringan jenis, kategori, dan tahun.</p></li>`;
    const lagi = $('.lagi');
    lagi.hidden = hasil.length <= batas;
    lagi.onclick = () => isiHasil(batas + PER_HALAMAN);
    const kueri = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
    history.replaceState(null, '', '#/jelajah' + (kueri ? '?' + kueri : ''));
  }

  // --- Detail ---
  function detail(id) {
    const it = K.koleksi.find((x) => x.id === id);
    if (!it) {
      document.title = 'Dokumen tidak ditemukan · ' + K.situs.nama_repo;
      return `<div class="wadah blok"><div class="kosong"><h1>Dokumen tidak ditemukan</h1>
        <p>Kode ${e(id)} tidak ada di katalog. Mungkin dokumennya sudah ditarik atau tautannya salah ketik.</p>
        <a class="tombol" href="#/jelajah">Buka jelajah koleksi</a></div></div>`;
    }
    document.title = it.judul + ' · ' + K.situs.nama_repo;
    const terkait = K.koleksi.filter((x) => x.kategori === it.kategori && x.id !== it.id).slice(0, 4);
    const drive = `https://drive.google.com/file/d/${encodeURIComponent(it.file)}/view`;
    const disimpan = window.Portal && window.Portal.adaDiMarkah(it.id);
    const sesiAng = window.Portal && window.Portal.ambilSesiAnggota();
    const infoSesi = sesiAng
      ? `Masuk sebagai <strong>${e(sesiAng.anggota.email)}</strong> (${e(sesiAng.anggota.status)}). `
      : 'Belum masuk di portal ini. ';
    return `
      <article class="wadah detail">
        <a class="kembali" href="#/jelajah">Kembali ke jelajah</a>
        <div class="detail-atas">
          ${sampul(it, false, true)}
          <div class="detail-info">
            <p class="detail-jenis">${e(it.jenis)}${it.kategori ? ' · ' + e(it.kategori) : ''}</p>
            <h1>${e(it.judul)}</h1>
            <p class="detail-penulis">${e(it.penulis.join(', ') || 'Tanpa nama penulis')}</p>
            <dl class="meta">
              <div><dt>Tahun</dt><dd>${e(it.tahun || 't.t.')}</dd></div>
              <div><dt>Kode</dt><dd>${e(it.id)}</dd></div>
              ${it.tgl ? `<div><dt>Diterbitkan</dt><dd>${e(tglID(it.tgl))}</dd></div>` : ''}
            </dl>
            <div class="aksi">
              <button class="tombol utama" type="button" data-aksi="baca">Baca dokumen</button>
              <button class="tombol" type="button" data-aksi="markah" aria-pressed="${disimpan ? 'true' : 'false'}">${disimpan ? 'Tersimpan' : 'Simpan ke daftar baca'}</button>
              <button class="tombol" type="button" data-aksi="sitasi">Salin sitasi</button>
              <button class="tombol" type="button" data-aksi="tautan">Salin tautan</button>
            </div>
          </div>
        </div>
        ${it.abstrak ? `<section class="abstrak"><h2>Abstrak</h2>${it.abstrak.split(/\n+/).map((x) => `<p>${e(x)}</p>`).join('')}</section>` : ''}
        ${it.kata_kunci.length ? `<ul class="kata-kunci" aria-label="Kata kunci">${it.kata_kunci.map((k) =>
          `<li><a href="#/jelajah?q=${encodeURIComponent(k)}">${e(k)}</a></li>`).join('')}</ul>` : ''}
        <section class="pembaca" id="pembaca">
          <h2>Dokumen lengkap</h2>
          <p class="catatan">${infoSesi}File lengkap khusus anggota aktif di Google Drive. <a href="#/anggota">Cek status keanggotaan</a>.</p>
          <div class="bingkai" data-file="${e(it.file)}">
            <button class="tombol utama" type="button" data-aksi="baca">Tampilkan dokumen di sini</button>
          </div>
          <p class="catatan">${it.file.startsWith('CONTOH_')
            ? 'Tautan langsung ke Google Drive akan muncul otomatis setelah dokumen asli diterbitkan.'
            : `<a href="${drive}" target="_blank" rel="noopener" data-unduh-id="${e(it.id)}">Buka di Google Drive</a> jika tampilan di atas kosong.`}</p>
        </section>
        ${terkait.length ? `<section class="blok"><h2>Dokumen lain di ${e(it.kategori)}</h2><ol class="daftar">${terkait.map(baris).join('')}</ol></section>` : ''}
      </article>`;
  }

  function bukaPembaca(docId) {
    const b = $('.bingkai');
    if (b.dataset.file.startsWith('CONTOH_')) {
      b.innerHTML = `<div class="kosong" style="padding:1.5rem;text-align:center"><p><strong>Pratinjau contoh.</strong></p>
        <p>Pada data asli, kotak ini menampilkan PDF Google Drive untuk anggota yang sudah diaktifkan.</p></div>`;
    } else if (!b.querySelector('iframe')) {
      b.innerHTML = `<iframe src="https://drive.google.com/file/d/${encodeURIComponent(b.dataset.file)}/preview"
        title="Pratinjau dokumen" width="800" height="1000" allow="autoplay" loading="lazy"></iframe>`;
      if (window.Portal) window.Portal.catatAktivitas(K, 'unduh', docId || '');
    }
    $('#pembaca').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  // --- Rute ---
  function tampilkan() {
    const r = bacaRute(location.hash);
    const P = window.Portal;
    const html = {
      beranda,
      jelajah: () => jelajah(r.p),
      koleksi: () => detail(r.id),
      panduan: () => window.Panduan.renderPanduan(K),
      anggota: () => P.renderAnggota(K, baris),
      tentang: () => P.renderAnggota(K, baris),
      pengelola: () => P.renderPengelola(K),
    }[r.halaman];
    const pita = K.contoh
      ? '<div class="pita-contoh non-cetak" role="note"><div class="wadah"><p><strong>Data contoh.</strong> Daftar ini hanya contoh tampilan dan akan terganti otomatis saat pustakawan menerbitkan katalog dari Google Sheets.</p></div></div>'
      : '';
    main.innerHTML = pita + (html ? html() : `<div class="wadah blok"><div class="kosong"><h1>Halaman tidak ada</h1>
      <p>Alamat ini tidak dikenali.</p><a class="tombol" href="#/">Kembali ke beranda</a></div></div>`);
    document.querySelectorAll('[data-nav]').forEach((a) => {
      const aktif = a.dataset.nav === r.halaman
        || (r.halaman === 'koleksi' && a.dataset.nav === 'jelajah')
        || (r.halaman === 'tentang' && a.dataset.nav === 'anggota');
      aktif ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
    });
    if (r.halaman === 'jelajah') isiHasil();
    if (r.halaman === 'koleksi' && r.id && P) P.catatAktivitas(K, 'buka', r.id);
    if (r.halaman === 'anggota' || r.halaman === 'tentang' || r.halaman === 'pengelola') {
      P.pasangGis(K, tampilkan, toast);
      if (r.halaman === 'anggota' || r.halaman === 'tentang') P.muatSetoranAnggota(K, tampilkan);
      if (r.halaman === 'pengelola') P.muatRingkasanAdmin(K, tampilkan, toast);
    }
    if (!pertama) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
    pertama = false;
  }

  // --- Peristiwa ---
  main.addEventListener('submit', (ev) => {
    const f = ev.target;
    ev.preventDefault();
    if (f.dataset.aksi === 'cari') {
      const q = new FormData(f).get('q').trim();
      location.hash = '#/jelajah' + (q ? '?q=' + encodeURIComponent(q) : '');
    }
  });
  let jeda;
  main.addEventListener('input', (ev) => {
    if (!ev.target.closest('.saring')) return;
    clearTimeout(jeda);
    jeda = setTimeout(() => isiHasil(), ev.target.type === 'search' ? 180 : 0);
  });
  main.addEventListener('reset', (ev) => {
    if (ev.target.dataset.aksi !== 'saring') return;
    ev.preventDefault();
    ev.target.querySelectorAll('input, select').forEach((x) => { x.value = ''; });
    isiHasil();
  });
  main.addEventListener('click', (ev) => {
    const tautanUnduh = ev.target.closest('a[data-unduh-id]');
    if (tautanUnduh && window.Portal) window.Portal.catatAktivitas(K, 'unduh', tautanUnduh.dataset.unduhId);
    const b = ev.target.closest('[data-aksi]');
    if (!b || b.tagName !== 'BUTTON') return;
    if (b.dataset.aksi === 'ulang') return muat();
    const it = K.koleksi.find((x) => x.id === bacaRute(location.hash).id);
    if (b.dataset.aksi === 'baca') bukaPembaca(it ? it.id : '');
    if (b.dataset.aksi === 'markah' && it && window.Portal) {
      const tersimpan = window.Portal.toggleMarkah(it.id);
      b.setAttribute('aria-pressed', tersimpan ? 'true' : 'false');
      b.textContent = tersimpan ? 'Tersimpan' : 'Simpan ke daftar baca';
      toast(tersimpan ? 'Disimpan ke daftar baca' : 'Dihapus dari daftar baca');
    }
    if (b.dataset.aksi === 'sitasi' && it) salin(sitasi(it, K.situs.nama_instansi), 'Sitasi disalin');
    if (b.dataset.aksi === 'tautan') salin(location.href, 'Tautan disalin');
  });
  if (window.Portal) window.Portal.tanganiAksi(main, () => K, tampilkan, toast);
  if (window.Panduan) window.Panduan.tanganiAksi(main, tampilkan, toast);

  const tombolTema = $('.tombol-tema');
  const labelTema = () => tombolTema.setAttribute('aria-label',
    document.documentElement.dataset.tema === 'gelap' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
  tombolTema.addEventListener('click', () => {
    const t = document.documentElement.dataset.tema === 'gelap' ? 'terang' : 'gelap';
    document.documentElement.dataset.tema = t;
    localStorage.setItem('tema', t);
    labelTema();
  });
  labelTema();

  async function muat() {
    main.innerHTML = '<div class="wadah status-muat" role="status">Memuat katalog...</div>';
    try {
      const res = await fetch('data/catalog.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      K = await res.json();
    } catch {
      main.innerHTML = `<div class="wadah blok"><div class="kosong" role="alert"><h1>Katalog belum bisa dimuat</h1>
        <p>Periksa koneksi internet, lalu coba lagi. Jika masalah berlanjut, beri tahu pustakawan.</p>
        <button class="tombol utama" type="button" data-aksi="ulang">Coba muat lagi</button></div></div>`;
      return;
    }
    document.querySelectorAll('[data-situs]').forEach((el) => {
      const v = K.situs[el.dataset.situs];
      if (v) el.textContent = v;
    });
    $('.kaki-info').innerHTML = `Katalog diperbarui ${e(tglID(K.diperbarui))}` +
      (K.situs.email_kontak ? ` · <a href="mailto:${e(K.situs.email_kontak)}">${e(K.situs.email_kontak)}</a>` : '');
    if (window.Portal) window.Portal.catatAktivitas(K, 'sesi');
    tampilkan();
  }

  addEventListener('hashchange', tampilkan);
  muat();
}
