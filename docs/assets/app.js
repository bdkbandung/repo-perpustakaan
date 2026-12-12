'use strict';

const PER_HALAMAN = 12;

// ---------- Logika murni (diuji di tests/cek.js) ----------

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function amanUrl(u, izinkanSampul) {
  const s = String(u || '').trim();
  if (/^https?:\/\//i.test(s)) return s;
  if (izinkanSampul && /^sampul\/[A-Za-z0-9._-]+$/.test(s)) return s;
  return '';
}

function bacaJson(storage, kunci, bawaan) {
  try { return JSON.parse(storage.getItem(kunci)) ?? bawaan; } catch { return bawaan; }
}

function simpanJson(storage, kunci, nilai) {
  try { nilai === null ? storage.removeItem(kunci) : storage.setItem(kunci, JSON.stringify(nilai)); } catch {}
}

function angkaID(n) {
  return Number(n || 0).toLocaleString('id-ID');
}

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
  const mentah = String(hash || '');
  if (!mentah || mentah === '#konten') return { halaman: 'beranda', id: '', p: {} };
  const [jalur, kueri = ''] = mentah.replace(/^#\/?/, '').split('?');
  const [halaman = '', idMentah = ''] = jalur.split('/');
  let id = idMentah;
  try { id = decodeURIComponent(idMentah); } catch {}
  return { halaman: halaman || 'beranda', id, p: Object.fromEntries(new URLSearchParams(kueri)) };
}

if (typeof module !== 'undefined') module.exports = { cari, sitasi, bacaRute, norm, amanUrl };

// ---------- Utilitas bersama & Tampilan ----------

if (typeof window !== 'undefined') {
  window.RepoUtil = { e, amanUrl, bacaJson, simpanJson, angkaID };
}

if (typeof document !== 'undefined') {
  const $ = (s, el = document) => el.querySelector(s);
  let main = null;
  let K = null;
  let pertama = true;
  let slideAktif = 0;

  const tglID = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? String(iso) : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  };
  const unik = (arr) => [...new Set(arr.filter(Boolean))];
  const hitung = (arr) => arr.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {});
  const nadaSampul = (jenis) => [...String(jenis)].reduce((n, c) => n + c.charCodeAt(0), 0) % 3;

  function toast(pesan) {
    const t = $('.toast');
    if (!t) return;
    t.textContent = pesan;
    t.classList.add('tampil');
    clearTimeout(toast.j);
    toast.j = setTimeout(() => t.classList.remove('tampil'), 2600);
  }

  async function salin(teks, pesan) {
    try { await navigator.clipboard.writeText(teks); toast(pesan); }
    catch { toast('Gagal menyalin. Salin manual: ' + teks); }
  }

  const sampul = (it, kecil, prioritas) => {
    const src = amanUrl(it.sampul, true);
    return `
      <div class="sampul nada-${nadaSampul(it.jenis)}${kecil ? ' kecil' : ''}${src ? ' bergambar' : ''}" aria-hidden="true">
        ${src ? `<img class="sampul-img" src="${e(src)}" alt="" width="${kecil ? 48 : 210}" height="${kecil ? 68 : 297}" loading="${prioritas ? 'eager' : 'lazy'}"${prioritas ? ' fetchpriority="high"' : ''} onerror="this.remove()">` : ''}
        <span class="sampul-jenis">${e(it.jenis)}</span>
        ${kecil ? '' : `<span class="sampul-judul">${e(it.judul)}</span>`}
        <span class="sampul-tahun">${e(it.tahun || '')}</span>
      </div>`;
  };

  const barisIsi = (it) => `
    <a class="baris" href="#/koleksi/${encodeURIComponent(it.id)}">
      ${sampul(it, true)}
      <span class="baris-teks">
        <span class="baris-judul">${e(it.judul)}</span>
        <span class="baris-meta">${e(it.penulis.join(', ') || 'Tanpa nama penulis')} · ${e(it.tahun || 't.t.')} · ${e(it.jenis)}</span>
      </span>
    </a>`;

  const baris = (it) => `<li>${barisIsi(it)}</li>`;

  const barisIndeks = (it) => `
    <li><a class="baris-indeks" href="#/koleksi/${encodeURIComponent(it.id)}">
      <span class="indeks-tahun">${e(it.tahun || 't.t.')}</span>
      <span class="baris-teks">
        <span class="baris-judul">${e(it.judul)}</span>
        <span class="baris-meta">${e(it.penulis.join(', ') || 'Tanpa nama penulis')} · ${e(it.jenis)}${it.kategori ? ' · ' + e(it.kategori) : ''}</span>
      </span>
    </a></li>`;

  // --- Beranda (Layar 1 fokus tunggal pencarian + analytics nyata; Layar 2 carousel sorotan) ---
  function beranda() {
    const s = K.situs, kol = K.koleksi;
    const st = K.statistik || null;
    const jenis = Object.entries(hitung(kol.map((x) => x.jenis)));
    const sorotan = kol.filter((x) => x.sorotan);
    if (slideAktif >= sorotan.length) slideAktif = 0;
    document.title = s.nama_repo + (s.nama_instansi ? ' · ' + s.nama_instansi : '');

    const metrik = [
      { label: 'Dokumen terbit', nilai: kol.length },
      ...(st ? [
        { label: 'Sesi kunjungan', nilai: st.sesi },
        { label: 'Pembukaan karya', nilai: st.pembukaan },
        { label: 'Unduhan dokumen', nilai: st.unduhan }
      ] : [])
    ];

    return `
      <section class="sambut">
        <div class="wadah sambut-tunggal">
          <p class="kicker">${e(s.nama_instansi || 'Balai Diklat Keagamaan Bandung')} · Kementerian Agama RI</p>
          <h1>${e(s.nama_repo)}</h1>
          ${s.deskripsi ? `<p class="pembuka">${e(s.deskripsi)}</p>` : ''}
          <div class="cari-kaca">
            <form class="cari-besar" role="search" data-aksi="cari">
              <label for="q-beranda">Cari judul, penulis, atau kata kunci</label>
              <div class="cari-baris">
                <input id="q-beranda" name="q" type="search" autocomplete="off" placeholder="Contoh: ekoteologi, moderasi beragama, SIMPEL">
                <button class="tombol utama" type="submit">Cari dokumen</button>
              </div>
            </form>
            <p class="cari-bantu"><a href="#/jelajah">Buka saringan lengkap</a> · <a href="#/panduan">Lihat panduan pakai</a></p>
          </div>
          <dl class="analitik-beranda" aria-label="Ringkasan statistik repositori">
            ${metrik.map((m) => `<div><dt>${m.label}</dt><dd>${angkaID(m.nilai)}</dd></div>`).join('')}
          </dl>
        </div>
      </section>

      ${!kol.length ? `<section class="wadah blok"><div class="kosong"><h2>Belum ada dokumen terbit</h2>
        <p>Katalog masih kosong. Pustakawan dapat menerbitkan dokumen dari Panel Pengelola atau Google Sheets.</p></div></section>` : ''}

      ${sorotan.length ? `<section class="wadah blok sorotan-seksi" aria-label="Sorotan pilihan">
        <div class="blok-kepala">
          <div>
            <h2>Sorotan pilihan</h2>
            <p class="sub">Karya terpilih pustakawan untuk dibaca lebih dulu.</p>
          </div>
          ${sorotan.length > 1 ? `<div class="carousel-kontrol">
            <button class="tombol kecil" type="button" data-aksi="slide-prev" aria-label="Sorotan sebelumnya">Sebelumnya</button>
            <span class="carousel-posisi" aria-live="polite">${slideAktif + 1} / ${sorotan.length}</span>
            <button class="tombol kecil" type="button" data-aksi="slide-next" aria-label="Sorotan berikutnya">Berikutnya</button>
          </div>` : ''}
        </div>
        <div class="carousel-jalur" tabindex="0" aria-roledescription="carousel" aria-label="Daftar karya sorotan">
          ${sorotan.map((it, i) => `
            <article class="slide-sorotan${i === slideAktif ? ' aktif' : ''}" data-slide="${i}">
              <a class="slide-sampul-tautan" href="#/koleksi/${encodeURIComponent(it.id)}" tabindex="-1">
                ${sampul(it, false, i === 0)}
              </a>
              <div class="slide-isi">
                <p class="detail-jenis">${e(it.jenis)}${it.kategori ? ' · ' + e(it.kategori) : ''} · ${e(it.tahun || 't.t.')}</p>
                <h3><a href="#/koleksi/${encodeURIComponent(it.id)}">${e(it.judul)}</a></h3>
                <p class="slide-penulis">${e(it.penulis.join(', ') || 'Tanpa nama penulis')}</p>
                ${it.abstrak ? `<p class="slide-abstrak">${e(it.abstrak)}</p>` : ''}
                <div class="aksi">
                  <a class="tombol utama kecil" href="#/koleksi/${encodeURIComponent(it.id)}">Baca &amp; lihat detail</a>
                </div>
              </div>
            </article>`).join('')}
        </div>
        ${sorotan.length > 1 ? `<div class="carousel-titik" role="tablist" aria-label="Pilih slide sorotan">
          ${sorotan.map((it, i) => `<button type="button" role="tab" aria-selected="${i === slideAktif}" aria-label="Sorotan ${i + 1}: ${e(it.judul)}" data-aksi="slide-ke" data-idx="${i}"></button>`).join('')}
        </div>` : ''}
      </section>` : ''}

      ${jenis.length ? `<section class="indeks-jenis" aria-label="Indeks jenis koleksi">
        <div class="wadah"><ul class="ledger">${jenis.map(([j, n]) =>
          `<li><a href="#/jelajah?jenis=${encodeURIComponent(j)}"><span class="ledger-angka">${angkaID(n)}</span><span class="ledger-nama">${e(j)}</span></a></li>`).join('')}</ul></div>
      </section>` : ''}

      ${kol.length ? `<section class="wadah blok terbaru-tata">
        <div class="terbaru-samping">
          <h2>Baru diterbitkan</h2>
          <p class="sub">Urutan pembaruan terakhir dari perpustakaan.</p>
          <a class="tombol" href="#/jelajah">Lihat semua ${angkaID(kol.length)} dokumen</a>
        </div>
        <ol class="daftar-indeks">${kol.slice(0, 6).map(barisIndeks).join('')}</ol>
      </section>` : ''}

      <section class="ajak"><div class="wadah ajak-isi">
        <div>
          <h2>Akses dokumen lengkap &amp; setor karya khusus anggota</h2>
          <p>Metadata dan abstrak terbuka untuk siapa saja. Masuk dengan akun Google untuk membaca PDF penuh, menyimpan daftar baca, atau mengunggah karya tulis Anda.</p>
        </div>
        <div class="ajak-aksi">
          <a class="tombol aksen" href="#/anggota">Masuk atau daftar anggota</a>
          <a class="tautan-terang" href="#/panduan">Baca buku panduan</a>
        </div>
      </div></section>`;
  }

  function pindahSlide(idxBaru) {
    const slides = [...main.querySelectorAll('.slide-sorotan')];
    if (!slides.length) return;
    slideAktif = ((idxBaru % slides.length) + slides.length) % slides.length;
    const jalur = $('.carousel-jalur');
    const target = slides[slideAktif];
    if (jalur && target) {
      jalur.scrollTo({
        left: target.offsetLeft - jalur.offsetLeft,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
      });
    }
    slides.forEach((el, i) => el.classList.toggle('aktif', i === slideAktif));
    const pos = $('.carousel-posisi');
    if (pos) pos.textContent = `${slideAktif + 1} / ${slides.length}`;
    main.querySelectorAll('[data-aksi="slide-ke"]').forEach((b, i) => b.setAttribute('aria-selected', i === slideAktif ? 'true' : 'false'));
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
    $('.jumlah').textContent = hasil.length ? `${angkaID(hasil.length)} dokumen${adaSaring ? ' cocok' : ''}` : '';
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

  // --- Rute (pisahkan pindah rute vs render ulang lokal agar tidak melompat scroll, M-7) ---
  function tampilkan(pindahRute = true) {
    const r = bacaRute(location.hash);
    const P = window.Portal;
    const html = {
      beranda,
      jelajah: () => jelajah(r.p),
      koleksi: () => detail(r.id),
      panduan: () => window.Panduan.renderPanduan(K),
      anggota: () => P.renderAnggota(K, barisIsi),
      tentang: () => P.renderAnggota(K, barisIsi),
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
    if (pindahRute && r.halaman === 'koleksi' && r.id && P) P.catatAktivitas(K, 'buka', r.id);
    if (r.halaman === 'anggota' || r.halaman === 'tentang' || r.halaman === 'pengelola') {
      P.pasangGis(K, renderUlang, toast);
      if (r.halaman === 'anggota' || r.halaman === 'tentang') P.muatSetoranAnggota(K, renderUlang, toast);
      if (r.halaman === 'pengelola') P.muatRingkasanAdmin(K, renderUlang, toast);
    }
    if (pindahRute && !pertama) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
    pertama = false;
  }

  const renderUlang = () => tampilkan(false);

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
    const emailAman = K.situs.email_kontak && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(K.situs.email_kontak) ? K.situs.email_kontak : '';
    $('.kaki-info').innerHTML = `Katalog diperbarui ${e(tglID(K.diperbarui))}` +
      (emailAman ? ` · <a href="mailto:${e(emailAman)}">${e(emailAman)}</a>` : '');
    if (window.Portal) window.Portal.catatAktivitas(K, 'sesi');
    tampilkan(true);
  }

  document.addEventListener('DOMContentLoaded', () => {
    main = $('#konten');

    // Skip link tanpa memicu hashchange 404 (H-7).
    const lewati = $('.lewati');
    if (lewati) {
      lewati.addEventListener('click', (ev) => {
        ev.preventDefault();
        main.focus({ preventScroll: false });
        main.scrollIntoView({ behavior: 'auto' });
      });
    }

    main.addEventListener('submit', (ev) => {
      const f = ev.target;
      if (f.dataset.aksi !== 'cari') return;
      ev.preventDefault();
      const q = new FormData(f).get('q').trim();
      location.hash = '#/jelajah' + (q ? '?q=' + encodeURIComponent(q) : '');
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
      if (b.dataset.aksi === 'slide-prev') return pindahSlide(slideAktif - 1);
      if (b.dataset.aksi === 'slide-next') return pindahSlide(slideAktif + 1);
      if (b.dataset.aksi === 'slide-ke') return pindahSlide(Number(b.dataset.idx));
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

    main.addEventListener('keydown', (ev) => {
      if (!ev.target.closest('.carousel-jalur')) return;
      if (ev.key === 'ArrowRight') { ev.preventDefault(); pindahSlide(slideAktif + 1); }
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); pindahSlide(slideAktif - 1); }
    });

    if (window.Portal) window.Portal.tanganiAksi(main, () => K, renderUlang, toast);
    if (window.Panduan) window.Panduan.tanganiAksi(main, renderUlang, toast);

    const tombolTema = $('.tombol-tema');
    const metaTema = $('meta[name="theme-color"]');
    const perbaruiTemaUi = () => {
      const gelap = document.documentElement.dataset.tema === 'gelap';
      tombolTema.setAttribute('aria-label', gelap ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
      if (metaTema) metaTema.setAttribute('content', gelap ? '#091312' : '#0E5A4F');
    };
    tombolTema.addEventListener('click', () => {
      const t = document.documentElement.dataset.tema === 'gelap' ? 'terang' : 'gelap';
      document.documentElement.dataset.tema = t;
      try { localStorage.setItem('tema', t); } catch {}
      perbaruiTemaUi();
      // Sinkronkan tema tombol Masuk dengan Google saat tema diganti (H-9).
      if (K && window.Portal) window.Portal.pasangGis(K, renderUlang, toast);
    });
    perbaruiTemaUi();

    addEventListener('hashchange', () => {
      if (location.hash === '#konten') return;
      tampilkan(true);
    });
    muat();
  });
}
