'use strict';
{
/* =====================================================================
   SSO Health360 — aplikasi peserta & petugas
   Semua nilai dari database ditampilkan lewat esc()/textContent
   (anti-XSS). Data dan hak akses dijaga oleh fungsi di database.
   ===================================================================== */
const CFG = Object.assign({ supabaseUrl: '', supabaseAnonKey: '', pedomanIMT: 'asia', menitIdleLogout: 15 }, window.SSO_CONFIG || {});
const DEMO = !(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase && window.supabase.createClient);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');

/* ---------- utilitas ---------- */
const pad = (n) => String(n).padStart(2, '0');
const isoLokal = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const keTanggal = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const fmtTgl = (iso, opt = { day: 'numeric', month: 'short', year: 'numeric' }) => iso ? keTanggal(iso).toLocaleDateString('id-ID', opt) : '–';
const angka = (v, d = 0) => (v === null || v === undefined || v === '' || isNaN(v)) ? '–' : Number(v).toFixed(d).replace('.', ',');
const namaDepan = (n) => String(n || '').trim().split(/\s+/)[0] || 'Sahabat';
const inisial = (n) => String(n || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
const store = {
  get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* abaikan */ } }
};
let toastTimer;
function toast(msg) { const t = $('#toast'); msg = String(msg || ''); t.textContent = msg; t.classList.remove('in'); void t.offsetWidth; t.classList.add('in'); clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.textContent = ''; }, 2600 + Math.min(2400, msg.length * 20)); }

/* ---------- ikon ---------- */
const LOGO = (s = 44, bob = true) => `<svg width="${s}" height="${s}" viewBox="0 0 64 64" role="img" aria-label="Logo SSO Health360"><rect width="64" height="64" rx="18" fill="#0F5C4D"/><path d="M14 40c0 10 8 16 18 16s18-6 18-16" fill="none" stroke="#F08A4B" stroke-width="5" stroke-linecap="round"/><path d="M32 22v26M19 29h26" stroke="#fff" stroke-width="6" stroke-linecap="round"/><g class="${bob ? 'bob' : ''}"><circle cx="32" cy="11.5" r="6.5" fill="#F08A4B"/><path d="M25.8 10.4c4 1.7 8.4 1.7 12.4 0M32 5v13" stroke="#0F5C4D" stroke-width="1.3" fill="none"/></g></svg>`;
const I = {
  arrow: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  left: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  right: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  chev: '<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  eye: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  heart: (on) => `<svg class="${on ? 'pop' : ''}" width="18" height="18" viewBox="0 0 24 24" fill="${on ? '#F08A4B' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/></svg>`,
  share: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/></svg>',
  ok: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="draw" d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  tick: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  stop: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>',
  warn: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/></svg>',
  lock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="flex:none"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  home: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  trend: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20h18M6 16l4-5 4 3 5-7"/></svg>',
  book: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5"/></svg>',
  cal: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8.5 15l2.2 2.2L15.5 13"/></svg>',
  star: (on, sz = 30) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.7 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 2.9 1.1-6.3L2.9 9.4l6.3-.9z" fill="${on ? '#F5B300' : 'none'}" stroke="${on ? '#F5B300' : 'currentColor'}" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  vote: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h16M6 20V10l6-6 6 6v10"/><path d="M9.5 13.5l1.8 1.8 3.4-3.6"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  img: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
  bel: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>',
  wa: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/></svg>',
  spark: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 2l1.9 5.7L18.6 9.6l-5.7 1.9L11 17.2l-1.9-5.7L3.4 9.6l5.7-1.9z"/><path d="M18.5 14l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z" opacity=".75"/></svg>',
  kirim: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12l16-8-6 16-2.6-6.4z"/><path d="M11.4 13.6L20 4"/></svg>',
  suara: (on) => '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>' + (on ? '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>' : '<path d="M17 9l5 6M22 9l-5 6"/>') + '</svg>',
  play: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="rgba(0,0,0,.45)"/><path d="M10 8l6 4-6 4z" fill="#fff"/></svg>',
  dl: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  kiri: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  kanan: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  user: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  cam: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/></svg>',
  pdf: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M12 11v6M9 14l3 3 3-3"/></svg>',
  mail: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
  out: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10"/></svg>'
};

/* =====================================================================
   LAPISAN DATA: Supabase (asli) atau Demo (data contoh di memori)
   ===================================================================== */
function supaApi() {
  let storage; try { storage = window.sessionStorage; storage.getItem('x'); } catch (e) { storage = undefined; }
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, storage } });
  const rpc = async (fn, args = {}) => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) {
      let pesan = 'Gagal terhubung ke server. Periksa internet lalu coba lagi.';
      if (error.code === 'P0001') pesan = error.message;
      else if (error.code === '42501') pesan = 'Akses ditolak untuk akun ini.';
      else if (error.code === '23514' || error.code === '22P02' || error.code === '23502') pesan = 'Ada isian di luar rentang wajar atau belum lengkap. Periksa kembali.';
      throw new Error(pesan);
    }
    return data;
  };
  const fnGaleri = (body, jwt) => fetch(CFG.supabaseUrl.replace(/\/$/, '') + '/functions/v1/galeri', {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseAnonKey, Authorization: 'Bearer ' + (jwt || CFG.supabaseAnonKey) }, body: JSON.stringify(body)
  }).catch(() => { throw new Error('Gagal terhubung ke server. Periksa internet lalu coba lagi.'); });
  const fungsi = (body, jwt) => fetch(CFG.supabaseUrl.replace(/\/$/, '') + '/functions/v1/kirim-hasil', {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseAnonKey, Authorization: 'Bearer ' + (jwt || CFG.supabaseAnonKey) }, body: JSON.stringify(body)
  }).catch(() => { throw new Error('Gagal terhubung ke server. Periksa internet lalu coba lagi.'); });
  return {
    demo: false,
    pesertaLogin: (kode, pin) => rpc('peserta_login', { p_kode: kode, p_pin: pin }),
    pesertaData: (t) => rpc('peserta_data', { p_token: t }),
    pesertaSimpanKuesioner: (t, d) => rpc('peserta_simpan_kuesioner', { p_token: t, p_data: d }),
    pesertaLogout: (t) => rpc('peserta_logout', { p_token: t }).catch(() => {}),
    ayat: () => rpc('ayat_aktif'),
    pesertaSimpanEmail: (t, e, setuju) => rpc('peserta_simpan_email', { p_token: t, p_email: e, p_setuju: setuju }),
    pesertaSimpanFoto: (t, f, fk) => rpc('peserta_simpan_foto', { p_token: t, p_foto: f, p_foto_kecil: fk || null }),
    pesertaSimpanTglLahir: (t, tg) => rpc('peserta_simpan_tgl_lahir', { p_token: t, p_tgl: tg || null }),
    async unduhPdf(t) {
      const r = await fungsi({ mode: 'peserta', token: t, aksi: 'unduh' });
      if ((r.headers.get('content-type') || '').includes('application/pdf')) return { ok: true, blob: await r.blob(), nama: ((r.headers.get('content-disposition') || '').match(/filename="([^"]+)"/) || [])[1] || 'Hasil-SSO.pdf' };
      const j = await r.json().catch(() => ({})); return { ok: false, pesan: j.pesan || 'PDF belum bisa dibuat. Coba lagi.' };
    },
    async kirimPdfPeserta(t) { const r = await fungsi({ mode: 'peserta', token: t, aksi: 'email' }); return r.json().catch(() => ({ status: 'error', pesan: 'Gagal menghubungi server.' })); },
    async kirimPdfPetugas(pid, sid) {
      const { data } = await sb.auth.getSession(); const jwt = data && data.session && data.session.access_token;
      if (!jwt) return { status: 'akses' };
      const r = await fungsi({ mode: 'petugas', peserta_id: pid, skrining_id: sid || null }, jwt); return r.json().catch(() => ({ status: 'error' }));
    },
    async adminLogin(email, pw) {
      const { error } = await sb.auth.signInWithPassword({ email, password: pw });
      if (error) return { ok: false, pesan: 'Email atau kata sandi salah.' };
      const prof = await rpc('admin_profil');
      if (!prof) { await sb.auth.signOut(); return { ok: false, pesan: 'Akun ini belum terdaftar sebagai petugas.' }; }
      return Object.assign({ ok: true }, prof);
    },
    async adminSesi() { const { data } = await sb.auth.getSession(); if (!data || !data.session) return null; try { return await rpc('admin_profil'); } catch (e) { return null; } },
    adminLogout: () => sb.auth.signOut(),
    daftarPeserta: (c) => rpc('admin_daftar_peserta', { p_cari: c || '' }),
    tambahPeserta: (n, jk, s, b) => rpc('admin_tambah_peserta', { p_nama: n, p_jk: jk, p_setuju: s, p_bidang: b || null }),
    tambahMassal: (d, s) => rpc('admin_tambah_massal', { p_daftar: d, p_setuju: s }),
    ubahPeserta: (id, n, jk, b) => rpc('admin_ubah_peserta', { p_peserta: id, p_nama: n, p_jk: jk, p_bidang: b || null }),
    daftarPin: () => rpc('admin_daftar_pin'),
    daftarKegiatan: () => rpc('admin_daftar_kegiatan'),
    simpanKegiatan: (id, t, n) => rpc('admin_simpan_kegiatan', { p_id: id || null, p_tanggal: t, p_nama: n }),
    hapusKegiatan: (id) => rpc('admin_hapus_kegiatan', { p_id: id }),
    absensi: (k) => rpc('admin_absensi', { p_kegiatan: k }),
    setKehadiran: (k, id, st, ket) => rpc('admin_set_kehadiran', { p_kegiatan: k, p_peserta: id, p_status: st, p_keterangan: ket || null }),
    rekapKehadiran: () => rpc('admin_rekap_kehadiran'),
    pesertaAbsensi: (t) => rpc('peserta_absensi', { p_token: t }),
    pesertaGantiPin: (t, lama, baru) => rpc('peserta_ganti_pin', { p_token: t, p_pin_lama: lama, p_pin_baru: baru }),
    versiPin: () => rpc('admin_versi_pin'),
    pesertaInteraksi: (t) => rpc('peserta_interaksi', { p_token: t }),
    pesertaVote: (t, pol, m, kom) => rpc('peserta_vote', { p_token: t, p_polling: pol, p_minggu: m, p_komentar: kom || null }),
    pesertaUlas: (t, k, b, kr, an) => rpc('peserta_ulas', { p_token: t, p_kegiatan: k, p_bintang: b, p_kritik: kr || null, p_anonim: !!an }),
    buatPolling: (bulan) => rpc('admin_buat_polling', { p_bulan: bulan }),
    aturPolling: (id, buka) => rpc('admin_atur_polling', { p_id: id, p_buka: buka }),
    hapusPolling: (id) => rpc('admin_hapus_polling', { p_id: id }),
    hasilPolling: () => rpc('admin_hasil_polling'),
    ulasan: () => rpc('admin_ulasan'),
    absenCepat: (k, ids) => rpc('admin_absen_cepat', { p_kegiatan: k, p_hadir: ids }),
    tambahDok: (d) => rpc('admin_tambah_dok', { p_kegiatan: d.kegiatan, p_path: d.path, p_pratinjau: d.pratinjau, p_jenis: d.jenis, p_nama: d.nama, p_mime: d.mime, p_ukuran: d.ukuran, p_lebar: d.lebar || null, p_tinggi: d.tinggi || null, p_ket: d.ket || null }),
    pesertaPengumuman: (t) => rpc('peserta_pengumuman', { p_token: t }),
    pesertaBacaPengumuman: (t, id) => rpc('peserta_baca_pengumuman', { p_token: t, p_id: id }),
    pesertaSimpanWa: (t, wa, s) => rpc('peserta_simpan_wa', { p_token: t, p_wa: wa, p_setuju: s }),
    daftarPengumuman: () => rpc('admin_daftar_pengumuman'),
    simpanPengumuman: (id, d) => rpc('admin_simpan_pengumuman', { p_id: id, p_data: d }),
    async hapusPengumuman(id) { const r = await rpc('admin_hapus_pengumuman', { p_id: id }); try { if (r && r.foto && r.foto.length) await sb.storage.from('pengumuman').remove(r.foto); } catch (e) { /* abaikan */ } },
    ubahWa: (id, wa) => rpc('admin_ubah_wa', { p_peserta: id, p_wa: wa || null }),
    simpanWaMassal: (d) => rpc('admin_simpan_wa_massal', { p_daftar: d }),
    catatWa: (pid, n, mode) => rpc('admin_catat_wa', { p_pengumuman: pid || null, p_jumlah: n, p_mode: mode }).catch(() => {}),
    async unggahInfo(path, blob) { const { error } = await sb.storage.from('pengumuman').upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' }); if (error) throw new Error('Foto gagal diunggah: ' + (error.message || '')); },
    fotoInfo: (p) => CFG.supabaseUrl.replace(/\/$/, '') + '/storage/v1/object/public/pengumuman/' + String(p).split('/').map(encodeURIComponent).join('/'),
    async hapusFotoInfo(paths) { try { await sb.storage.from('pengumuman').remove(paths); } catch (e) { /* abaikan */ } },
    async kirimWa(body) { const { data } = await sb.auth.getSession(); const jwt = data && data.session && data.session.access_token; if (!jwt) throw new Error('Sesi petugas berakhir. Masuk lagi.');
      const r = await fetch(CFG.supabaseUrl.replace(/\/$/, '') + '/functions/v1/kirim-wa', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseAnonKey, Authorization: 'Bearer ' + jwt }, body: JSON.stringify(body) }).catch(() => null);
      if (!r) throw new Error('Gagal terhubung ke server.'); return r.json().catch(() => ({ status: 'error', pesan: 'Respons server tidak terbaca.' })); },
    async tulisWa(info, instruksi) { const { data } = await sb.auth.getSession(); const jwt = data && data.session && data.session.access_token;
      const r = await fetch(CFG.supabaseUrl.replace(/\/$/, '') + '/functions/v1/asisten', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseAnonKey, Authorization: 'Bearer ' + (jwt || CFG.supabaseAnonKey) }, body: JSON.stringify({ mode: 'tulis_wa', info, instruksi }) }).catch(() => null);
      if (!r) return { status: 'error' }; return r.json().catch(() => ({ status: 'error' })); },
    botSetelan: () => rpc('admin_setelan_bot'),
    botSimpanSetelan: (d) => rpc('admin_simpan_setelan_bot', { p_data: d }),
    botPengetahuan: () => rpc('admin_daftar_pengetahuan'),
    botSimpanPengetahuan: (id, t, i, a) => rpc('admin_simpan_pengetahuan', { p_id: id, p_topik: t, p_isi: i, p_aktif: a }),
    botHapusPengetahuan: (id) => rpc('admin_hapus_pengetahuan', { p_id: id }),
    botBuatKunci: () => rpc('admin_buat_kunci_bot'),
    botCabutKunci: () => rpc('admin_cabut_kunci_bot'),
    botTandai: (id) => rpc('admin_tandai_log_bot', { p_id: id }),
    botKonfig: () => ({ url: CFG.supabaseUrl.replace(/\/$/, ''), anon: CFG.supabaseAnonKey }),
    async botUji(teks) { const { data } = await sb.auth.getSession(); const jwt = data && data.session && data.session.access_token; if (!jwt) throw new Error('Sesi petugas berakhir. Masuk lagi.');
      const r = await fetch(CFG.supabaseUrl.replace(/\/$/, '') + '/functions/v1/bot-wa', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseAnonKey, Authorization: 'Bearer ' + jwt }, body: JSON.stringify({ riwayat: [{ dari: 'mereka', teks }] }) }).catch(() => null);
      if (!r) throw new Error('Gagal terhubung ke server.'); const j = await r.json().catch(() => ({})); if (j.status !== 'ok') throw new Error(j.pesan || 'Bot belum siap.'); return j; },
    tambahDok2: (d) => rpc('admin_tambah_dok2', { p_kegiatan: d.kegiatan, p_path: d.path, p_pratinjau: d.pratinjau, p_jpg: d.jpg || null, p_jenis: d.jenis, p_nama: d.nama, p_mime: d.mime, p_ukuran: d.ukuran, p_ukuran_jpg: d.ukuranJpg || null, p_lebar: d.lebar || null, p_tinggi: d.tinggi || null, p_ket: d.ket || null }),
    async asisten(t, riwayat, pakaiHasil) {
      const r = await fetch(CFG.supabaseUrl.replace(/\/$/, '') + '/functions/v1/asisten', {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseAnonKey, Authorization: 'Bearer ' + CFG.supabaseAnonKey }, body: JSON.stringify({ token: t, riwayat, pakai_hasil: !!pakaiHasil })
      }).catch(() => null);
      if (!r) return { status: 'jaringan' };
      return r.json().catch(() => ({ status: 'error' }));
    },
    ubahKetDok: (id, ket) => rpc('admin_ubah_ket_dok', { p_id: id, p_ket: ket || null }),
    async hapusDok(id) { const r = await rpc('admin_hapus_dok', { p_id: id }); try { await sb.storage.from('dokumentasi').remove(r.paths || []); } catch (e) { /* dibersihkan lewat dok_yatim */ } },
    async bersihkanYatim() { const y = await rpc('admin_dok_yatim'); if (y && y.length) await sb.storage.from('dokumentasi').remove(y); },
    async galeriPeserta(t) { const r = await fnGaleri({ mode: 'peserta', token: t }); return r.json().catch(() => ({ ok: false, pesan: 'Galeri belum bisa dimuat.' })); },
    async galeriPetugas() { const { data } = await sb.auth.getSession(); const r = await fnGaleri({ mode: 'petugas' }, data && data.session && data.session.access_token); return r.json().catch(() => ({ ok: false })); },
    async unggah(path, file, onProgres) {
      const { data } = await sb.auth.getSession(); const jwt = data && data.session && data.session.access_token; if (!jwt) throw new Error('Sesi petugas berakhir. Masuk lagi.');
      const url = CFG.supabaseUrl.replace(/\/$/, '') + '/storage/v1/object/dokumentasi/' + path.split('/').map(encodeURIComponent).join('/');
      await new Promise((res, rej) => {
        const x = new XMLHttpRequest(); x.open('POST', url);
        x.setRequestHeader('Authorization', 'Bearer ' + jwt); x.setRequestHeader('apikey', CFG.supabaseAnonKey); x.setRequestHeader('x-upsert', 'false'); x.setRequestHeader('Content-Type', file.type || 'application/octet-stream'); x.setRequestHeader('cache-control', 'max-age=31536000');
        x.upload.onprogress = (e) => { if (e.lengthComputable && onProgres) onProgres(e.loaded / e.total); };
        x.onload = () => { if (x.status >= 200 && x.status < 300) res(); else { let m = 'Unggah gagal (' + x.status + ').'; try { const j = JSON.parse(x.responseText); if (/size|large/i.test(j.message || j.error || '')) m = 'File melebihi 50 MB.'; else if (/mime|type/i.test(j.message || j.error || '')) m = 'Format file tidak didukung.'; } catch (er) { /* */ } rej(new Error(m)); } };
        x.onerror = () => rej(new Error('Koneksi terputus saat mengunggah.')); x.send(file);
      });
    },
    resetPin: (id) => rpc('admin_reset_pin', { p_peserta: id }),
    hapusPeserta: (id) => rpc('admin_hapus_peserta', { p_peserta: id }),
    simpanSkrining: (id, d) => rpc('admin_simpan_skrining', { p_peserta: id, p_data: d }),
    riwayat: (id) => rpc('admin_riwayat', { p_peserta: id }),
    statistik: (b) => rpc('admin_statistik', { p_batas_imt: b }),
    daftarAyat: () => rpc('admin_daftar_ayat'),
    tambahAyat: (t, r) => rpc('admin_tambah_ayat', { p_teks: t, p_referensi: r }),
    hapusAyat: (id) => rpc('admin_hapus_ayat', { p_id: id })
  };
}

function demoApi() {
  const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
  const uid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
  const acakKode = () => { const a = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; let s = 'SSO-'; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };
  const acakPin = () => String(Math.floor(Math.random() * 1e6)).padStart(6, '0');
  const tgl = (blnLalu) => { const d = new Date(); d.setDate(Math.min(d.getDate(), 28)); d.setMonth(d.getMonth() - blnLalu); return isoLokal(d); };
  const db = {
    peserta: [
      { id: 'p1', kode: 'SSO-DEMO1', nama_lengkap: 'Dimas Saputra', jenis_kelamin: 'L', bidang: 'Mikat', tanggal_lahir: '2005-03-14', pin: '123456', gagal: 0, kunci: 0 },
      { id: 'p2', kode: 'SSO-7KQ2M', nama_lengkap: 'Yohana Simanjuntak', jenis_kelamin: 'P', bidang: 'BPH', pin: '654321', gagal: 0, kunci: 0 },
      { id: 'p3', kode: 'SSO-9HT4W', nama_lengkap: 'Kevin Manurung', jenis_kelamin: 'L', bidang: 'Litbang', pin: '246810', gagal: 0, kunci: 0 },
      { id: 'p4', kode: 'SSO-3RB8N', nama_lengkap: 'Grace Tambunan', jenis_kelamin: 'P', bidang: 'Kerohanian', pin: '135790', gagal: 0, kunci: 0 }
    ],
    kegiatan: [], hadir: [], polling: [], suara: [], ulasan: [],
    skrining: [], kuesioner: { p1: { tidur_jam: 5, olahraga_hari: 1, minuman_manis: 2, merokok_vape: false, duduk_jam: 9 } }, sesi: {},
    ayat: [
      { id: 1, teks: 'Hati yang gembira adalah obat yang manjur, tetapi semangat yang patah mengeringkan tulang.', referensi: 'Amsal 17:22', aktif: true },
      { id: 2, teks: 'Saudaraku yang kekasih, aku berdoa, semoga engkau baik-baik dan sehat-sehat saja dalam segala sesuatu, sama seperti jiwamu baik-baik saja.', referensi: '3 Yohanes 1:2', aktif: true },
      { id: 3, teks: 'Apa pun juga yang kamu perbuat, perbuatlah dengan segenap hatimu seperti untuk Tuhan dan bukan untuk manusia.', referensi: 'Kolose 3:23', aktif: true },
      { id: 4, teks: 'Aku bersyukur kepada-Mu oleh karena kejadianku dahsyat dan ajaib.', referensi: 'Mazmur 139:14a', aktif: true },
      { id: 5, teks: 'Mereka berlari dan tidak menjadi lesu, mereka berjalan dan tidak menjadi lelah.', referensi: 'Yesaya 40:31b', aktif: true }
    ]
  };
  [[3, 136, 86, 84, 65.8, 87], [2, 133, 84, 82, 65.2, 86], [1, 130, 83, 80, 64.6, 85], [0, 128, 82, 78, 64, 84]].forEach(([b, s, d, n, bb, lp], i) =>
    db.skrining.push({ id: uid(), peserta_id: 'p1', tanggal: tgl(b), sistolik: s, diastolik: d, nadi: n, berat_kg: bb, tinggi_cm: 169, lingkar_pinggang_cm: lp, parq_ada_ya: false, status_olahraga: 'ringan', catatan_untuk_peserta: b === 0 ? 'Ukur ulang tensi di SSO bulan depan, ya. Semangat!' : null, dibuat: String(i) }));
  [3, 2, 1, 0].forEach((b) => db.kegiatan.push({ id: 100 + b, tanggal: tgl(b), nama: 'SSO ' + keTanggal(tgl(b)).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) }));
  [[103, 'p1', 'H'], [102, 'p1', 'H'], [101, 'p1', 'H'], [100, 'p1', 'H'], [103, 'p2', 'H'], [102, 'p2', 'S', 'Demam, sudah izin ke koordinator'], [100, 'p2', 'H'], [103, 'p3', 'I', 'Praktikum blok bentrok'], [100, 'p4', 'H'], [101, 'p4', 'H']]
    .forEach(([k, pp, st, ket]) => db.hadir.push({ k, p: pp, st, ket: ket || null, src: 'petugas' }));
  { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1); db.polling.push({ id: 900, bulan: isoLokal(d), buka: true }); }
  [['p2', 2, 'Sabtu pagi lebih enak'], ['p3', 3, null], ['p4', 2, 'Setelah UAS ya']].forEach(([pp, m, kom]) => db.suara.push({ pol: 900, p: pp, m, kom, w: new Date().toISOString() }));
  [['p2', 5, 'Seru! Tambah games kelompok', false], ['p4', 4, 'Airnya kurang, mohon disiapkan lebih banyak', true]].forEach(([pp, b, kr, an]) => db.ulasan.push({ k: 100, p: pp, b, kr, an, w: new Date().toISOString() }));
  db.skrining.push({ id: uid(), peserta_id: 'p2', tanggal: tgl(0), sistolik: 112, diastolik: 72, nadi: 72, berat_kg: 52, tinggi_cm: 158, lingkar_pinggang_cm: 70, lingkar_lengan_cm: 24.5, parq_ada_ya: false, status_olahraga: 'boleh', catatan_untuk_peserta: null, dibuat: '9' });
  db.baca = {}; db.fotoInfo = {}; db.infoId = 2; db.botLog = []; db.botKunci = null;
  db.botSet = { nama_bot: 'Asisten SSO', tanda_tangan: '— 🤖 Asisten SSO (balasan otomatis)', jam_mulai: '06:00:00', jam_selesai: '22:00:00', hanya_anggota: true, pesan_teruskan: 'Pertanyaanmu sudah kuteruskan ke panitia ya, nanti dibalas langsung 🙏' };
  db.ilmu = [{ id: 1, topik: 'Iuran & biaya', isi: 'Iuran SSO Rp10.000 per kegiatan (parkir & tiket sudah termasuk), dibayar ke bendahara saat registrasi.', aktif: true }];
  { const f = (a, b, t) => 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><path d="M0 620 L300 300 L520 520 L760 220 L1200 640 L1200 800 L0 800Z" fill="rgba(15,60,45,.75)"/><circle cx="950" cy="170" r="70" fill="#FFD27A"/><text x="60" y="760" font-family="sans-serif" font-size="56" fill="#fff">${t}</text></svg>`);
    const d = new Date(); d.setDate(d.getDate() + 6); const h = isoLokal(d);
    db.info = [{ id: 1, judul: 'SSO Desember: Hiking Curug Lawe', jenis: 'kegiatan', tanggal: h, jam_mulai: '05:30:00', jam_selesai: '11:00:00', lokasi: 'Basecamp Curug Lawe, Gunungpati', maps_url: 'https://www.google.com/maps/search/?api=1&query=Curug+Lawe+Semarang', bawa: ['Air minum 1,5 L', 'Sepatu tidak licin', 'Jas hujan', 'Bekal sarapan', 'Obat pribadi'], isi: 'Titik kumpul di depan gedung FK pukul 05.00, berangkat bersama naik motor.\n- Iuran parkir & tiket Rp15.000\n- Ibadah singkat di lokasi\n- Pulang ±11.00', peringatan: 'Jangan ikut trekking bila demam, nyeri dada, atau tensi ≥140/90. Jalur licin saat hujan; ikuti arahan panitia.', kontak: 'Wira (Mikat) 0812-3456-7890', foto: ['demo/1', 'demo/2'], tampil_popup: true, aktif: true },
      { id: 2, judul: 'Isi nomor WhatsApp untuk pengingat', jenis: 'info', tanggal: null, jam_mulai: null, jam_selesai: null, lokasi: null, maps_url: null, bawa: [], isi: 'Mulai bulan ini panitia mengirim pengingat SSO lewat WhatsApp. Isi nomormu di menu **Profil** ya!', peringatan: null, kontak: null, foto: [], tampil_popup: false, aktif: true }];
    db.fotoInfo['demo/1'] = f('#7EC8E3', '#CFEFD9', 'Curug Lawe'); db.fotoInfo['demo/2'] = f('#F7C59F', '#9DD6C3', 'Jalur trekking');
    db.peserta[0].no_wa = '6281234567890'; }
  let admin = null;
  const contohGaleri = () => {
    const warna = [['#0F5C4D', '#F08A4B'], ['#2F5FB3', '#9DD6C3'], ['#C2551B', '#FFD3B0'], ['#1D6B3F', '#F5B300'], ['#5B3FA0', '#F08A4B']];
    const ket = ['Pemanasan bersama sebelum futsal', 'Cek tensi sebelum olahraga', 'Doa pembuka di lapangan', 'Badminton antarbidang', 'Foto bersama selesai SSO'];
    const ks = db.kegiatan.filter((k) => k.tanggal <= isoLokal()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
    const out = [];
    ks.forEach((k, i) => [0, 1].forEach((j) => { const w = warna[(i * 2 + j) % warna.length], n = (i * 2 + j) % ket.length;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="900"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="${w[0]}"/><stop offset="1" stop-color="${w[1]}"/></linearGradient></defs><rect width="1280" height="900" fill="url(#g)"/><circle cx="640" cy="400" r="160" fill="rgba(255,255,255,.25)"/><text x="640" y="430" font-family="sans-serif" font-size="90" text-anchor="middle" fill="#fff">SSO ${i + 1}</text></svg>`;
      const u = 'data:image/svg+xml;base64,' + btoa(svg);
      out.push({ id: i * 10 + j, jenis: j === 1 && i % 2 ? 'video' : 'foto', nama_file: 'dok-sso' + (i + 1) + '-' + (j + 1) + '.jpg', ukuran: 2400000 + j * 800000, keterangan: ket[n], kegiatan: { id: k.id, no: i + 1, tanggal: k.tanggal, nama: k.nama }, pratinjau: u, asli: u }); }));
    return out.sort((a, b) => b.kegiatan.no - a.kegiatan.no);
  };
  const rekapPol = (P) => { const sv = db.suara.filter((x) => x.pol === P.id); return { id: P.id, bulan: P.bulan, buka: P.buka, total: sv.length, jumlah: [1, 2, 3, 4].map((m) => sv.filter((x) => x.m === m).length) }; };
  const wajib = (...peran) => { if (!admin || !peran.includes(admin.peran)) throw new Error('Akses ditolak untuk akun ini.'); };
  const urut = (a, b) => (a.tanggal + a.dibuat).localeCompare(b.tanggal + b.dibuat);
  const sesiId = (t) => { const s = db.sesi[t]; return s && s.exp > Date.now() ? s.id : null; };
  const rentang = (v, lo, hi) => v === null || v === undefined || v === '' || (Number(v) >= lo && Number(v) <= hi);
  return {
    demo: true,
    async pesertaLogin(kode, pin) {
      await wait(600);
      const p = db.peserta.find((x) => x.kode === String(kode || '').trim().toUpperCase());
      if (!p || !/^\d{6}$/.test(pin || '')) return { ok: false, pesan: 'Kode atau PIN salah.' };
      if (p.kunci > Date.now()) return { ok: false, pesan: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi atau minta petugas membuka kunci.' };
      if (p.pin !== pin) { p.gagal++; if (p.gagal >= 5) { p.kunci = Date.now() + 15 * 60000; p.gagal = 0; } return { ok: false, pesan: 'Kode atau PIN salah.' }; }
      p.gagal = 0; p.kunci = 0;
      const t = uid(); db.sesi[t] = { id: p.id, exp: Date.now() + 2 * 3600e3 };
      return { ok: true, token: t, nama: p.nama_lengkap };
    },
    async pesertaData(t) {
      await wait(300);
      const id = sesiId(t); const p = id && db.peserta.find((x) => x.id === id);
      if (!p) return { ok: false, pesan: 'Sesi berakhir. Silakan masuk lagi.' };
      const sk = db.skrining.filter((x) => x.peserta_id === id).sort(urut).slice(-24).map((x) => Object.assign({}, x));
      return { ok: true, nama: p.nama_lengkap, jk: p.jenis_kelamin, kode: p.kode, bidang: p.bidang || null, pin_bawaan: p.pin_oleh !== 'peserta', tanggal_lahir: p.tanggal_lahir || null, ada_foto_kecil: !!p.foto_kecil, email: p.email || null, no_wa: p.no_wa || null, foto: p.foto || null, skrining: sk, kuesioner: db.kuesioner[id] ? Object.assign({}, db.kuesioner[id]) : null };
    },
    async pesertaSimpanKuesioner(t, d) { await wait(); const id = sesiId(t); if (!id) return { ok: false, pesan: 'Sesi berakhir.' }; db.kuesioner[id] = Object.assign({}, d); return { ok: true }; },
    async pesertaLogout(t) { delete db.sesi[t]; },
    async pesertaSimpanEmail(t, e, setuju) {
      await wait(); const id = sesiId(t); const p = id && db.peserta.find((x) => x.id === id); if (!p) return { ok: false, pesan: 'Sesi berakhir.' };
      const em = String(e || '').trim().toLowerCase(); if (!em) { p.email = null; return { ok: true, email: null }; }
      if (!setuju) return { ok: false, pesan: 'Centang persetujuan pengiriman hasil ke email terlebih dahulu.' };
      if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(em)) return { ok: false, pesan: 'Format email belum benar. Contoh: nama@gmail.com' };
      p.email = em; return { ok: true, email: em };
    },
    async pesertaSimpanFoto(t, f, fk) { await wait(); const id = sesiId(t); const p = id && db.peserta.find((x) => x.id === id); if (!p) return { ok: false, pesan: 'Sesi berakhir.' }; p.foto = f; p.foto_kecil = f ? (fk || null) : null; return { ok: true }; },
    async pesertaSimpanTglLahir(t, tg) {
      await wait(); const id = sesiId(t); const p = id && db.peserta.find((x) => x.id === id); if (!p) return { ok: false, pesan: 'Sesi berakhir.' };
      if (tg) { const u = umurPada(tg, isoLokal()); if (tg > isoLokal() || u < 10 || u > 80) return { ok: false, pesan: 'Tanggal lahir belum benar. Periksa tahun lahirmu.' }; }
      p.tanggal_lahir = tg || null; return { ok: true, tanggal_lahir: p.tanggal_lahir };
    },
    async unduhPdf() { await wait(); return { ok: false, pesan: 'PDF hanya tersedia di versi online (tersambung database).' }; },
    async kirimPdfPeserta() { await wait(); return { status: 'belum_aktif', pesan: 'Mode demo: email tidak dikirim.' }; },
    async kirimPdfPetugas() { return { status: 'belum_aktif' }; },
    async tambahMassal(daftar, setuju) {
      wajib('admin', 'petugas'); await wait(400);
      if (!setuju) throw new Error('Centang konfirmasi persetujuan anggota terlebih dahulu.');
      const out = [];
      for (let i = 0; i < daftar.length; i++) { const r = daftar[i]; const jk = String(r.jk || '').toUpperCase(); if (!['L', 'P'].includes(jk)) throw new Error('Baris ' + (i + 1) + ': jenis kelamin harus L atau P.'); const x = await this.tambahPeserta(r.nama, jk, true, r.bidang); out.push({ nama: r.nama, bidang: r.bidang || null, kode: x.kode, pin: x.pin }); }
      return out;
    },
    async ubahPeserta(id, n, jk, b) { wajib('admin', 'petugas'); await wait(); const p = db.peserta.find((x) => x.id === id); if (!p) throw new Error('Peserta tidak ditemukan.'); p.nama_lengkap = String(n).trim(); p.jenis_kelamin = jk; p.bidang = String(b || '').trim() || null; },
    async daftarPin() { wajib('admin', 'petugas'); await wait(150); const o = {}; db.peserta.forEach((p) => { o[p.id] = p.pin; }); return o; },
    async daftarKegiatan() {
      wajib('admin', 'petugas', 'pengurus'); await wait(150); const n = db.peserta.length; const hari = isoLokal();
      return db.kegiatan.slice().sort((a, b) => b.tanggal.localeCompare(a.tanggal)).map((k) => { const h = db.hadir.filter((x) => x.k === k.id); const c = (st) => h.filter((x) => x.st === st).length; return { id: k.id, tanggal: k.tanggal, nama: k.nama, total: n, hadir: c('H'), sakit: c('S'), izin: c('I'), alpa: n - c('H') - c('S') - c('I'), akan_datang: k.tanggal > hari }; });
    },
    async simpanKegiatan(id, t, n) {
      wajib('admin', 'petugas'); await wait(); if (!t) throw new Error('Tanggal kegiatan wajib diisi.'); if (String(n || '').trim().length < 2) throw new Error('Nama kegiatan wajib diisi.');
      if (db.kegiatan.some((k) => k.tanggal === t && k.id !== id)) throw new Error('Sudah ada kegiatan pada tanggal itu.');
      let k = id && db.kegiatan.find((x) => x.id === id); if (k) { k.tanggal = t; k.nama = n.trim(); } else { k = { id: Date.now(), tanggal: t, nama: n.trim() }; db.kegiatan.push(k); }
      db.skrining.filter((x) => x.tanggal === t).forEach((x) => { if (!db.hadir.some((h) => h.k === k.id && h.p === x.peserta_id)) db.hadir.push({ k: k.id, p: x.peserta_id, st: 'H', ket: null, src: 'skrining' }); });
      return { id: k.id };
    },
    async hapusKegiatan(id) { wajib('admin'); db.kegiatan = db.kegiatan.filter((k) => k.id !== id); db.hadir = db.hadir.filter((h) => h.k !== id); },
    async absensi(kid) {
      wajib('admin', 'petugas'); await wait(150);
      return db.peserta.slice().sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap)).map((p) => { const h = db.hadir.find((x) => x.k === kid && x.p === p.id); return { id: p.id, kode: p.kode, nama_lengkap: p.nama_lengkap, bidang: p.bidang || null, status: h ? h.st : 'A', keterangan: h ? h.ket : null, sumber: h ? h.src : null, otomatis: !h }; });
    },
    async setKehadiran(kid, pid, st, ket) {
      wajib('admin', 'petugas'); await wait(120); if (!['H', 'S', 'I', 'A'].includes(st)) throw new Error('Status tidak dikenal.');
      const k2 = String(ket || '').trim() || null; db.hadir = db.hadir.filter((x) => !(x.k === kid && x.p === pid));
      if (!(st === 'A' && !k2)) db.hadir.push({ k: kid, p: pid, st, ket: k2, src: 'petugas' });
    },
    async rekapKehadiran() {
      wajib('admin', 'petugas', 'pengurus'); await wait(120); const hari = isoLokal(); const ks = db.kegiatan.filter((k) => k.tanggal <= hari).map((k) => k.id);
      return db.peserta.map((p) => { const h = db.hadir.filter((x) => x.p === p.id && ks.includes(x.k)); const c = (st) => h.filter((x) => x.st === st).length; return { id: p.id, nama_lengkap: p.nama_lengkap, bidang: p.bidang || null, total: ks.length, hadir: c('H'), sakit: c('S'), izin: c('I'), alpa: ks.length - c('H') - c('S') - c('I') }; })
        .sort((a, b) => b.alpa - a.alpa || a.hadir - b.hadir || a.nama_lengkap.localeCompare(b.nama_lengkap));
    },
    async pesertaGantiPin(t, lama, baru) {
      await wait(500); const id = sesiId(t); const p = id && db.peserta.find((x) => x.id === id); if (!p) return { ok: false, pesan: 'Sesi berakhir. Silakan masuk lagi.' };
      if (p.pin !== lama) return { ok: false, pesan: 'PIN lama salah.' };
      if (!/^\d{6}$/.test(baru)) return { ok: false, pesan: 'PIN baru harus 6 angka.' };
      if (baru === lama) return { ok: false, pesan: 'PIN baru tidak boleh sama dengan PIN lama.' };
      if (pinLemah(baru)) return { ok: false, pesan: 'PIN terlalu mudah ditebak (angka sama semua atau berurutan). Pilih PIN lain.' };
      p.pin = baru; p.pin_oleh = 'peserta'; p.pin_diubah = new Date().toISOString(); Object.keys(db.sesi).forEach((k) => { if (db.sesi[k].id === id && k !== t) delete db.sesi[k]; });
      return { ok: true };
    },
    async absenCepat(kid, ids) {
      wajib('admin', 'petugas'); await wait(300); const set = new Set(ids || []);
      db.peserta.forEach((p) => { const h = db.hadir.find((x) => x.k === kid && x.p === p.id); if (set.has(p.id)) { db.hadir = db.hadir.filter((x) => !(x.k === kid && x.p === p.id)); db.hadir.push({ k: kid, p: p.id, st: 'H', ket: null, src: 'petugas' }); } else if (h && h.st === 'H') db.hadir = db.hadir.filter((x) => x !== h); });
      return { hadir: db.hadir.filter((x) => x.k === kid && x.st === 'H').length };
    },
    async galeriPeserta(t) { await wait(300); if (!sesiId(t)) return { ok: false, sesi: true, pesan: 'Sesi berakhir.' }; return { ok: true, berlaku: 3600, item: contohGaleri() }; },
    async galeriPetugas() { wajib('admin', 'petugas', 'pengurus'); await wait(200); return { ok: true, berlaku: 3600, item: contohGaleri() }; },
    async tambahDok() { throw new Error('Unggah dokumentasi hanya tersedia di versi online.'); },
    async tambahDok2() { throw new Error('Unggah dokumentasi hanya tersedia di versi online.'); },
    async pesertaPengumuman(t) { await wait(200); const id = sesiId(t); if (!id) return { ok: false, sesi: true }; const h = isoLokal();
      return { ok: true, item: db.info.filter((x) => x.aktif).map((x) => Object.assign({}, x, { dibaca: (db.baca[id] || []).includes(x.id) })).sort((a, b) => ((a.tanggal && a.tanggal < h) - (b.tanggal && b.tanggal < h)) || String(a.tanggal || '').localeCompare(String(b.tanggal || ''))) }; },
    async pesertaBacaPengumuman(t, pid) { const id = sesiId(t); if (!id) return { ok: false }; db.baca[id] = Array.from(new Set((db.baca[id] || []).concat(pid))); return { ok: true }; },
    async pesertaSimpanWa(t, wa) { await wait(); const id = sesiId(t); const p = id && db.peserta.find((x) => x.id === id); if (!p) return { ok: false, pesan: 'Sesi berakhir.' }; const d = String(wa || '').replace(/\D/g, ''); if (!d) { p.no_wa = null; return { ok: true, no_wa: null }; } const v = d.startsWith('0') ? '62' + d.slice(1) : d.startsWith('8') ? '62' + d : d; if (!/^62\d{8,13}$/.test(v)) return { ok: false, pesan: 'Nomor WhatsApp belum benar. Contoh: 081234567890' }; p.no_wa = v; return { ok: true, no_wa: v }; },
    async daftarPengumuman() { wajib('admin', 'petugas', 'pengurus'); await wait(200); return db.info.map((x) => { const ol = Object.keys(db.baca).filter((k) => db.baca[k].includes(x.id)); return Object.assign({}, x, { dibaca: ol.length, dibaca_oleh: ol }); }); },
    async simpanPengumuman(id, d) { wajib('admin', 'petugas'); await wait(300); if (!d.judul || d.judul.length < 3) throw new Error('Judul minimal 3 huruf.');
      const v = { judul: d.judul, jenis: d.jenis || 'kegiatan', tanggal: d.tanggal || null, jam_mulai: d.jam_mulai || null, jam_selesai: d.jam_selesai || null, lokasi: d.lokasi || null, maps_url: d.maps_url || null, bawa: d.bawa || [], isi: d.isi || null, peringatan: d.peringatan || null, kontak: d.kontak || null, foto: d.foto || [], tampil_popup: d.tampil_popup !== false, aktif: d.aktif !== false };
      if (!id) { const x = Object.assign({ id: ++db.infoId }, v); db.info.push(x); return { id: x.id }; }
      const x = db.info.find((y) => y.id === id); if (!x) throw new Error('Pengumuman tidak ditemukan.'); Object.assign(x, v); if (d.umumkan_ulang) Object.keys(db.baca).forEach((k) => { db.baca[k] = db.baca[k].filter((z) => z !== id); }); return { id }; },
    async hapusPengumuman(id) { wajib('admin', 'petugas'); await wait(); db.info = db.info.filter((x) => x.id !== id); },
    async ubahWa(id, wa) { wajib('admin', 'petugas'); const p = db.peserta.find((x) => x.id === id); const d = String(wa || '').replace(/\D/g, ''); p.no_wa = d ? (d.startsWith('0') ? '62' + d.slice(1) : d) : null; return { no_wa: p.no_wa }; },
    async simpanWaMassal(list) { wajib('admin', 'petugas'); await wait(300); let ok = 0; list.forEach((r) => { const p = db.peserta.find((x) => x.id === r.id); if (p) { p.no_wa = r.wa; ok++; } }); return { ok, salah: list.length - ok }; },
    async catatWa() {},
    async unggahInfo(path, blob) { await wait(150); db.fotoInfo[path] = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); }); },
    fotoInfo: (p) => db.fotoInfo[p] || p,
    async hapusFotoInfo() {},
    async kirimWa() { await wait(300); return { status: 'belum_aktif' }; },
    async tulisWa() { await wait(600); return { status: 'belum_aktif' }; },
    async botSetelan() { wajib('admin', 'petugas'); await wait(); return { setelan: db.botSet, kunci_aktif: !!db.botKunci, kunci_dipakai: null, log: db.botLog.slice().reverse() }; },
    async botSimpanSetelan(d) { await wait(); Object.assign(db.botSet, d); },
    async botPengetahuan() { await wait(); return db.ilmu.slice(); },
    async botSimpanPengetahuan(id, t, i, a) { await wait(); if (id) Object.assign(db.ilmu.find((x) => x.id === id), { topik: t, isi: i, aktif: a }); else db.ilmu.unshift({ id: Date.now(), topik: t, isi: i, aktif: a }); },
    async botHapusPengetahuan(id) { db.ilmu = db.ilmu.filter((x) => x.id !== id); },
    async botBuatKunci() { await wait(); db.botKunci = 'ssobot_demo' + uid(); return { kunci: db.botKunci }; },
    async botCabutKunci() { db.botKunci = null; },
    async botTandai(id) { const x = db.botLog.find((y) => y.id === id); if (x) x.status = 'selesai'; },
    botKonfig: () => ({ url: '', anon: '' }),
    async botUji(teks) { await wait(700); const q = teks.toLowerCase(); const x = db.ilmu.find((k) => k.aktif && k.topik.toLowerCase().split(/\W+/).some((w) => w.length > 3 && q.includes(w))) || (/(jam|kapan|kumpul|bawa|lokasi|dimana)/.test(q) && { topik: db.info[0].judul, isi: 'Tanggal ' + db.info[0].tanggal + ', jam ' + db.info[0].jam_mulai.slice(0, 5) + ', lokasi ' + db.info[0].lokasi + '. Bawa: ' + db.info[0].bawa.join(', ') });
      const r = x ? { status: 'ok', tindakan: 'jawab', teks: 'Halo! Ini info soal *' + x.topik + '*:\n' + x.isi + '\n\n' + db.botSet.tanda_tangan, mode: 'dasar' } : { status: 'ok', tindakan: /sso|pmkp|iuran|izin/.test(q) ? 'teruskan' : 'abaikan', teks: /sso|pmkp|iuran|izin/.test(q) ? db.botSet.pesan_teruskan : '', mode: 'dasar' };
      db.botLog.push({ id: Date.now(), waktu: new Date().toISOString(), nama: 'Uji', no_wa: null, pertanyaan: teks, jawaban: r.teks, status: r.tindakan === 'jawab' ? 'dijawab' : r.tindakan === 'teruskan' ? 'diteruskan' : 'diabaikan' }); return r; },
    async asisten() { await wait(500); return { status: 'belum_aktif' }; },
    async unggah() { throw new Error('Unggah dokumentasi hanya tersedia di versi online.'); },
    async ubahKetDok() { await wait(); },
    async hapusDok() { await wait(); },
    async bersihkanYatim() {},
    async pesertaInteraksi(t) {
      await wait(200); const id = sesiId(t); if (!id) return { ok: false, pesan: 'Sesi berakhir. Silakan masuk lagi.' };
      const hari = isoLokal(), awalBln = hari.slice(0, 8) + '01';
      const pol = db.polling.filter((x) => x.buka && x.bulan >= awalBln).sort((a, b) => a.bulan.localeCompare(b.bulan))[0];
      const lalu = db.kegiatan.filter((k) => k.tanggal <= hari).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      const k = lalu.length ? lalu[lalu.length - 1] : null; const u = k && db.ulasan.find((x) => x.k === k.id && x.p === id);
      const sv = pol && db.suara.find((x) => x.pol === pol.id && x.p === id);
      return { ok: true, polling: pol ? Object.assign(rekapPol(pol), { pilihan_saya: sv ? sv.m : null, komentar_saya: sv ? sv.kom : null }) : null,
        kegiatan: k ? { id: k.id, no: lalu.length, tanggal: k.tanggal, nama: k.nama, bintang_saya: u ? u.b : null, kritik_saran_saya: u ? u.kr : null, anonim_saya: u ? u.an : null } : null };
    },
    async pesertaVote(t, pol, m, kom) {
      await wait(250); const id = sesiId(t); if (!id) return { ok: false, pesan: 'Sesi berakhir.' };
      const P = db.polling.find((x) => x.id === pol && x.buka); if (!P) return { ok: false, pesan: 'Vote ini sudah ditutup.' };
      if (!(m >= 1 && m <= 4)) return { ok: false, pesan: 'Pilih minggu ke-1 sampai ke-4.' };
      db.suara = db.suara.filter((x) => !(x.pol === pol && x.p === id)); db.suara.push({ pol, p: id, m, kom: String(kom || '').trim() || null, w: new Date().toISOString() });
      return { ok: true, polling: rekapPol(P) };
    },
    async pesertaUlas(t, k, b, kr, an) {
      await wait(250); const id = sesiId(t); if (!id) return { ok: false, pesan: 'Sesi berakhir.' };
      if (!(b >= 1 && b <= 5)) return { ok: false, pesan: 'Pilih 1 sampai 5 bintang.' };
      db.ulasan = db.ulasan.filter((x) => !(x.k === k && x.p === id)); db.ulasan.push({ k, p: id, b, kr: String(kr || '').trim() || null, an: !!an, w: new Date().toISOString() });
      return { ok: true };
    },
    async buatPolling(bulan) {
      wajib('admin', 'petugas'); await wait(); const b = String(bulan).slice(0, 8) + '01';
      if (b < isoLokal().slice(0, 8) + '01') throw new Error('Bulan sudah lewat.'); if (db.polling.some((x) => x.bulan === b)) throw new Error('Vote untuk bulan itu sudah ada.');
      const P = { id: Date.now(), bulan: b, buka: true }; db.polling.push(P); return { id: P.id };
    },
    async aturPolling(id, buka) { wajib('admin', 'petugas'); const P = db.polling.find((x) => x.id === id); if (P) P.buka = !!buka; },
    async hapusPolling(id) { wajib('admin'); db.polling = db.polling.filter((x) => x.id !== id); db.suara = db.suara.filter((x) => x.pol !== id); },
    async hasilPolling() {
      wajib('admin', 'petugas', 'pengurus'); await wait(150);
      return db.polling.slice().sort((a, b) => b.bulan.localeCompare(a.bulan)).map((P) => Object.assign(rekapPol(P), { peserta_total: db.peserta.length,
        komentar: db.suara.filter((x) => x.pol === P.id && x.kom).map((x) => { const pp = db.peserta.find((y) => y.id === x.p) || {}; return { nama: pp.nama_lengkap, bidang: pp.bidang, minggu: x.m, komentar: x.kom, waktu: x.w }; }),
        kegiatan_bulan_ini: (() => { const k = db.kegiatan.filter((x) => x.tanggal.slice(0, 7) === P.bulan.slice(0, 7)).sort((a, b) => a.tanggal.localeCompare(b.tanggal))[0]; return k ? { tanggal: k.tanggal, nama: k.nama } : null; })() }));
    },
    async ulasan() {
      wajib('admin', 'petugas', 'pengurus'); await wait(150); const hari = isoLokal();
      const lalu = db.kegiatan.filter((k) => k.tanggal <= hari).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      return lalu.map((k, i) => { const u = db.ulasan.filter((x) => x.k === k.id); return { id: k.id, no: i + 1, tanggal: k.tanggal, nama: k.nama, jumlah: u.length, rata: u.length ? (u.reduce((a, x) => a + x.b, 0) / u.length).toFixed(2) : null,
        sebaran: [1, 2, 3, 4, 5].map((b) => u.filter((x) => x.b === b).length), hadir: db.hadir.filter((h) => h.k === k.id && h.st === 'H').length,
        masukan: u.filter((x) => x.kr).map((x) => { const pp = db.peserta.find((y) => y.id === x.p) || {}; return { nama: x.an ? null : pp.nama_lengkap, bidang: x.an ? null : pp.bidang, bintang: x.b, kritik_saran: x.kr, waktu: x.w }; }) }; }).reverse();
    },
    async versiPin() { wajib('admin', 'petugas'); return db.peserta.map((p) => p.pin_diubah || '').sort().pop() + ':' + db.peserta.length; },
    async pesertaAbsensi(t) {
      await wait(250); const id = sesiId(t); if (!id) return { ok: false, pesan: 'Sesi berakhir. Silakan masuk lagi.' };
      const hari = isoLokal(); const lalu = db.kegiatan.filter((k) => k.tanggal <= hari).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      const ang = db.peserta.slice().sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap)).map((p, i) => ({ n: i + 1, id: p.id, nama: p.nama_lengkap, bidang: p.bidang || null, foto: p.foto_kecil || null, saya: p.id === id }));
      const nOf = (pid) => (ang.find((x) => x.id === pid) || {}).n;
      const mine = lalu.map((k) => (db.hadir.find((h) => h.k === k.id && h.p === id) || { st: 'A' }).st); const c = (x) => mine.filter((m) => m === x).length;
      const next = db.kegiatan.filter((k) => k.tanggal > hari).sort((a, b) => a.tanggal.localeCompare(b.tanggal))[0];
      return { ok: true, saya: { total: lalu.length, hadir: c('H'), sakit: c('S'), izin: c('I'), alpa: c('A') }, berikutnya: next ? { tanggal: next.tanggal, nama: next.nama } : null,
        anggota: ang.map(({ id: _x, ...r }) => r),
        kegiatan: lalu.map((k, i) => ({ no: i + 1, tanggal: k.tanggal, nama: k.nama, catatan: db.hadir.filter((h) => h.k === k.id).map((h) => ({ n: nOf(h.p), s: h.st, k: h.ket })) })) };
    },
    async ayat() { return db.ayat.filter((a) => a.aktif).map((a) => ({ teks: a.teks, referensi: a.referensi })); },
    async adminLogin() { await wait(500); admin = { nama: 'Petugas Demo', peran: 'admin' }; return Object.assign({ ok: true }, admin); },
    async adminSesi() { return admin; },
    async adminLogout() { admin = null; },
    async daftarPeserta(c = '') {
      wajib('admin', 'petugas'); await wait(200);
      const q = String(c).toLowerCase();
      return db.peserta.filter((p) => !q || p.nama_lengkap.toLowerCase().includes(q) || p.kode.toLowerCase().includes(q))
        .sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap))
        .map((p) => { const sk = db.skrining.filter((s) => s.peserta_id === p.id).sort(urut); return { id: p.id, kode: p.kode, nama_lengkap: p.nama_lengkap, jenis_kelamin: p.jenis_kelamin, jumlah_cek: sk.length, terakhir: sk.length ? sk[sk.length - 1].tanggal : null, terkunci: p.kunci > Date.now(), ada_email: !!p.email, no_wa: p.no_wa || null, bidang: p.bidang || null, pin_tersimpan: true, pin_oleh: p.pin_oleh || 'petugas', pin_diubah: p.pin_diubah || null, tanggal_lahir: p.tanggal_lahir || null }; });
    },
    async tambahPeserta(n, jk, setuju, bidang) {
      wajib('admin', 'petugas'); await wait(400);
      if (!setuju) throw new Error('Persetujuan peserta wajib dicentang.');
      if (!['L', 'P'].includes(jk)) throw new Error('Jenis kelamin belum dipilih.');
      const nama = String(n || '').trim(); if (nama.length < 2 || nama.length > 100) throw new Error('Nama lengkap 2–100 huruf.');
      let kode; do { kode = acakKode(); } while (db.peserta.some((p) => p.kode === kode));
      const p = { id: uid(), kode, nama_lengkap: nama, jenis_kelamin: jk, bidang: String(bidang || '').trim() || null, pin: acakPin(), gagal: 0, kunci: 0 };
      db.peserta.push(p); return { id: p.id, kode: p.kode, pin: p.pin };
    },
    async resetPin(id) { wajib('admin', 'petugas'); await wait(300); const p = db.peserta.find((x) => x.id === id); if (!p) throw new Error('Peserta tidak ditemukan.'); p.pin = acakPin(); p.pin_oleh = 'petugas'; p.pin_diubah = new Date().toISOString(); p.gagal = 0; p.kunci = 0; Object.keys(db.sesi).forEach((k) => { if (db.sesi[k].id === id) delete db.sesi[k]; }); return { pin: p.pin }; },
    async hapusPeserta(id) { wajib('admin'); await wait(300); db.peserta = db.peserta.filter((p) => p.id !== id); db.skrining = db.skrining.filter((s) => s.peserta_id !== id); delete db.kuesioner[id]; },
    async simpanSkrining(id, d) {
      wajib('admin', 'petugas'); await wait(400);
      const ok = rentang(d.sistolik, 60, 260) && rentang(d.diastolik, 30, 160) && d.sistolik && d.diastolik && rentang(d.nadi, 30, 220) && rentang(d.berat_kg, 20, 300) && rentang(d.tinggi_cm, 100, 230) && rentang(d.lingkar_pinggang_cm, 40, 200) && rentang(d.lingkar_lengan_cm, 10, 70) && ['boleh', 'ringan', 'tunda'].includes(d.status_olahraga);
      if (!ok) throw new Error('Ada isian di luar rentang wajar atau belum lengkap. Periksa kembali.');
      const sid = uid(); const tg = d.tanggal || isoLokal(); db.kegiatan.filter((k) => k.tanggal === tg).forEach((k) => { db.hadir = db.hadir.filter((h) => !(h.k === k.id && h.p === id)); db.hadir.push({ k: k.id, p: id, st: 'H', ket: null, src: 'skrining' }); });
      db.skrining.push({ id: sid, peserta_id: id, tanggal: d.tanggal || isoLokal(), sistolik: d.sistolik, diastolik: d.diastolik, nadi: d.nadi, berat_kg: d.berat_kg, tinggi_cm: d.tinggi_cm, lingkar_pinggang_cm: d.lingkar_pinggang_cm, lingkar_lengan_cm: d.lingkar_lengan_cm || null, parq_ada_ya: !!d.parq_ada_ya, status_olahraga: d.status_olahraga, catatan_untuk_peserta: d.catatan || null, dibuat: String(Date.now()) });
      return { ok: true, id: sid };
    },
    async riwayat(id) { wajib('admin', 'petugas'); await wait(200); return db.skrining.filter((s) => s.peserta_id === id).sort(urut).reverse().map((s) => Object.assign({}, s)); },
    async statistik(batas) {
      wajib('admin', 'petugas', 'pengurus'); await wait(250);
      const bln = isoLokal().slice(0, 7); const last = {};
      db.skrining.filter((s) => s.tanggal.slice(0, 7) === bln).sort(urut).forEach((s) => { last[s.peserta_id] = s; });
      const t = Object.values(last); const c = (f) => t.filter(f).length;
      const per = {}; db.skrining.forEach((s) => { const k = s.tanggal.slice(0, 7); (per[k] = per[k] || new Set()).add(s.peserta_id); });
      return {
        total_peserta: db.peserta.length, diskrining_bulan_ini: t.length,
        td_normal: c((s) => s.sistolik < 120 && s.diastolik < 80),
        td_sedikit_tinggi: c((s) => s.sistolik < 140 && s.diastolik < 90 && (s.sistolik >= 120 || s.diastolik >= 80)),
        td_tinggi: c((s) => s.sistolik >= 140 || s.diastolik >= 90),
        imt_lebih: c((s) => s.berat_kg && s.tinggi_cm && s.berat_kg / Math.pow(s.tinggi_cm / 100, 2) >= batas),
        parq_ya: c((s) => s.parq_ada_ya), tunda: c((s) => s.status_olahraga === 'tunda'),
        per_bulan: Object.keys(per).sort().slice(-12).map((k) => ({ bulan: k, peserta: per[k].size }))
      };
    },
    async daftarAyat() { wajib('admin', 'petugas'); return db.ayat.map((a) => Object.assign({}, a)); },
    async tambahAyat(t, r) { wajib('admin', 'petugas'); await wait(200); if (String(t).trim().length < 5 || String(r).trim().length < 3) throw new Error('Isi teks ayat dan referensinya.'); db.ayat.push({ id: Date.now(), teks: String(t).trim(), referensi: String(r).trim(), aktif: true }); return { ok: true }; },
    async hapusAyat(id) { wajib('admin', 'petugas'); db.ayat = db.ayat.filter((a) => a.id !== id); }
  };
}

const api = DEMO ? demoApi() : supaApi();

/* =====================================================================
   INTERPRETASI HASIL (skrining, bukan diagnosis)
   ===================================================================== */
const KEMENKES = CFG.pedomanIMT === 'kemenkes';
const RENTANG_IMT = KEMENKES ? '18,5–25,0 (pedoman Kemenkes)' : '18,5–22,9 (pedoman Asia-Pasifik)';
const BATAS_IMT_LEBIH = KEMENKES ? 25.1 : 23;
const imtDari = (s) => (s.berat_kg && s.tinggi_cm) ? Number(s.berat_kg) / Math.pow(Number(s.tinggi_cm) / 100, 2) : null;

function katTD(sys, dia) {
  if (sys >= 180 || dia >= 110) return ['bad', '✕ Sangat tinggi', 'Jangan olahraga dulu. Temui petugas sekarang.', 'Tekanan darahmu sangat tinggi saat diukur. Istirahat, ukur ulang, dan ikuti arahan petugas atau dokter hari ini juga.'];
  if (sys >= 140 || dia >= 90) return ['bad', '! Tinggi', 'Perlu cek ulang dan konsultasi.', 'Hasilmu 140/90 mmHg atau lebih. Sekali ukur belum berarti hipertensi, tetapi perlu diukur ulang di hari lain dan dikonsultasikan ke klinik atau dokter.'];
  if (sys >= 120 || dia >= 80) return ['warn', '! Sedikit tinggi', 'Pantau dan cek ulang di SSO berikutnya.', 'Normal di bawah 120/80 mmHg. Hasilmu sedikit di atasnya. Kurangi garam, cukupkan tidur, dan tetap aktif bergerak.'];
  if (sys < 90 || dia < 60) return ['warn', '! Agak rendah', 'Beri tahu petugas bila pusing atau lemas.', 'Tekanan darah rendah sering normal pada anak muda, tetapi beri tahu petugas jika kamu pusing, lemas, atau hampir pingsan. Cukupkan minum air.'];
  return ['ok', '✓ Normal', 'Pertahankan!', 'Normal di bawah 120/80 mmHg. Pertahankan pola hidup sehatmu.'];
}
function katNadi(n) {
  if (n > 120) return ['bad', '! Sangat cepat', 'Istirahat dan beri tahu petugas.', 'Denyut istirahatmu sangat cepat. Duduk tenang, lalu minta petugas mengukur ulang.'];
  if (n > 100) return ['warn', '! Cepat', 'Istirahat lalu ukur ulang.', 'Nadi istirahat dewasa umumnya 60–100 kali/menit. Kopi, kurang tidur, cemas, atau habis bergerak bisa membuatnya cepat.'];
  if (n < 60) return ['warn', '! Agak lambat', 'Sering normal pada orang terlatih.', 'Nadi di bawah 60 bisa normal pada orang yang rutin berolahraga. Beri tahu petugas bila kamu pusing atau lemas.'];
  return ['ok', '✓ Normal', 'Jantung istirahatmu tenang.', 'Nadi istirahat dewasa umumnya 60–100 kali/menit. Olahraga teratur biasanya membuatnya makin efisien.'];
}
function umurPada(lahir, pada) {
  if (!lahir) return null; const a = keTanggal(lahir), b = keTanggal(pada || isoLokal());
  let u = b.getFullYear() - a.getFullYear(); if (b.getMonth() < a.getMonth() || (b.getMonth() === a.getMonth() && b.getDate() < a.getDate())) u--; return u;
}
function katIMT(v, umur) {
  if (umur !== null && umur !== undefined && umur < 18) return ['info', 'i Pakai IMT/U', 'Usia di bawah 18: IMT dibaca dengan grafik menurut umur.', 'Untuk usia di bawah 18 tahun, IMT dinilai dengan grafik IMT menurut umur dan jenis kelamin (IMT/U, standar WHO yang dipakai Kemenkes), bukan dengan batas dewasa. Minta petugas atau tenaga kesehatan membacakannya.'];
  const det = 'IMT = berat (kg) ÷ tinggi² (m). Rentang sehat ' + RENTANG_IMT + '. IMT tidak membedakan otot dan lemak, jadi baca bersama lingkar pinggang.';
  if (KEMENKES) {
    if (v < 17) return ['warn', '! Sangat kurus', 'Konsultasikan pola makanmu.', det];
    if (v < 18.5) return ['warn', '! Kurus', 'Perbaiki asupan gizi.', det];
    if (v <= 25) return ['ok', '✓ Normal', 'Berat badanmu ideal.', det];
    if (v <= 27) return ['warn', '! Gemuk', 'Atur makan & tambah gerak.', det];
    return ['warn', '! Obesitas', 'Atur makan & tambah gerak bertahap.', det];
  }
  if (v < 18.5) return ['warn', '! Kurang', 'Perbaiki asupan gizi.', det];
  if (v < 23) return ['ok', '✓ Normal', 'Berat badanmu ideal.', det];
  if (v < 25) return ['warn', '! Berlebih', 'Atur makan & tambah gerak.', det];
  return ['warn', '! Obesitas', 'Atur makan & tambah gerak bertahap.', det];
}
function katLP(v, jk, umur) {
  if (umur !== null && umur !== undefined && umur < 16) return ['info', 'i Pakai persentil', 'Usia di bawah 16: dibaca dengan tabel persentil.', 'Untuk usia di bawah 16 tahun, lingkar pinggang dibandingkan dengan tabel persentil menurut umur, bukan batas dewasa. Tanyakan pada petugas.'];
  const batas = jk === 'P' ? 80 : 90;
  const det = 'Lingkar pinggang menggambarkan lemak perut. Batas sehat orang Asia: pria < 90 cm, wanita < 80 cm.';
  return v >= batas ? ['warn', '! Di atas batas', 'Kurangi gula & tambah gerak.', det] : ['ok', '✓ Normal', 'Batas sehat ' + (jk === 'P' ? 'wanita' : 'pria') + ' < ' + batas + ' cm', det];
}
// Ukuran manset tensi menurut lingkar lengan atas (AHA 2019). Manset yang terlalu kecil membuat tensi terbaca lebih tinggi dari sebenarnya.
function manset(ll) {
  if (!ll) return null; const v = Number(ll);
  if (v < 22) return { nama: 'manset anak / dewasa sangat kecil', rentang: '< 22 cm' };
  if (v < 27) return { nama: 'manset dewasa kecil (12×22 cm)', rentang: '22–26 cm' };
  if (v < 35) return { nama: 'manset dewasa standar (16×30 cm)', rentang: '27–34 cm' };
  if (v < 45) return { nama: 'manset dewasa besar (16×36 cm)', rentang: '35–44 cm' };
  return { nama: 'manset paha dewasa (16×42 cm)', rentang: '45–52 cm' };
}
// Lingkar lengan atas (LiLA): perempuan < 23,5 cm = risiko KEK (Kemenkes); laki-laki < 23 cm = cadangan energi/otot rendah.
function katLL(v, jk, umur) {
  const m = manset(v), mt = m ? ' Manset tensi yang pas untukmu: ' + m.nama + '.' : '';
  if (umur !== null && umur !== undefined && umur < 15) return ['info', 'i Pakai tabel usia', 'Usia di bawah 15: dibaca menurut tabel usia.', 'Untuk usia di bawah 15 tahun, LiLA dibandingkan dengan tabel menurut umur. Tanyakan pada petugas.' + mt];
  const batas = jk === 'P' ? 23.5 : 23;
  const det = 'Lingkar lengan atas (LiLA) menggambarkan cadangan energi dan otot. ' + (jk === 'P' ? 'Pada perempuan, LiLA di bawah 23,5 cm menandakan risiko Kurang Energi Kronis (KEK).' : 'Pada laki-laki, LiLA di bawah ±23 cm dapat menandakan cadangan energi dan otot yang rendah.') + mt;
  return v < batas ? ['warn', jk === 'P' ? '! Risiko KEK' : '! Rendah', 'Cukupi energi & protein; pantau berat badan.', det] : ['ok', '✓ Normal', 'Batas ' + (jk === 'P' ? '23,5' : '23') + ' cm · ' + (m ? m.nama.replace(/ \(.*\)/, '') : ''), det];
}
function hasilKartu(s, jk, umur) {
  const out = [];
  const td = katTD(s.sistolik, s.diastolik);
  out.push({ id: 'td', label: 'Tekanan darah', html: `<span data-to="${s.sistolik}">${s.sistolik}</span>/<span data-to="${s.diastolik}">${s.diastolik}</span>`, unit: 'mmHg', k: td });
  if (s.nadi) out.push({ id: 'nadi', label: 'Denyut nadi istirahat', html: `<span data-to="${s.nadi}">${s.nadi}</span>`, unit: 'kali/menit', k: katNadi(s.nadi) });
  const imt = imtDari(s);
  if (imt) { const k = katIMT(imt, umur); k[2] = k[2] + ' · BB ' + angka(s.berat_kg, 1) + ' kg, TB ' + angka(s.tinggi_cm, 0) + ' cm'; out.push({ id: 'imt', label: 'Indeks Massa Tubuh (IMT)', html: `<span data-to="${imt.toFixed(1)}" data-dec="1">${angka(imt, 1)}</span>`, unit: 'kg/m²', k }); }
  if (s.lingkar_lengan_cm) out.push({ id: 'll', label: 'Lingkar lengan atas (LiLA)', html: `<span data-to="${Number(s.lingkar_lengan_cm)}" data-dec="1">${angka(s.lingkar_lengan_cm, 1)}</span>`, unit: 'cm', k: katLL(Number(s.lingkar_lengan_cm), jk, umur) });
  if (s.lingkar_pinggang_cm) out.push({ id: 'lp', label: 'Lingkar pinggang', html: `<span data-to="${Number(s.lingkar_pinggang_cm)}">${angka(s.lingkar_pinggang_cm, 0)}</span>`, unit: 'cm', k: katLP(Number(s.lingkar_pinggang_cm), jk, umur) });
  return out;
}
function saran(s, jk, q, umur) {
  const dewasa = umur === null || umur === undefined || umur >= 18;
  const t = [];
  if (s) {
    const td = katTD(s.sistolik, s.diastolik)[0];
    if (td !== 'ok') t.push({ id: 'garam', judul: 'Kurangi garam & makanan asin', isi: 'Maksimal ±1 sendok teh garam sehari. Kurangi mi instan, gorengan, saus, dan camilan kemasan.' });
    const imt = imtDari(s);
    if (dewasa && imt && imt >= BATAS_IMT_LEBIH) t.push({ id: 'gizi', judul: 'Isi piringku', isi: 'Separuh piring sayur & buah, seperempat lauk, seperempat nasi. Kurangi gorengan dan minuman manis.' });
    if ((umur === null || umur === undefined || umur >= 16) && s.lingkar_pinggang_cm && Number(s.lingkar_pinggang_cm) >= (jk === 'P' ? 80 : 90) && !t.some((x) => x.id === 'gizi')) t.push({ id: 'gizi', judul: 'Kurangi lemak perut', isi: 'Kurangi gula dan gorengan, tambah sayur, dan bergerak rutin minimal 30 menit sehari.' });
    if ((umur === null || umur === undefined || umur >= 15) && s.lingkar_lengan_cm && Number(s.lingkar_lengan_cm) < (jk === 'P' ? 23.5 : 23)) t.push({ id: 'energi', judul: 'Cukupi energi & protein', isi: 'Makan 3 kali sehari plus 1–2 camilan bergizi (telur, tempe, kacang, susu, pisang). Jangan lewatkan sarapan, dan tambah latihan kekuatan ringan agar otot terbentuk.' });
  }
  if (q) {
    if (q.tidur_jam !== null && q.tidur_jam !== undefined && Number(q.tidur_jam) < 7) t.push({ id: 'tidur', judul: 'Tidur 7–9 jam', isi: 'Rata-rata tidurmu ' + angka(q.tidur_jam, 1).replace(',0', '') + ' jam. Coba tidur 30 menit lebih awal minggu ini dan jauhkan HP sebelum tidur.' });
    if (q.olahraga_hari !== null && q.olahraga_hari !== undefined && Number(q.olahraga_hari) < 3) t.push({ id: 'gerak', judul: 'Bergerak 150 menit per minggu', isi: 'Misalnya jalan cepat 30 menit, 5 hari seminggu. Naik tangga juga dihitung!' });
    if (Number(q.minuman_manis) >= 2) t.push({ id: 'manis', judul: 'Ganti minuman manis dengan air putih', isi: 'Kamu minum ' + q.minuman_manis + ' minuman manis sehari. Mulai ganti satu per hari dengan air putih.' });
    if (q.merokok_vape) t.push({ id: 'rokok', judul: 'Berhenti merokok/vape', isi: 'Nikotin menaikkan denyut jantung dan tekanan darah. Kamu bisa minta pendampingan berhenti di klinik kampus atau puskesmas.' });
    if (Number(q.duduk_jam) >= 8) t.push({ id: 'duduk', judul: 'Berdiri tiap 1 jam', isi: 'Kamu duduk ' + q.duduk_jam + ' jam sehari. Berdiri dan regangkan badan 2–3 menit setiap jam.' });
  }
  const urutan = ['garam', 'rokok', 'tidur', 'gerak', 'gizi', 'manis', 'duduk'];
  t.sort((x, y) => urutan.indexOf(x.id) - urutan.indexOf(y.id));
  if (!t.length) t.push({ id: 'jaga', judul: 'Pertahankan kebiasaan baikmu', isi: 'Hasilmu baik. Tetap bergerak, tidur cukup, dan ajak teman ikut SSO bulan depan.' });
  return t.slice(0, 5);
}
const STATUS = {
  boleh: { cls: 't-ok', ic: I.ok, judul: 'Boleh ikut olahraga', sub: 'Intensitas sesuai kemampuan · dinilai petugas skrining' },
  ringan: { cls: 't-ok', ic: I.ok, judul: 'Boleh ikut olahraga', sub: 'Intensitas ringan–sedang · dinilai petugas skrining' },
  tunda: { cls: 't-bad', ic: I.stop, judul: 'Tunda olahraga hari ini', sub: 'Ikuti arahan petugas · dinilai petugas skrining' }
};
function saranSistem(sys, dia, nadi, parq) {
  if (sys >= 180 || dia >= 110 || nadi > 120) return ['tunda', 'Tensi/nadi sangat tinggi: sistem menyarankan TUNDA olahraga dan evaluasi petugas.'];
  if (sys >= 140 || dia >= 90 || parq) return ['ringan', 'Ada temuan (tensi ≥140/90 atau PAR-Q+ "ya"): sistem menyarankan intensitas RINGAN setelah dievaluasi petugas.'];
  return ['boleh', 'Tidak ada temuan khusus: sistem menyarankan BOLEH ikut.'];
}

/* =====================================================================
   STATE & ROUTER
   ===================================================================== */
const S = {
  token: store.get('sso_t'), data: null, ayat: [], off: 0, amin: false, open: null, metric: 'td', tips: {}, showPin: false, eduCat: 'Semua',
  admin: null, tab: 'peserta', list: [], cari: '', pilih: '', stat: null, ayatAdmin: [], formTambah: false, formMassal: false, busy: false,
  pins: null, inter: null, galeri: null, galeriAt: 0, slide: 0, lb: null, dokKeg: null, antre: [], fabBuka: false, fabTab: null, fabPilih: null, fabBintang: null, pol: [], ul: [], keg: [], kegPilih: null, absen: [], rekap: [], absMode: 'kegiatan', absBidang: 'Semua', absCari: '', absenSaya: null, kegLihat: null,
  suara: true, sorot: null, aiBuka: false, aiChat: [], aiMode: null, aiSibuk: false, aiHasil: (() => { try { return localStorage.getItem('sso_ai_hasil') === '1'; } catch (e) { return false; } })()
};
let lastAct = Date.now();
['click', 'keydown', 'touchstart'].forEach((e) => document.addEventListener(e, () => { lastAct = Date.now(); }, { passive: true }));
setInterval(() => {
  if (Date.now() - lastAct < CFG.menitIdleLogout * 60000) return;
  if (S.token) { keluarPeserta('Kamu keluar otomatis karena tidak ada aktivitas.'); }
  else if (S.admin) { keluarPetugas('Petugas keluar otomatis karena tidak ada aktivitas.'); }
}, 30000);

app.addEventListener('dragover', (e) => { const d = e.target.closest('#drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
app.addEventListener('dragleave', (e) => { const d = e.target.closest('#drop'); if (d) d.classList.remove('over'); });
app.addEventListener('drop', (e) => { const d = e.target.closest('#drop'); if (!d) return; e.preventDefault(); d.classList.remove('over'); const fs = Array.from(e.dataTransfer.files || []); if (fs.length) tambahKeAntre(fs); });

/* ---------- sinkron PIN otomatis di dashboard petugas (tiap 30 detik) ---------- */
setInterval(async () => {
  if (!S.admin || S.admin.peran === 'pengurus' || S.tab !== 'peserta' || rute() !== 'petugas' || document.visibilityState !== 'visible') return;
  try {
    const v = await api.versiPin(); if (!S.versiPin) { S.versiPin = v; return; } if (v === S.versiPin) return;
    S.versiPin = v;
    const lama = {}; S.list.forEach((p) => { lama[p.id] = p.pin_diubah; });
    S.list = await api.daftarPeserta(S.cari);
    const ganti = S.list.filter((p) => p.pin_oleh === 'peserta' && p.pin_diubah && p.pin_diubah !== lama[p.id] && p.id in lama);
    if (S.pins) { S.pins = await api.daftarPin(); S.pinBaru = {}; ganti.forEach((p) => { S.pinBaru[p.id] = true; }); }
    const sibukKetik = document.activeElement && app.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (!sibukKetik && !S.formTambah && !S.formMassal && $('#tab')) $('#tab').innerHTML = tPeserta();
    if (ganti.length) toast((ganti.length === 1 ? namaDepan(ganti[0].nama_lengkap) : ganti.length + ' peserta') + ' baru saja mengganti PIN.' + (S.pins ? '' : ' Tekan “Tampilkan PIN” untuk melihat.'));
  } catch (e) { /* jaringan putus: coba lagi nanti */ }
}, 30000);

const PESERTA_VIEWS = ['beranda', 'perjalanan', 'kehadiran', 'edukasi', 'kuesioner', 'profil', 'galeri', 'info'];
function rute() { return (location.hash || '#masuk').slice(1) || 'masuk'; }
function ke(h) { if (location.hash === '#' + h) render(); else location.hash = h; }
window.addEventListener('hashchange', () => { window.scrollTo(0, 0); render(); });

async function render(still) {
  const r = rute();
  app.classList.toggle('still', !!still);
  try {
    if (PESERTA_VIEWS.includes(r)) {
      if (!S.token) return ke('masuk');
      if (!S.data) { const d = await api.pesertaData(S.token); if (!d || !d.ok) { S.token = null; store.set('sso_t', null); toast((d && d.pesan) || 'Sesi berakhir.'); return ke('masuk'); } S.data = d; }
      if (r === 'beranda' && (!S.inter || !still)) { try { const it = await api.pesertaInteraksi(S.token); if (it && it.ok) S.inter = it; } catch (e) { /* widget opsional */ } }
      if (r === 'kehadiran' && (!S.absenSaya || !still)) { const a = await api.pesertaAbsensi(S.token); if (!a || !a.ok) { S.token = null; store.set('sso_t', null); toast((a && a.pesan) || 'Sesi berakhir.'); return ke('masuk'); } S.absenSaya = a; }
      if ((r === 'beranda' || r === 'galeri') && (!S.galeri || Date.now() - S.galeriAt > 45 * 60000)) { try { const g = await api.galeriPeserta(S.token); if (g && g.ok) { S.galeri = g.item; S.galeriAt = Date.now(); } } catch (e) { /* galeri opsional */ } }
      if ((r === 'beranda' || r === 'info') && (!S.info || !still)) { try { const g = await api.pesertaPengumuman(S.token); if (g && g.ok) S.info = g.item; } catch (e) { /* pemberitahuan opsional */ } }
      app.innerHTML = ({ beranda: vBeranda, perjalanan: vPerjalanan, kehadiran: vKehadiran, edukasi: vEdukasi, kuesioner: vKuesioner, profil: vProfil, galeri: vGaleri, info: vInfo })[r]();
      mulaiSlide();
      if (!still) { hitungNaik(); ungkap(); ketik(); }
      lengkapiFotoKecil();
      sorotTarget();
      if (r === 'beranda' && !still) setTimeout(cekPopupInfo, 900);
    } else if (r === 'petugas') {
      app.innerHTML = S.admin ? vPetugas() : vPetugasMasuk();
      if (S.admin) muatTab();
    } else {
      if (S.token) return ke('beranda');
      app.innerHTML = vMasuk();
    }
  } catch (e) {
    app.innerHTML = `<div class="wrap"><div class="card"><h2>Ada kendala</h2><p class="muted">${esc(e.message || 'Coba muat ulang halaman.')}</p><button class="btn" data-act="muat-ulang">Coba lagi</button></div></div>`;
  }
}

/* ---------- angka menghitung naik (mikrointeraksi) ---------- */
function hitungNaik() {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const els = $$('[data-to]', app); if (!els.length) return;
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / 900), e = 1 - Math.pow(1 - p, 3);
    els.forEach((el) => { const to = Number(el.dataset.to), d = Number(el.dataset.dec || 0); el.textContent = angka(to * e, d); });
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* =====================================================================
   TAMPILAN PESERTA
   ===================================================================== */
function ayatKini() {
  if (!S.ayat.length) return null;
  const d = new Date(); d.setDate(d.getDate() + S.off);
  const doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
  return { a: S.ayat[((doy % S.ayat.length) + S.ayat.length) % S.ayat.length], d };
}
function kartuAyat(full) {
  const x = ayatKini(); if (!x) return '';
  const hari = x.d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' });
  const label = (S.off === 0 ? 'Ayat hari ini' : S.off === -1 ? 'Ayat kemarin' : 'Ayat') + ' · ' + hari;
  if (!full) return `<div class="warmcard up" style="animation-delay:240ms"><div class="k">${esc(label)}</div><blockquote>“${esc(x.a.teks)}”</blockquote><cite>${esc(x.a.referensi)}</cite></div>`;
  return `<section class="verse up" style="animation-delay:80ms" aria-label="Ayat harian">
    <div class="row between"><div class="k">${esc(label)}</div><div class="row" style="gap:6px">
      <button class="iconbtn" data-act="ayat-prev" aria-label="Ayat hari sebelumnya">${I.left}</button>
      <button class="iconbtn" data-act="ayat-next" aria-label="Ayat hari berikutnya" ${S.off >= 0 ? 'disabled style="opacity:.35"' : ''}>${I.right}</button></div></div>
    <blockquote>“${esc(x.a.teks)}”</blockquote><cite>${esc(x.a.referensi)}</cite>
    <div class="row wrapx" style="gap:8px"><button class="vb" data-act="amin" aria-pressed="${S.amin}">${I.heart(S.amin)} Amin</button>
      <button class="vb" data-act="salin-ayat">${I.share} Salin &amp; bagikan</button></div>
  </section>`;
}
const FOTO_OK = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
function avatar(d, size, kecil) {
  const st = `width:${size}px;height:${size}px;border-radius:50%;flex:none;object-fit:cover;display:block`;
  if (d && d.foto && FOTO_OK.test(d.foto)) return `<img class="ava" src="${d.foto}" alt="${kecil ? '' : 'Foto profil ' + esc(d.nama)}" style="${st}" ${kecil ? 'aria-hidden="true"' : ''}>`;
  if (kecil) return I.user;
  return `<div class="ava" aria-hidden="true" style="${st};background:var(--ok-bg);color:var(--teal-ink);font-weight:800;font-size:${Math.round(size * 0.34)}px;display:flex;align-items:center;justify-content:center">${esc(inisial(d && d.nama))}</div>`;
}
function navPeserta(aktif) {
  const b = (h, ic, t) => `<a class="navb" href="#${h}" ${aktif === h ? 'aria-current="page"' : ''}>${ic}${t}</a>`;
  return `<nav class="bnav" aria-label="Menu peserta"><div>${b('beranda', I.home, 'Beranda')}${b('perjalanan', I.trend, 'Perjalanan')}${b('kehadiran', I.cal, 'Kehadiran')}${b('edukasi', I.book, 'Edukasi')}${b('profil', avatar(S.data, 24, true), 'Profil')}</div></nav>`;
}

function vMasuk() {
  return `<div class="wrap" style="padding-bottom:40px">
  <div class="row up">${LOGO(48)}<div><div style="font-weight:800;font-size:18px">SSO <span style="color:var(--teal-ink)">Health360</span></div><div class="tiny muted">Sukacita Olahraga · PMKP UNDIP</div></div></div>
  <div class="up" style="animation-delay:80ms;display:flex;flex-direction:column;gap:8px;padding-top:6px">
    <h1 style="font-size:30px;text-wrap:balance">Kenali tubuhmu, bergerak dengan sukacita.</h1>
    <p class="muted">Masuk untuk melihat hasil cek kesehatanmu dan saran yang cocok untukmu.</p></div>
  <form class="card up" data-form="masuk" style="animation-delay:160ms" novalidate>
    <div><label class="lbl" for="kode">Kode peserta</label><input id="kode" name="kode" autocomplete="username" autocapitalize="characters" spellcheck="false" placeholder="contoh: SSO-7KQ2M" maxlength="12" required></div>
    <div><label class="lbl" for="pin">PIN (6 angka)</label><div style="position:relative">
      <input id="pin" name="pin" type="${S.showPin ? 'text' : 'password'}" inputmode="numeric" autocomplete="current-password" pattern="[0-9]{6}" maxlength="6" placeholder="••••••" style="padding-right:56px" required>
      <button type="button" class="iconbtn" data-act="lihat-pin" aria-label="${S.showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}" aria-pressed="${S.showPin}" style="position:absolute;right:3px;top:3px">${I.eye}</button></div></div>
    <div id="err" class="err" role="alert" hidden></div>
    <button class="btn block" type="submit">Lihat hasil saya ${I.arrow}</button>
    <p class="small muted">Kode &amp; PIN ada di kartu dari petugas saat registrasi. Lupa? Minta petugas SSO mengatur ulang PIN.</p>
  </form>
  ${kartuAyat(false)}
  <div class="row small muted up" style="align-items:flex-start;animation-delay:320ms">${I.lock}<p>Hasilmu hanya bisa dilihat olehmu. Ini hasil skrining, <b>bukan diagnosis medis</b>. <a href="#petugas">Masuk sebagai petugas</a></p></div>
  </div>`;
}

function vBeranda() {
  const d = S.data, sk = d.skrining || [], last = sk[sk.length - 1];
  let isi = '';
  if (!last) {
    isi = `<div class="card up" style="animation-delay:160ms"><h2>Belum ada hasil cek</h2><p class="muted">Hasilmu akan muncul di sini setelah petugas mencatat pemeriksaan di SSO. Sambil menunggu, isi kuesioner kebiasaan sehat agar sarannya lebih pas.</p><a class="btn" href="#kuesioner">Isi kuesioner (1 menit)</a></div>`;
  } else {
    const st = STATUS[last.status_olahraga] || STATUS.ringan;
    const kartu = hasilKartu(last, d.jk, umurPada(d.tanggal_lahir, last.tanggal));
    const baik = kartu.filter((k) => k.k[0] === 'ok').length, pantau = kartu.filter((k) => k.k[0] === 'warn' || k.k[0] === 'bad').length;
    isi = `<div class="card lift up status" style="animation-delay:160ms;flex-direction:row"><div class="ic ${st.cls}">${st.ic}</div><div><div class="small muted">Status olahraga · ${esc(fmtTgl(last.tanggal))}</div><div style="font-size:17px;font-weight:800;color:${last.status_olahraga === 'tunda' ? 'var(--bad)' : 'var(--ok)'}">${esc(st.judul)}</div><div class="small muted">${esc(st.sub)}</div></div></div>
    ${last.catatan_untuk_peserta ? `<div class="warmcard up" style="animation-delay:200ms"><div class="k">Pesan petugas</div><p>${esc(last.catatan_untuk_peserta)}</p></div>` : ''}
    <div class="row between up" style="animation-delay:220ms"><h2>Hasil cek terakhir</h2><span class="tiny muted">${baik} baik · ${pantau} perlu dipantau</span></div>
    <div style="display:flex;flex-direction:column;gap:10px">${kartu.map((k, i) => `
      <button class="res lift up ${k.k[0] === 'ok' ? '' : k.k[0]}" data-act="buka" data-id="${k.id}" aria-expanded="${S.open === k.id}" style="animation-delay:${260 + i * 70}ms">
        <div class="row" style="width:100%"><div style="flex:1"><div class="small muted" style="font-weight:600">${esc(k.label)}</div><div><span class="v">${k.html}</span> <span class="tiny muted">${esc(k.unit)}</span></div></div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px"><span class="pill t-${k.k[0]}">${esc(k.k[1])}</span>${I.chev}</div></div>
        <div class="small muted">${esc(k.k[2])}</div>
        ${S.open === k.id ? `<div class="det up" style="animation-duration:.3s">${esc(k.k[3])}</div>` : ''}
      </button>`).join('')}</div>
    <div class="row wrapx tiny muted" style="gap:14px"><span><b style="color:var(--ok)">✓ Hijau</b> = baik</span><span><b style="color:var(--warn)">! Kuning</b> = pantau &amp; cek ulang</span><span><b style="color:var(--bad)">Merah</b> = temui petugas</span></div>
    ${zonaLatihan(d)}
    ${!d.tanggal_lahir ? `<a class="pinbanner info up" href="#profil" style="animation-delay:320ms">${I.cal}<span><b>Lengkapi tanggal lahir</b> agar interpretasi hasil & zona latihanmu sesuai usia.</span>${I.right}</a>` : ''}
    ${kartuPdf(d)}`;
  }
  const tips = saran(last, d.jk, d.kuesioner, umurPada(d.tanggal_lahir, last && last.tanggal));
  const dipilih = tips.filter((t) => S.tips[t.id]).length;
  return `<div class="wrap">
  <div class="row between up"><div class="row">${LOGO(40)}<div><h1 style="font-size:22px">${esc(sapaan())}, ${esc(namaDepan(d.nama))}! <span class="lambai" aria-hidden="true">👋</span></h1><div class="tiny muted">${esc(d.nama)} · <span class="kode">${esc(d.kode)}</span></div></div></div>
    <div class="row" style="gap:8px">${tombolBel()}<button class="aibtn" data-act="ai-buka" aria-label="Buka Asisten SSO">${I.spark}</button><a href="#profil" class="avlink" aria-label="Buka profil saya">${avatar(d, 42)}</a></div></div>
  ${d.pin_bawaan ? `<a class="pinbanner up" href="#profil" style="animation-delay:120ms">${I.lock}<span><b>Amankan akunmu:</b> kamu masih memakai PIN dari petugas. Ganti PIN agar hasil kesehatanmu hanya bisa kamu buka.</span>${I.right}</a>` : ''}
  ${slideDok()}
  ${kartuAgen()}
  ${kartuAyat(true)}
  ${isi}
  <div class="card"><div class="row between"><h2>Langkah kecil untukmu</h2>${d.kuesioner ? '<a class="small" href="#kuesioner">Ubah jawaban</a>' : ''}</div>
    ${!d.kuesioner ? '<a class="btn ghost" href="#kuesioner">Isi kuesioner kebiasaan (1 menit) agar saran lebih pas</a>' : ''}
    ${tips.map((t) => `<div class="tip ${S.tips[t.id] ? 'on' : ''}"><div style="flex:1"><h3>${esc(t.judul)}</h3><p class="small muted">${esc(t.isi)}</p></div>
      <button class="check" data-act="tip" data-id="${t.id}" aria-pressed="${!!S.tips[t.id]}" aria-label="Saya coba minggu ini: ${esc(t.judul)}">${I.tick}</button></div>`).join('')}
    <p class="tiny muted">Centang yang ingin kamu coba minggu ini · ${dipilih} dipilih.</p>
    <a class="small" href="#edukasi">Baca materi edukasi lengkap →</a></div>
  <div class="alert">${I.warn}<p>Saat olahraga terasa <b>nyeri dada, sesak berat, pusing, atau jantung berdebar tidak wajar</b>? Berhenti dan segera beri tahu petugas.</p></div>
  <p class="tiny muted" style="text-align:center">Hasil ini skrining, bukan diagnosis. Satu kali ukur belum cukup untuk menyimpulkan hipertensi.</p>
  </div>${widgetFab()}${navPeserta('beranda')}`;
}

function vPerjalanan() {
  const d = S.data, sk = (d.skrining || []).slice(-6);
  const M = {
    td: { label: 'Tensi', judul: 'Tekanan darah atas (sistolik)', unit: 'mmHg', val: (s) => s.sistolik, ref: 120, refL: 'normal < 120', turunBaik: true, dec: 0 },
    nadi: { label: 'Nadi', judul: 'Denyut nadi istirahat', unit: 'kali/menit', val: (s) => s.nadi, ref: 100, refL: 'batas atas 100', turunBaik: true, dec: 0 },
    imt: { label: 'IMT', judul: 'Indeks Massa Tubuh', unit: 'kg/m²', val: (s) => { const v = imtDari(s); return v ? Math.round(v * 10) / 10 : null; }, ref: KEMENKES ? 25 : 22.9, refL: 'batas atas ' + (KEMENKES ? '25' : '22,9'), turunBaik: null, dec: 1 },
    lp: { label: 'Pinggang', judul: 'Lingkar pinggang', unit: 'cm', val: (s) => s.lingkar_pinggang_cm ? Number(s.lingkar_pinggang_cm) : null, ref: d.jk === 'P' ? 80 : 90, refL: 'batas ' + (d.jk === 'P' ? 80 : 90), turunBaik: true, dec: 0 },
    ll: { label: 'LiLA', judul: 'Lingkar lengan atas', unit: 'cm', val: (s) => s.lingkar_lengan_cm ? Number(s.lingkar_lengan_cm) : null, ref: d.jk === 'P' ? 23.5 : 23, refL: 'batas bawah ' + (d.jk === 'P' ? '23,5' : '23'), turunBaik: null, dec: 1 }
  };
  const m = M[S.metric];
  const pts = sk.map((s) => ({ t: s.tanggal, v: m.val(s) })).filter((p) => p.v !== null && p.v !== undefined);
  let grafik = '<p class="muted small">Belum ada data untuk pemeriksaan ini.</p>', judul = '';
  if (pts.length) {
    const vals = pts.map((p) => p.v).concat([m.ref]);
    const lo = Math.min(...vals) * 0.85, hi = Math.max(...vals) * 1.05;
    const pc = (v) => Math.max(4, ((v - lo) / (hi - lo)) * 100);
    grafik = `<div class="chart" role="img" aria-label="${esc(m.judul + ': ' + pts.map((p) => fmtTgl(p.t, { month: 'short' }) + ' ' + angka(p.v, m.dec)).join(', ') + ' ' + m.unit)}" style="grid-template-columns:repeat(${pts.length},minmax(0,1fr))">
      <div class="refl" style="bottom:calc(${pc(m.ref)}% * .82)"></div>
      ${pts.map((p, i) => { const akhir = i === pts.length - 1; const atas = p.v > m.ref; return `<div class="bar"><b style="color:${akhir ? 'var(--teal-ink)' : 'var(--ink)'}">${angka(p.v, m.dec)}</b><i style="height:calc(${pc(p.v)}% * .82);animation-delay:${150 + i * 80}ms;background:${akhir ? 'var(--teal)' : atas ? '#F1C98A' : '#BFD9CF'}"></i></div>`; }).join('')}
    </div><div style="display:grid;grid-template-columns:repeat(${pts.length},minmax(0,1fr));gap:12px;text-align:center" class="tiny muted">${pts.map((p) => `<span>${esc(fmtTgl(p.t, { month: 'short' }))}</span>`).join('')}</div>
    <p class="tiny" style="color:var(--ok);font-weight:700">- - - garis putus-putus: ${esc(m.refL)} ${esc(m.unit)}</p>`;
    if (pts.length > 1) {
      const sel = Math.round((pts[pts.length - 1].v - pts[0].v) * 10) / 10;
      const sejak = fmtTgl(pts[0].t, { month: 'long' });
      judul = sel === 0 ? 'Stabil sejak ' + sejak + '.' : (sel < 0 ? 'Turun ' : 'Naik ') + angka(Math.abs(sel), m.dec) + ' ' + m.unit + ' sejak ' + sejak + (m.turunBaik && sel < 0 ? ' — lanjutkan!' : '.');
    } else judul = 'Ini pemeriksaan pertamamu. Grafik terisi setiap kali kamu ikut SSO.';
  }
  return `<div class="wrap">
  <div class="up"><h1>Perjalanan Sehatku</h1><p class="small muted">${esc(d.nama)} · ${(d.skrining || []).length} kali cek${(d.skrining || []).length ? ' sejak ' + esc(fmtTgl(d.skrining[0].tanggal, { month: 'long', year: 'numeric' })) : ''}</p></div>
  <div class="card up" style="animation-delay:80ms">
    <div class="row wrapx" role="tablist" aria-label="Pilih pemeriksaan" style="gap:6px">${Object.keys(M).map((k) => `<button class="chip" role="tab" data-act="metrik" data-id="${k}" aria-selected="${S.metric === k}">${M[k].label}</button>`).join('')}</div>
    <div><h2>${esc(m.judul)}</h2>${judul ? `<p class="small" style="color:var(--ok);font-weight:700">${esc(judul)}</p>` : ''}</div>
    ${grafik}
  </div>
  <div class="warmcard up" style="animation-delay:160ms"><div class="k">Bergerak bersama</div>
    <blockquote>“Berdua lebih baik dari pada seorang diri … Karena kalau mereka jatuh, yang seorang mengangkat temannya.”</blockquote><cite>Pengkhotbah 4:9–10</cite>
    <button class="btn warm" data-act="ajak" style="align-self:flex-start">Ajak 1 teman ke SSO berikutnya</button></div>
  <div class="verse"><div class="k">Renungan</div>
    <blockquote style="font-size:16px">“… tubuhmu adalah bait Roh Kudus … Karena itu muliakanlah Allah dengan tubuhmu!”</blockquote><cite>1 Korintus 6:19–20</cite>
    <p style="font-size:14px;color:#E4F2EC">Tubuh ini titipan Tuhan. Merawatnya lewat tidur cukup, makan bijak, dan bergerak bukan soal tampil bugar, melainkan cara kita bersyukur dan siap melayani.</p>
    <div style="border-top:1px solid rgba(255,255,255,.25);padding-top:12px"><div class="k">Doa sebelum bergerak</div><p style="font-size:14px;font-style:italic">Tuhan, terima kasih untuk tubuh dan napas hari ini. Jagalah kami saat bergerak, satukan kami dalam sukacita, dan pakailah tubuh kami untuk memuliakan-Mu. Amin.</p></div></div>
  </div>${navPeserta('perjalanan')}`;
}

const EDU = [
  { kat: 'Jantung', judul: 'Cara membaca angka tensi', isi: ['Angka atas (sistolik) adalah tekanan saat jantung memompa; angka bawah (diastolik) saat jantung beristirahat di antara denyut.', 'Normal di bawah 120/80 mmHg. Satu kali ukur belum cukup untuk menyebut hipertensi; perlu pengukuran ulang di hari berbeda.', 'Ukur setelah duduk tenang 5 menit, kaki menapak, lengan setinggi jantung, tidak habis kopi, rokok, atau olahraga.'] },
  { kat: 'Gizi', judul: 'Garam tersembunyi di makanan anak kos', isi: ['WHO menganjurkan garam kurang dari 5 gram sehari — kira-kira 1 sendok teh.', 'Sumber terbesar sering bukan garam dapur, tetapi mi instan (terutama bumbunya), kecap, saus, makanan kemasan, dan gorengan bertepung.', 'Coba: pakai separuh bumbu mi instan, cicipi dulu sebelum menambah garam, perbanyak sayur dan buah.'] },
  { kat: 'Tidur', judul: 'Begadang dan kesehatanmu', isi: ['Orang dewasa muda butuh 7–9 jam tidur per malam.', 'Kurang tidur yang terus-menerus berkaitan dengan tekanan darah lebih tinggi, konsentrasi menurun, dan nafsu makan berlebih.', 'Kebiasaan yang membantu: jam tidur tetap, jauhkan layar 30 menit sebelum tidur, batasi kopi setelah sore.'] },
  { kat: 'Gerak', judul: 'Berapa banyak olahraga yang cukup?', isi: ['WHO menganjurkan 150–300 menit aktivitas sedang per minggu (misalnya jalan cepat), atau 75–150 menit aktivitas berat.', 'Tambah latihan penguatan otot minimal 2 hari seminggu.', 'Kurangi duduk lama: berdiri dan bergerak sebentar setiap jam.'] },
  { kat: 'Cedera', judul: 'Pemanasan, pendinginan, dan tanda bahaya', isi: ['Pemanasan 5–10 menit (jalan, gerakan sendi) mengurangi risiko cedera; pendinginan dan peregangan membantu pemulihan.', 'Cukupkan minum sebelum, selama, dan sesudah olahraga.', 'Berhenti dan beri tahu petugas bila nyeri dada, sesak berat, pusing, pandangan gelap, atau jantung berdebar tidak wajar.'] },
  { kat: 'Rokok & Vape', judul: 'Vape bukan pilihan aman', isi: ['Rokok elektrik umumnya mengandung nikotin yang membuat ketagihan serta menaikkan denyut jantung dan tekanan darah.', 'Uap vape juga membawa zat iritan ke saluran napas.', 'Berhenti lebih mudah dengan pendampingan: tanyakan layanan berhenti merokok di klinik kampus atau puskesmas.'] },
  { kat: 'Stres', judul: 'Saat stres ujian datang', isi: ['Stres wajar, tetapi jika berlarut bisa mengganggu tidur, makan, dan semangat.', 'Yang membantu: bergerak, tidur cukup, bercerita pada teman atau kakak pembina, dan berdoa.', 'Jika perasaan berat terus berlanjut, carilah bantuan layanan konseling kampus.'] }
];
const TINT = { Jantung: ['var(--bad-bg)', 'var(--bad)'], Gizi: ['var(--warm)', 'var(--orange-ink)'], Tidur: ['light-dark(#EAF0FB,#1B2540)', 'light-dark(#2F5FB3,#9DB8F0)'], Gerak: ['var(--ok-bg)', 'var(--ok)'], Cedera: ['var(--ok-bg)', 'var(--ok)'], 'Rokok & Vape': ['var(--soft)', 'var(--muted)'], Stres: ['light-dark(#F1ECFA,#2A2140)', 'light-dark(#5B3FA0,#C3AFF0)'] };
function vEdukasi() {
  const kats = ['Semua'].concat(Array.from(new Set(EDU.map((e) => e.kat))));
  const list = EDU.filter((e) => S.eduCat === 'Semua' || e.kat === S.eduCat);
  return `<div class="wrap">
  <div class="up"><h1>Edukasi Sehat</h1><p class="small muted">Bacaan singkat 1–2 menit · ketuk judul untuk membuka</p></div>
  <button class="aiajak up" data-act="ai-buka" style="animation-delay:60ms"><span class="agava">${I.spark}</span><span><b>Masih bingung?</b> Tanya Asisten SSO, dijawab langsung.</span>${I.right}</button>
  <div class="row wrapx up" style="gap:8px;animation-delay:60ms">${kats.map((k) => `<button class="chip" data-act="edu" data-id="${esc(k)}" aria-pressed="${S.eduCat === k}">${esc(k)}</button>`).join('')}</div>
  ${list.map((e, i) => `<details class="art lift up" style="animation-delay:${100 + i * 50}ms"><summary><span class="tag" style="background:${TINT[e.kat][0]};color:${TINT[e.kat][1]}">${esc(e.kat.split(' ')[0])}</span><span>${esc(e.judul)}</span>${I.chev}</summary>
    <div class="body"><ul>${e.isi.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></details>`).join('')}
  <p class="tiny muted" style="text-align:center">Materi bersifat edukasi umum dan tidak menggantikan konsultasi dengan dokter.</p>
  </div>${navPeserta('edukasi')}`;
}

function kartuPdf(d) {
  return `<div class="card pdfcard up" style="animation-delay:300ms">
    <div class="row" style="align-items:flex-start"><div class="pdfic">${I.pdf}</div><div style="flex:1"><h2 style="font-size:17px">Ringkasan hasil (PDF)</h2>
      <p class="small muted">Berisi hasil, penjelasan singkat, saran pribadi, edukasi, dan ayat. Simpan atau tunjukkan ke dokter bila perlu.</p></div></div>
    <div class="row wrapx" style="gap:8px"><button class="btn sm" data-act="unduh-pdf">${I.pdf} Unduh PDF</button>
      ${d.email ? `<button class="btn sm ghost" data-act="kirim-pdf">${I.mail} Kirim ke ${esc(samarkan(d.email))}</button>` : `<a class="btn sm ghost" href="#profil">${I.mail} Atur email agar dikirim otomatis</a>`}</div>
  </div>`;
}
const samarkan = (e) => { const [u, dm] = String(e || '').split('@'); return u ? (u.length <= 2 ? u[0] : u.slice(0, 2)) + '***@' + dm : ''; };

function vProfil() {
  const d = S.data, sk = d.skrining || [];
  return `<div class="wrap">
  <div class="up"><h1>Profil saya</h1><p class="small muted">Atur foto dan email untuk menerima ringkasan hasil.</p></div>
  <div class="card up profil" style="animation-delay:60ms;align-items:center;text-align:center">
    <div class="avbox">${avatar(d, 112)}
      <label class="avedit" for="fotoIn" title="Ganti foto">${I.cam}<span class="sr">Ganti foto profil</span></label>
      <input id="fotoIn" type="file" accept="image/*" data-input="foto" class="sr"></div>
    <div><div style="font-size:20px;font-weight:800">${esc(d.nama)}</div><div class="small muted"><span class="kode">${esc(d.kode)}</span>${d.bidang ? ' · Bidang ' + esc(d.bidang) : ''} · ${d.jk === 'P' ? 'Perempuan' : 'Laki-laki'}${d.tanggal_lahir ? ' · ' + esc(umurPada(d.tanggal_lahir)) + ' tahun' : ''} · ${sk.length} kali cek</div></div>
    <div class="row wrapx" style="gap:8px;justify-content:center"><label class="btn sm" for="fotoIn">${I.cam} ${d.foto ? 'Ganti foto' : 'Pasang foto'}</label>
      ${d.foto ? '<button class="btn sm ghost" data-act="hapus-foto">Hapus foto</button>' : ''}</div>
    <p class="tiny muted">Foto dipotong persegi &amp; dikecilkan otomatis. <b>Foto profil terlihat oleh semua anggota PMKP</b> di halaman Kehadiran. Hasil kesehatanmu tetap hanya terlihat olehmu dan petugas.</p>
  </div>
  <form class="card up ${!d.tanggal_lahir ? 'sorot' : ''}" data-form="tgl-lahir" id="formTgl" style="animation-delay:75ms" novalidate>
    <div class="row" style="align-items:flex-start"><div class="pdfic">${I.cal}</div><div style="flex:1"><h2 style="font-size:17px">Tanggal lahir</h2>
      <p class="small muted">Dipakai agar interpretasi hasil sesuai usia (mis. IMT di bawah 18 tahun dibaca dengan grafik menurut umur) dan untuk menghitung zona denyut latihanmu. Tidak ditampilkan ke anggota lain.</p></div></div>
    <div class="row wrapx" style="gap:8px;align-items:flex-end"><div style="flex:1;min-width:180px"><label class="lbl" for="tl">Tanggal lahir</label><input id="tl" name="tgl" type="date" min="1946-01-01" max="${isoLokal()}" value="${esc(d.tanggal_lahir || '')}"></div>
      <button class="btn" type="submit">${d.tanggal_lahir ? 'Perbarui' : 'Simpan'}</button></div>
    ${d.tanggal_lahir ? `<p class="tiny" style="color:var(--ok);font-weight:700">✓ ${esc(fmtTgl(d.tanggal_lahir, { day: 'numeric', month: 'long', year: 'numeric' }))} · ${esc(umurPada(d.tanggal_lahir))} tahun</p>` : ''}
    <div id="err" class="err" role="alert" hidden></div>
  </form>
  <form class="card up ${d.pin_bawaan ? 'sorot' : ''}" data-form="ganti-pin" id="gantiPin" style="animation-delay:90ms" novalidate>
    <div class="row" style="align-items:flex-start"><div class="pdfic">${I.lock}</div><div style="flex:1"><h2 style="font-size:17px">Ganti PIN</h2>
      <p class="small muted">${d.pin_bawaan ? 'Kamu masih memakai PIN dari petugas. Ganti dengan PIN pilihanmu sendiri.' : '✓ Kamu sudah memakai PIN pilihanmu sendiri.'}</p></div></div>
    <div class="grid3 pinrow">
      <div><label class="lbl" for="pl">PIN lama</label><input id="pl" name="lama" class="pinin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="6" placeholder="••••••"></div>
      <div><label class="lbl" for="pb">PIN baru</label><input id="pb" name="baru" class="pinin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" placeholder="••••••"></div>
      <div><label class="lbl" for="pu">Ulangi PIN baru</label><input id="pu" name="ulang" class="pinin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" placeholder="••••••"></div>
    </div>
    <label class="row small" style="cursor:pointer"><input type="checkbox" data-input="lihat-pin-baru"> Tampilkan angka</label>
    <p class="tiny" style="background:var(--warm);border-radius:10px;padding:10px 12px;color:var(--ink)">PIN 6 angka, bukan angka sama semua atau berurutan. <b>Jangan pakai PIN ATM atau HP-mu.</b> Petugas SSO tetap bisa melihat PIN ini untuk membantu kalau kamu lupa.</p>
    <div id="err" class="err" role="alert" hidden></div>
    <button class="btn" type="submit">Simpan PIN baru</button>
  </form>
  <form class="card up" data-form="email" id="formEmail" style="animation-delay:120ms" novalidate>
    <div class="row" style="align-items:flex-start"><div class="pdfic">${I.mail}</div><div style="flex:1"><h2 style="font-size:17px">Kirim hasil ke email</h2>
      <p class="small muted">Setiap petugas selesai mencatat hasil cekmu, PDF ringkasannya otomatis dikirim ke email ini.</p></div></div>
    <div><label class="lbl" for="em">Alamat email</label><input id="em" name="email" type="email" inputmode="email" autocomplete="email" maxlength="254" placeholder="nama@gmail.com" value="${esc(d.email || '')}"></div>
    <label class="row small" style="align-items:flex-start;background:var(--soft);border-radius:12px;padding:12px;cursor:pointer"><input type="checkbox" name="setuju" ${d.email ? 'checked' : ''}>
      <span>Saya setuju ringkasan hasil skrining kesehatan saya dikirim ke email ini. Saya bisa menghapus email kapan saja di halaman ini.</span></label>
    <div id="err" class="err" role="alert" hidden></div>
    <div class="row wrapx" style="gap:8px"><button class="btn" type="submit">${d.email ? 'Simpan perubahan' : 'Simpan email'}</button>
      ${d.email ? '<button type="button" class="btn ghost" data-act="hapus-email">Hapus email</button>' : ''}</div>
    ${d.email ? `<p class="tiny" style="color:var(--ok);font-weight:700">✓ Aktif: hasil berikutnya dikirim ke ${esc(d.email)}</p>` : ''}
  </form>
  ${kartuWaProfil(d)}
  ${sk.length ? kartuPdf(d) : ''}
  <button class="btn ghost block up" data-act="keluar" style="animation-delay:200ms">${I.out} Keluar</button>
  <p class="tiny muted" style="text-align:center">Nama, bidang &amp; jenis kelamin diatur oleh petugas. Ada yang salah? Hubungi petugas SSO.</p>
  </div>${navPeserta('profil')}`;
}

function pinLemah(v) { return /^(\d)\1{5}$/.test(v) || '01234567890'.includes(v) || '09876543210'.includes(v); }
const fmtWaktu = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
const STATUS_HADIR = {
  H: { label: 'Hadir', cls: 't-ok' }, S: { label: 'Sakit', cls: 't-warn' }, I: { label: 'Izin', cls: 't-izin' }, A: { label: 'Alpa', cls: 't-bad' }
};
function labelStatus(st, otomatis) { const x = STATUS_HADIR[st] || STATUS_HADIR.A; return `<span class="pill ${x.cls}">${esc(x.label)}${st === 'A' && otomatis ? ' · tanpa keterangan' : ''}</span>`; }
function avatarAnggota(x, size) {
  const st = `width:${size}px;height:${size}px;border-radius:50%;flex:none;object-fit:cover;display:block`;
  if (x && x.foto && FOTO_OK.test(x.foto)) return `<img src="${x.foto}" alt="" style="${st}" loading="lazy">`;
  return `<div aria-hidden="true" style="${st};background:var(--ok-bg);color:var(--teal-ink);font-weight:800;font-size:${Math.round(size * 0.36)}px;display:flex;align-items:center;justify-content:center">${esc(inisial(x && x.nama))}</div>`;
}
function detailKeg(a, k) {
  const cat = {}; (k.catatan || []).forEach((c) => { cat[c.n] = c; });
  return (a.anggota || []).map((x) => { const c = cat[x.n]; return Object.assign({}, x, { status: c ? c.s : 'A', keterangan: c ? c.k : null, otomatis: !c }); });
}
function zonaLatihan(d) {
  const u = umurPada(d.tanggal_lahir); if (u === null || u < 15) return '';
  const max = Math.round(208 - 0.7 * u), lo = Math.round(max * 0.64), hi = Math.round(max * 0.76), hi2 = Math.round(max * 0.9);
  return `<div class="card up zona" style="animation-delay:300ms"><div class="row between"><h2 style="font-size:17px">Zona latihanmu</h2><span class="tiny muted">usia ${esc(u)} th</span></div>
    <div class="zbar" role="img" aria-label="Zona sedang ${lo} sampai ${hi} denyut per menit, zona berat ${hi} sampai ${hi2}"><span class="z1" style="flex:${lo}">istirahat</span><span class="z2" style="flex:${hi - lo}">sedang ${lo}–${hi}</span><span class="z3" style="flex:${hi2 - hi}">berat</span></div>
    <p class="small muted">Saat olahraga sedang di SSO, usahakan denyut nadimu sekitar <b>${lo}–${hi} kali/menit</b> (masih bisa bicara, tapi tidak bisa bernyanyi). Perkiraan denyut maksimal ${max}/menit. Bila ada keluhan, berhenti dan beri tahu petugas.</p></div>`;
}
function vKehadiran() {
  const a = S.absenSaya || {}, me = a.saya || { total: 0, hadir: 0, sakit: 0, izin: 0, alpa: 0 }, ks = a.kegiatan || [];
  if (!ks.some((k) => k.no === S.kegLihat)) S.kegLihat = ks.length ? ks[ks.length - 1].no : null;
  const mode = S.hadirMode || 'sso';
  const pct = me.total ? Math.round((me.hadir / me.total) * 100) : 0;
  const pesan = !me.total ? 'Belum ada kegiatan yang tercatat. Sampai jumpa di SSO pertama!' : pct >= 80 ? 'Luar biasa! Terima kasih sudah setia hadir.' : pct >= 50 ? 'Sudah baik. Yuk tambah lagi kehadiranmu bulan depan!' : 'Kami rindu kamu di SSO. Yuk hadir di kegiatan berikutnya!';
  let isi = '';
  if (!ks.length) isi = '<div class="card up"><p class="muted">Belum ada SSO yang berlangsung. Daftar hadir akan muncul setelah SSO pertama.</p></div>';
  else if (mode === 'rekap') {
    const per = ks.map((k) => { const m = {}; detailKeg(a, k).forEach((x) => { m[x.n] = x; }); return m; });
    const rows = (a.anggota || []).map((x) => { const st = per.map((m) => m[x.n]); return { x, st, h: st.filter((y) => y.status === 'H').length }; });
    isi = `<div class="card up" style="animation-delay:160ms;padding-inline:0">
      <div style="padding-inline:18px"><h2>Rekap semua SSO</h2><p class="tiny muted">Geser ke samping untuk melihat semua SSO. Ketuk kotak untuk membaca keterangan.</p></div>
      <div class="matriks" tabindex="0" role="region" aria-label="Tabel kehadiran semua anggota"><table><thead><tr><th class="lekat">Anggota</th>${ks.map((k) => `<th class="num"><div>SSO ${esc(k.no)}</div><div class="tiny muted" style="font-weight:600">${esc(fmtTgl(k.tanggal, { day: 'numeric', month: 'short' }))}</div></th>`).join('')}<th class="num">Hadir</th></tr></thead>
      <tbody>${rows.map((r) => `<tr class="${r.x.saya ? 'saya' : ''}"><th class="lekat" scope="row"><div class="row" style="gap:8px">${avatarAnggota(r.x, 30)}<div style="min-width:0"><div class="nm">${esc(r.x.nama)}</div><div class="tiny muted">${esc(r.x.bidang || '–')}</div></div></div></th>
        ${r.st.map((y, i) => `<td class="num"><button class="sel s-${y.status}" data-act="sel-ket" data-n="${esc(r.x.n)}" data-i="${i}" title="${esc(STATUS_HADIR[y.status].label + (y.keterangan ? ': ' + y.keterangan : y.otomatis ? ' (tanpa keterangan)' : ''))}" aria-label="${esc(r.x.nama + ', SSO ' + ks[i].no + ': ' + STATUS_HADIR[y.status].label + (y.keterangan ? ', ' + y.keterangan : ''))}">${y.status}${y.keterangan ? '<i></i>' : ''}</button></td>`).join('')}
        <td class="num"><b>${esc(r.h)}</b>/${esc(ks.length)}</td></tr>`).join('')}</tbody></table></div>
      <div class="row wrapx tiny muted" style="gap:10px;padding-inline:18px"><span><b class="sel s-H mini">H</b> Hadir</span><span><b class="sel s-S mini">S</b> Sakit</span><span><b class="sel s-I mini">I</b> Izin</span><span><b class="sel s-A mini">A</b> Alpa</span><span>• titik = ada keterangan</span></div>
    </div>`;
  } else {
    const k = ks.find((x) => x.no === S.kegLihat);
    const daftar = detailKeg(a, k);
    const hadir = daftar.filter((x) => x.status === 'H'), tdk = daftar.filter((x) => x.status !== 'H');
    const urut = { S: 0, I: 1, A: 2 }; tdk.sort((x, y) => urut[x.status] - urut[y.status] || x.nama.localeCompare(y.nama));
    const pk = daftar.length ? Math.round((hadir.length / daftar.length) * 100) : 0;
    const orang = (x) => `<li class="orang ${x.saya ? 'saya' : ''}">${avatarAnggota(x, 40)}<div style="flex:1;min-width:0"><b>${esc(x.nama)}</b>${x.saya ? ' <span class="pill t-ok">Kamu</span>' : ''}<div class="tiny muted">${esc(x.bidang || 'Bidang belum diisi')}</div>
      ${x.status !== 'H' ? `<div class="ketx">${x.keterangan ? 'Keterangan: ' + esc(x.keterangan) : 'Tidak ada keterangan'}</div>` : ''}</div>${x.status === 'H' ? '' : labelStatus(x.status, x.otomatis)}</li>`;
    const bubble = (x) => `<div class="bub ${x.saya ? 'saya' : ''}">${avatarAnggota(x, 54)}<span>${esc(namaDepan(x.nama))}</span></div>`;
    const animasi = hadir.length > 4;
    isi = `<div class="ssochips up" style="animation-delay:150ms" role="tablist" aria-label="Pilih SSO">${ks.map((x) => `<button class="chip" data-act="keg-lihat" data-id="${esc(x.no)}" aria-pressed="${x.no === S.kegLihat}"><b>SSO ${esc(x.no)}</b> <span class="tiny">${esc(fmtTgl(x.tanggal, { day: 'numeric', month: 'short' }))}</span></button>`).join('')}</div>
    <div class="card up" style="animation-delay:180ms">
      <div class="row between wrapx"><div><div class="tiny muted" style="font-weight:700">SSO ${esc(k.no)} dari ${esc(ks.length)}</div><h2>${esc(k.nama)}</h2><div class="small muted">${esc(fmtTgl(k.tanggal, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</div></div><span class="pill ${pk >= 50 ? 't-ok' : 't-warn'}">${pk}% hadir · ${hadir.length}/${daftar.length}</span></div>
      <div class="prog" aria-hidden="true"><i style="width:${pk}%"></i></div>
      ${hadir.length ? `<div class="jalan ${animasi ? 'gerak' : ''}" aria-label="Foto anggota yang hadir"><div class="trek" style="--dur:${Math.max(12, hadir.length * 2.4)}s">${hadir.map(bubble).join('')}${animasi ? `<div class="dup" aria-hidden="true">${hadir.map(bubble).join('')}</div>` : ''}</div></div>` : ''}
      <h3 class="lbl" style="margin-top:4px">Hadir · ${hadir.length} orang</h3>
      ${hadir.length ? `<ul class="daftar">${hadir.map(orang).join('')}</ul>` : '<p class="small muted">Belum ada yang tercatat hadir.</p>'}
      <h3 class="lbl" style="margin-top:4px">Tidak hadir · ${tdk.length} orang</h3>
      ${tdk.length ? `<ul class="daftar">${tdk.map(orang).join('')}</ul>` : '<p class="small" style="color:var(--ok);font-weight:700">Semua hadir. Puji Tuhan!</p>'}
      <p class="tiny muted">Tanpa keterangan dari petugas = otomatis Alpa. Ada yang keliru? Sampaikan ke petugas SSO.</p>
    </div>`;
  }
  return `<div class="wrap">
  <div class="up"><h1>Kehadiran SSO</h1><p class="small muted">Daftar hadir terbuka untuk semua anggota PMKP, supaya kita saling mengingatkan dan saling menguatkan.</p></div>
  <div class="card up hadirku" style="animation-delay:60ms">
    <div class="row between"><div><div class="small muted">Kehadiranku</div><div style="font-size:28px;font-weight:800;letter-spacing:-.5px"><span data-to="${me.hadir}">${me.hadir}</span><span class="muted" style="font-size:18px"> / ${esc(me.total)} SSO</span></div></div>
      <div class="cincin" style="--p:${pct}"><span>${pct}%</span></div></div>
    <div class="row wrapx" style="gap:6px"><span class="pill t-ok">Hadir ${esc(me.hadir)}</span><span class="pill t-warn">Sakit ${esc(me.sakit)}</span><span class="pill t-izin">Izin ${esc(me.izin)}</span><span class="pill t-bad">Alpa ${esc(me.alpa)}</span></div>
    <p class="small" style="font-weight:600">${esc(pesan)}</p>
  </div>
  ${a.berikutnya ? `<div class="warmcard up" style="animation-delay:120ms"><div class="k">Kegiatan berikutnya</div><p style="font-weight:800;font-size:16px">${esc(a.berikutnya.nama)}</p><p class="small">${esc(fmtTgl(a.berikutnya.tanggal, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}. Catat di kalendermu, ya!</p></div>` : ''}
  ${ks.length ? `<div class="tabs up" style="animation-delay:140ms"><button class="chip" data-act="hadir-mode" data-id="sso" aria-pressed="${mode === 'sso'}">Per SSO</button><button class="chip" data-act="hadir-mode" data-id="rekap" aria-pressed="${mode === 'rekap'}">Rekap semua SSO</button></div>` : ''}
  ${isi}
  <div class="verse up" style="animation-delay:220ms"><div class="k">Bertumbuh bersama</div><blockquote>“Dan marilah kita saling memperhatikan supaya kita saling mendorong dalam kasih dan dalam pekerjaan baik. Janganlah kita menjauhkan diri dari pertemuan-pertemuan ibadah kita …”</blockquote><cite>Ibrani 10:24–25</cite>
    <button class="vb" data-act="ajak" style="align-self:flex-start">${I.share} Ajak teman yang belum hadir</button></div>
  </div>${navPeserta('kehadiran')}`;
}

/* ---------- dokumentasi: slide otomatis, galeri, lightbox, unduh ---------- */
const ukuranTeks = (b) => b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const namaJpg = (n) => String(n).replace(/\.[^.]*$/, '') + '.jpg';
const unduhUrl = (x, jpg) => { const u = jpg ? x.jpg : x.asli; return u + (u.includes('?') ? '&' : '?') + 'download=' + encodeURIComponent(jpg ? namaJpg(x.nama_file) : x.nama_file); };
const ekstensi = (x) => ((String(x.nama_file).match(/\.([a-z0-9]{2,5})$/i) || [])[1] || '').toUpperCase();
const ketSSO = (x) => 'SSO ' + (x.kegiatan.no || '–') + ' · ' + x.kegiatan.nama + (x.kegiatan.tanggal ? ' · ' + fmtTgl(x.kegiatan.tanggal, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
function slideDok() {
  const g = (S.galeri || []).slice(0, 12); if (!g.length) return '';
  if (S.slide >= g.length) S.slide = 0;
  return `<section class="slider up" style="animation-delay:100ms" aria-roledescription="carousel" aria-label="Dokumentasi kegiatan SSO">
    <div class="sltrack" id="sltrack">${g.map((x, i) => `<button class="sl" data-act="lb-buka" data-id="${esc(x.id)}" aria-roledescription="slide" aria-label="${esc((i + 1) + ' dari ' + g.length + ': ' + ketSSO(x) + (x.keterangan ? '. ' + x.keterangan : ''))}">
      <img src="${esc(x.pratinjau)}" alt="" ${i > 1 ? 'loading="lazy"' : ''}>${x.jenis === 'video' && !x.asli.startsWith('data:') ? `<video class="slvid" data-src="${esc(x.asli)}" poster="${esc(x.pratinjau)}" playsinline preload="none" aria-hidden="true" tabindex="-1"></video>` : ''}${x.jenis === 'video' ? `<span class="slplay">${I.play}</span>` : ''}
      <span class="slcap"><b>${esc('SSO ' + (x.kegiatan.no || '–') + ' · ' + x.kegiatan.nama)}</b>${x.keterangan ? `<span>${esc(x.keterangan)}</span>` : ''}</span></button>`).join('')}</div>
    <div class="slhead"><span>${I.img} Dokumentasi SSO</span><a href="#galeri">Lihat semua (${esc((S.galeri || []).length)}) →</a></div>
    <button class="slsuara" data-act="sl-suara" hidden></button>
    ${g.length > 1 ? `<button class="slnav kiri" data-act="sl-geser" data-id="-1" aria-label="Sebelumnya">${I.kiri}</button><button class="slnav kanan" data-act="sl-geser" data-id="1" aria-label="Berikutnya">${I.kanan}</button>
    <div class="sldots" role="tablist">${g.map((x, i) => `<button class="dot ${i === S.slide ? 'on' : ''}" data-act="sl-ke" data-id="${i}" aria-label="Slide ${i + 1}"></button>`).join('')}</div>` : ''}
  </section>`;
}
let slideTimer = null, slideJeda = false;
const DIAM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function keSlide(i, halus = true) {
  const t = $('#sltrack', app); if (!t) return; const n = t.children.length; if (!n) return;
  S.slide = (i + n) % n; t.scrollTo({ left: t.children[S.slide].offsetLeft - t.offsetLeft, behavior: halus && !DIAM() ? 'smooth' : 'auto' });
  $$('.sldots .dot', app).forEach((d, j) => d.classList.toggle('on', j === S.slide));
  putarSlide();
}
function jadwalSlide(ms) {
  clearTimeout(slideTimer); const t = $('#sltrack', app); if (!t || t.children.length < 2 || DIAM()) return;
  slideTimer = setTimeout(function cek() {
    if (!document.body.contains(t)) return;
    if (slideJeda || document.visibilityState !== 'visible' || S.lb || S.aiBuka) { slideTimer = setTimeout(cek, 1500); return; }
    keSlide(S.slide + 1);
  }, ms);
}
const vidAktif = () => { const t = $('#sltrack', app); const sl = t && t.children[S.slide]; return sl ? sl.querySelector('.slvid') : null; };
function gambarSuara(v) {
  const b = $('.slsuara', app); if (!b) return; b.hidden = !v; if (!v) return;
  const on = !v.muted; b.innerHTML = I.suara(on) + '<span>' + (on ? 'Suara aktif' : 'Ketuk untuk suara') + '</span>';
  b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Matikan suara video' : 'Nyalakan suara video'); b.classList.toggle('ajak', !on);
}
// Video di slide diputar otomatis (dengan suara bila browser mengizinkan); slide berikutnya menunggu video selesai.
function putarSlide() {
  const t = $('#sltrack', app); if (!t) return;
  const idx = S.slide, sl = t.children[idx];
  $$('.slvid', t).forEach((v) => { if (!sl || !sl.contains(v)) { v.pause(); v.closest('.sl').classList.remove('main'); } });
  const v = sl && sl.querySelector('.slvid');
  if (!v || DIAM() || S.lb || S.aiBuka) { gambarSuara(DIAM() ? null : v); if (!v) jadwalSlide(4500); return; }
  clearTimeout(slideTimer);
  if (!v.getAttribute('src')) { v.src = v.dataset.src; v.preload = 'auto'; }
  v.muted = !S.suara; v.loop = t.children.length < 2;
  const lanjut = () => { if (S.slide === idx && document.body.contains(v)) keSlide(idx + 1); };
  v.onended = () => { v.currentTime = 0; lanjut(); };
  v.onerror = () => { sl.classList.remove('main'); jadwalSlide(3000); };
  v.ontimeupdate = () => { if (!v.loop && v.currentTime > 90) { v.pause(); lanjut(); } };
  v.onplaying = () => sl.classList.add('main');
  v.onvolumechange = () => gambarSuara(v);
  const p = v.play();
  if (p && p.catch) p.catch((e) => {
    if (e && e.name === 'NotAllowedError' && !v.muted) { v.muted = true; gambarSuara(v); v.play().catch(() => jadwalSlide(4500)); }
    else if (!e || e.name !== 'AbortError') jadwalSlide(4500);
  });
  gambarSuara(v);
}
document.addEventListener('visibilitychange', () => { const v = vidAktif(); if (!v || !v.getAttribute('src')) return; if (document.hidden) v.pause(); else if (!S.lb && !S.aiBuka) v.play().catch(() => {}); });
function mulaiSlide() {
  clearTimeout(slideTimer); const t = $('#sltrack', app); if (!t) return;
  const box = t.parentElement;
  ['pointerenter', 'focusin', 'touchstart'].forEach((ev) => box.addEventListener(ev, () => { slideJeda = true; }, { passive: true }));
  ['pointerleave', 'focusout', 'touchend'].forEach((ev) => box.addEventListener(ev, () => { setTimeout(() => { slideJeda = false; }, ev === 'touchend' ? 4000 : 0); }, { passive: true }));
  let tunda; t.addEventListener('scroll', () => { clearTimeout(tunda); tunda = setTimeout(() => { const i = Math.round(t.scrollLeft / t.clientWidth); if (i !== S.slide) { S.slide = i; $$('.sldots .dot', app).forEach((d, j) => d.classList.toggle('on', j === i)); putarSlide(); } }, 120); }, { passive: true });
  keSlide(S.slide, false);
}
function vGaleri() {
  const g = S.galeri || [], grup = [];
  g.forEach((x) => { let gr = grup.find((y) => y.k.id === x.kegiatan.id); if (!gr) { gr = { k: x.kegiatan, item: [] }; grup.push(gr); } gr.item.push(x); });
  return `<div class="wrap">
  <div class="up"><a class="small" href="#beranda">← Beranda</a><h1>Dokumentasi SSO</h1><p class="small muted">Foto &amp; video setiap SSO. Ketuk untuk melihat besar dan mengunduh file asli (tidak pecah).</p></div>
  ${grup.length ? grup.map((gr, gi) => { const tot = gr.item.reduce((a, x) => a + Number(x.ukuran || 0), 0), nf = gr.item.filter((x) => x.jenis === 'foto').length, nv = gr.item.length - nf;
    return `<section class="card up" style="animation-delay:${60 + gi * 60}ms">
      <div class="row between wrapx"><div><div class="tiny muted" style="font-weight:700">SSO ${esc(gr.k.no || '–')}</div><h2>${esc(gr.k.nama)}</h2><div class="small muted">${gr.k.tanggal ? esc(fmtTgl(gr.k.tanggal, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + ' · ' : ''}${nf} foto${nv ? ', ' + nv + ' video' : ''}</div></div>
        <button class="btn sm ghost" data-act="zip" data-id="${esc(gr.k.id)}">${I.dl} Unduh semua · ${esc(ukuranTeks(tot))}</button></div>
      <div class="grid-dok">${gr.item.map((x) => `<button class="gd" data-act="lb-buka" data-id="${esc(x.id)}" aria-label="${esc((x.jenis === 'video' ? 'Video' : 'Foto') + (x.keterangan ? ': ' + x.keterangan : ''))}"><img src="${esc(x.pratinjau)}" alt="" loading="lazy">${x.jenis === 'video' ? `<span class="slplay kecil">${I.play}</span>` : ''}</button>`).join('')}</div>
    </section>`; }).join('') : '<div class="card up"><p class="muted">Belum ada dokumentasi. Foto &amp; video SSO akan muncul di sini setelah diunggah petugas.</p></div>'}
  </div>${navPeserta('beranda')}`;
}
function lightbox() {
  const g = S.galeri || [], i = g.findIndex((x) => x.id === S.lb); if (i < 0) { S.lb = null; return; }
  const x = g[i]; let el = $('#lb'); if (!el) { el = document.createElement('div'); el.id = 'lb'; document.body.appendChild(el); }
  el.className = 'lb'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Dokumentasi ' + ketSSO(x));
  el.innerHTML = `<div class="lbtop"><span class="small">${i + 1} / ${g.length}</span><button class="iconbtn" data-act="lb-tutup" aria-label="Tutup">${I.x}</button></div>
    <div class="lbmedia">${x.jenis === 'video' && !x.asli.startsWith('data:') ? `<video src="${esc(x.asli)}" poster="${esc(x.pratinjau)}" controls playsinline preload="auto"></video>` : `<img src="${esc(x.pratinjau)}" data-asli="${esc(x.jpg || x.asli)}" alt="${esc(x.keterangan || ketSSO(x))}">`}
      ${g.length > 1 ? `<button class="lbnav kiri" data-act="lb-geser" data-id="-1" aria-label="Sebelumnya">${I.kiri}</button><button class="lbnav kanan" data-act="lb-geser" data-id="1" aria-label="Berikutnya">${I.kanan}</button>` : ''}</div>
    <div class="lbcap"><b>${esc(ketSSO(x))}</b>${x.keterangan ? `<p>${esc(x.keterangan)}</p>` : ''}
      <div class="row wrapx" style="gap:8px">${x.jpg ? `<a class="btn sm" href="${esc(unduhUrl(x, true))}" rel="noopener">${I.dl} Unduh foto (JPG) · ${esc(ukuranTeks(x.ukuran_jpg || x.ukuran))}</a><a class="btn sm ghost" href="${esc(unduhUrl(x))}" rel="noopener">File asli ${esc(ekstensi(x) || 'HEIC')} · ${esc(ukuranTeks(x.ukuran))}</a>` : `<a class="btn sm" href="${esc(unduhUrl(x))}" ${S.demo || x.asli.startsWith('data:') ? 'data-act="lb-demo"' : ''} rel="noopener">${I.dl} Unduh ${x.jenis === 'video' ? 'video' : 'foto'} asli · ${esc(ukuranTeks(x.ukuran))}</a>`}<button class="btn sm ghost" data-act="zip" data-id="${esc(x.kegiatan.id)}">Unduh semua SSO ${esc(x.kegiatan.no || '')}</button></div></div>`;
  const im = el.querySelector('img[data-asli]'); if (im) { const a = new Image(); a.onload = () => { if (im.isConnected) im.src = a.src; }; a.src = im.dataset.asli; }
  $$('.slvid', app).forEach((v) => v.pause());
  const lv = el.querySelector('video'); if (lv) { lv.muted = !S.suara; lv.onvolumechange = () => { S.suara = !lv.muted; }; const p = lv.play(); if (p && p.catch) p.catch(() => { lv.muted = true; lv.play().catch(() => {}); }); }
  let x0 = null; el.ontouchstart = (e) => { x0 = e.touches[0].clientX; }; el.ontouchend = (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) { S.lb = g[(i + (dx < 0 ? 1 : -1) + g.length) % g.length].id; lightbox(); } x0 = null; };
  document.body.style.overflow = 'hidden'; const b = el.querySelector('[data-act=lb-tutup]'); if (b) b.focus();
}
function tutupLightbox() { const el = $('#lb'); const ada = !!el; if (el) el.remove(); S.lb = null; document.body.style.overflow = ''; if (ada) putarSlide(); }
let JSZipMuat = null;
function muatJSZip() {
  if (window.JSZip) return Promise.resolve(window.JSZip);
  if (!JSZipMuat) JSZipMuat = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'; sc.integrity = 'sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG'; sc.crossOrigin = 'anonymous'; sc.onload = () => res(window.JSZip); sc.onerror = () => { JSZipMuat = null; rej(new Error('Gagal memuat pembuat ZIP. Periksa internet.')); }; document.head.appendChild(sc); });
  return JSZipMuat;
}
async function unduhZip(kid, el) {
  const g = (S.galeri || []).filter((x) => String(x.kegiatan.id) === String(kid)); if (!g.length) return;
  if (g[0].asli.startsWith('data:')) return toast('Mode demo: unduhan asli tersedia di versi online.');
  const tot = g.reduce((a, x) => a + Number(x.ukuran || 0) + Number(x.jpg ? x.ukuran_jpg || 0 : 0), 0);
  if (tot > 400 * 1048576) return toast('Total ' + ukuranTeks(tot) + ' terlalu besar untuk satu ZIP. Unduh per file dari tampilan besar, ya.');
  const asal = el ? el.innerHTML : ''; if (el) el.disabled = true;
  try {
    const JSZip = await muatJSZip(); const zip = new JSZip(); const nama = new Set(); let selesai = 0;
    const berkas = g.flatMap((x) => [{ u: x.asli, n: x.nama_file }].concat(x.jpg ? [{ u: x.jpg, n: namaJpg(x.nama_file) }] : []));
    for (const b of berkas) {
      if (el) el.textContent = 'Mengunduh ' + (selesai + 1) + '/' + berkas.length + '…';
      const r = await fetch(b.u); if (!r.ok) throw new Error('Gagal mengambil ' + b.n + '. Coba muat ulang halaman.');
      let n = b.n, c = 2; while (nama.has(n)) { n = b.n.replace(/(\.[^.]*)?$/, '-' + c++ + '$1'); } nama.add(n);
      zip.file(n, await r.blob(), { binary: true }); selesai++;
    }
    if (el) el.textContent = 'Menyusun ZIP…';
    const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
    const k = g[0].kegiatan; await unduhBlob(blob, ('Dokumentasi SSO ' + (k.no || '') + ' ' + k.nama).replace(/[^\p{L}\p{N} ._-]/gu, '').trim() + '.zip');
    toast(selesai + ' file asli diunduh dalam satu ZIP.'); konfeti(el);
  } catch (e) { toast(e.message); } finally { if (el) { el.disabled = false; el.innerHTML = asal; } }
}

/* ---------- widget melayang: vote jadwal & nilai SSO ---------- */
const BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const namaBulan = (b) => { const d = keTanggal(b); return BULAN_ID[d.getMonth()] + ' ' + d.getFullYear(); };
function rentangMinggu(bulan, m) {
  const d = keTanggal(bulan), akhir = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const a = (m - 1) * 7 + 1, b = m === 4 ? akhir : m * 7; const bl = BULAN_ID[d.getMonth()].slice(0, 3);
  return { a, b, teks: a + '–' + b + ' ' + bl, mulai: isoLokal(new Date(d.getFullYear(), d.getMonth(), a)), selesai: isoLokal(new Date(d.getFullYear(), d.getMonth(), b)) };
}
const LABEL_BINTANG = ['', 'Kecewa', 'Kurang', 'Cukup', 'Puas', 'Sangat puas'];
function widgetFab() {
  const it = S.inter; if (!it || (!it.polling && !it.kegiatan)) return '';
  const perluVote = it.polling && !it.polling.pilihan_saya, perluNilai = it.kegiatan && !it.kegiatan.bintang_saya;
  if (!S.fabTab || (S.fabTab === 'vote' && !it.polling) || (S.fabTab === 'nilai' && !it.kegiatan)) S.fabTab = it.polling ? (perluVote || !perluNilai ? 'vote' : 'nilai') : 'nilai';
  if (!S.fabBuka) return `<div id="fab" class="fabwrap"><button class="fab ${perluVote || perluNilai ? 'denyut' : ''}" data-act="fab" aria-expanded="false" aria-label="Buka vote jadwal dan penilaian SSO">${I.vote}<span>${perluVote ? 'Vote jadwal' : perluNilai ? 'Nilai SSO' : 'Vote & Nilai'}</span>${perluVote || perluNilai ? '<i class="titik" aria-hidden="true"></i>' : ''}</button></div>`;
  const tabs = [it.polling ? ['vote', 'Vote jadwal', perluVote] : null, it.kegiatan ? ['nilai', 'Nilai SSO', perluNilai] : null].filter(Boolean);
  let isi = '';
  if (S.fabTab === 'vote') {
    const P = it.polling, pil = S.fabPilih || P.pilihan_saya, tot = P.total || 0, mx = Math.max(...P.jumlah);
    isi = `<p class="fq">SSO <b>${esc(namaBulan(P.bulan))}</b> enaknya diadakan minggu ke berapa?</p>
      <div class="opsi" role="radiogroup" aria-label="Pilih minggu">${[1, 2, 3, 4].map((m) => { const r = rentangMinggu(P.bulan, m), n = P.jumlah[m - 1], pc = tot ? Math.round((n / tot) * 100) : 0;
        return `<button class="op ${pil === m ? 'on' : ''}" role="radio" aria-checked="${pil === m}" data-act="fab-minggu" data-id="${m}"><i style="width:${pc}%"></i><span class="ol"><b>Minggu ke-${m}</b> <small>${esc(r.teks)}</small></span><span class="on2">${P.pilihan_saya ? pc + '%' : ''}${P.pilihan_saya && n === mx && n ? ' ★' : ''}</span></button>`; }).join('')}</div>
      <p class="tiny muted">${tot} anggota sudah memilih${P.pilihan_saya ? '' : ' · hasil terlihat setelah kamu memilih'}.</p>
      <label class="lbl" for="fk">Komentar <span class="tiny muted">(opsional · hanya dibaca petugas)</span></label>
      <textarea id="fk" maxlength="300" rows="2" placeholder="mis. Sabtu pagi lebih enak, setelah UAS…">${esc(P.komentar_saya || '')}</textarea>
      <button class="btn block" data-act="fab-kirim-vote">${P.pilihan_saya ? 'Perbarui vote' : 'Kirim vote'}</button>`;
  } else {
    const K = it.kegiatan, bt = S.fabBintang || K.bintang_saya || 0;
    isi = `<p class="fq">Seberapa puas kamu dengan <b>SSO ${esc(K.no)} · ${esc(K.nama)}</b>? <span class="tiny muted">${esc(fmtTgl(K.tanggal))}</span></p>
      <div class="bintang" role="radiogroup" aria-label="Tingkat kepuasan">${[1, 2, 3, 4, 5].map((b) => `<button class="bt ${b <= bt ? 'on' : ''}" role="radio" aria-checked="${b === bt}" aria-label="${b} bintang, ${LABEL_BINTANG[b]}" data-act="fab-bintang" data-id="${b}">${I.star(b <= bt)}</button>`).join('')}</div>
      <p class="btlabel">${bt ? esc(LABEL_BINTANG[bt]) : 'Ketuk bintang'}</p>
      <label class="lbl" for="fkr">Kritik &amp; saran</label>
      <textarea id="fkr" maxlength="500" rows="3" placeholder="Apa yang perlu dipertahankan atau diperbaiki?">${esc(K.kritik_saran_saya || '')}</textarea>
      <label class="row small" style="cursor:pointer;gap:8px"><input type="checkbox" id="fan" ${K.anonim_saya ? 'checked' : ''}> Kirim tanpa nama</label>
      <button class="btn block" data-act="fab-kirim-nilai">${K.bintang_saya ? 'Perbarui penilaian' : 'Kirim penilaian'}</button>`;
  }
  return `<div id="fab" class="fabwrap buka"><section class="fabpanel" role="dialog" aria-label="Vote dan penilaian SSO">
    <div class="row between"><div class="tabs">${tabs.map(([k, t, perlu]) => `<button class="chip sm" data-act="fab-tab" data-id="${k}" aria-pressed="${S.fabTab === k}">${t}${perlu ? ' •' : ''}</button>`).join('')}</div>
      <button class="iconbtn" data-act="fab" aria-label="Tutup">${I.x}</button></div>
    ${isi}</section></div>`;
}
function gambarFab() {
  const f = $('#fab', app); if (!f) return;
  const k = $('#fk', app), kr = $('#fkr', app), an = $('#fan', app);
  const simpan = { fk: k && k.value, fkr: kr && kr.value, fan: an && an.checked };
  f.outerHTML = widgetFab();
  if (simpan.fk !== undefined && simpan.fk !== null && $('#fk', app)) $('#fk', app).value = simpan.fk;
  if (simpan.fkr !== undefined && simpan.fkr !== null && $('#fkr', app)) $('#fkr', app).value = simpan.fkr;
  if (simpan.fan !== undefined && simpan.fan !== null && $('#fan', app)) $('#fan', app).checked = simpan.fan;
}

/* ---------- olah foto di HP: potong persegi, kecilkan, JPEG ---------- */
async function olahFoto(file) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('Pilih file gambar (JPG atau PNG).');
  if (file.size > 20e6) throw new Error('Foto terlalu besar (maks 20 MB).');
  const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('Foto tidak bisa dibaca.')); r.readAsDataURL(file); });
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Format foto tidak didukung. Coba JPG atau PNG.')); i.src = url; });
  const w = img.naturalWidth, h = img.naturalHeight, sisi = Math.min(w, h); if (!sisi) throw new Error('Foto tidak valid.');
  const c = document.createElement('canvas'); c.width = c.height = 320;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 320, 320);
  ctx.drawImage(img, (w - sisi) / 2, (h - sisi) / 2, sisi, sisi, 0, 0, 320, 320);
  let q = 0.86, out = c.toDataURL('image/jpeg', q);
  while (out.length > 140000 && q > 0.35) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
  if (!FOTO_OK.test(out) || out.length > 150000) throw new Error('Foto gagal diproses. Coba foto lain.');
  return { besar: out, kecil: kecilkan(c) };
}
function kecilkan(sumber) {
  const k = document.createElement('canvas'); k.width = k.height = 72;
  const x = k.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 72, 72); x.drawImage(sumber, 0, 0, 72, 72);
  let q = 0.75, out = k.toDataURL('image/jpeg', q); while (out.length > 19000 && q > 0.3) { q -= 0.1; out = k.toDataURL('image/jpeg', q); }
  return out;
}
async function lengkapiFotoKecil() {
  const d = S.data; if (!d || !d.foto || d.ada_foto_kecil !== false || S.fixThumb) return; S.fixThumb = true;
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = d.foto; });
    const r = await api.pesertaSimpanFoto(S.token, d.foto, kecilkan(img)); if (r && r.ok) d.ada_foto_kecil = true;
  } catch (e) { /* abaikan; dicoba lagi saat masuk berikutnya */ }
}
async function unduhBlob(blob, nama) {
  const a = document.createElement('a'); const u = URL.createObjectURL(blob);
  a.href = u; a.download = nama; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
}
const PESAN_KIRIM = {
  terkirim: (r) => 'PDF terkirim ke ' + (r.ke || 'emailmu') + '. Cek kotak masuk atau folder spam.',
  tanpa_email: () => 'Isi email dulu di halaman Profil.',
  belum_aktif: (r) => r.pesan || 'Pengiriman email belum diaktifkan panitia. Kamu tetap bisa mengunduh PDF.',
  tunggu: (r) => r.pesan || 'Baru saja dikirim. Coba lagi 10 menit lagi.',
  belum_ada_hasil: () => 'Belum ada hasil skrining untuk dikirim.'
};

function vKuesioner() {
  const q = S.data.kuesioner || {};
  const v = (k) => (q[k] === null || q[k] === undefined) ? '' : esc(q[k]);
  return `<div class="wrap">
  <div class="up"><h1>Kebiasaan sehatku</h1><p class="small muted">5 pertanyaan singkat. Jawabanmu hanya dipakai untuk memberi saran pribadi, bukan untuk diagnosis.</p></div>
  <form class="card up" data-form="kuesioner" style="animation-delay:80ms" novalidate>
    <div><label class="lbl" for="q1">Rata-rata tidur per malam (jam)</label><input id="q1" name="tidur_jam" type="number" inputmode="decimal" min="0" max="16" step="0.5" value="${v('tidur_jam')}" required></div>
    <div><label class="lbl" for="q2">Berapa hari per minggu kamu berolahraga ≥30 menit?</label><input id="q2" name="olahraga_hari" type="number" inputmode="numeric" min="0" max="7" value="${v('olahraga_hari')}" required></div>
    <div><label class="lbl" for="q3">Berapa gelas minuman manis per hari? (teh manis, kopi susu, boba, soda)</label><input id="q3" name="minuman_manis" type="number" inputmode="numeric" min="0" max="20" value="${v('minuman_manis')}" required></div>
    <div><label class="lbl" for="q5">Berapa jam per hari kamu duduk (kuliah, belajar, main HP)?</label><input id="q5" name="duduk_jam" type="number" inputmode="numeric" min="0" max="24" value="${v('duduk_jam')}" required></div>
    <fieldset style="border:0;padding:0;margin:0"><legend class="lbl">Apakah kamu merokok atau memakai vape?</legend><div class="seg">
      <label><input type="radio" name="merokok_vape" value="false" ${q.merokok_vape === false ? 'checked' : ''}> Tidak</label>
      <label><input type="radio" name="merokok_vape" value="true" ${q.merokok_vape === true ? 'checked' : ''}> Ya</label></div></fieldset>
    <div id="err" class="err" role="alert" hidden></div>
    <button class="btn block" type="submit">Simpan jawaban</button>
    <a class="btn ghost block" href="#beranda">Nanti saja</a>
  </form></div>${navPeserta('beranda')}`;
}

/* =====================================================================
   TAMPILAN PETUGAS
   ===================================================================== */
function vPetugasMasuk() {
  return `<div class="wrap" style="padding-bottom:40px">
  <div class="row up">${LOGO(48)}<div><div style="font-weight:800;font-size:18px">Halaman Petugas</div><div class="tiny muted">SSO Health360 · khusus petugas &amp; pengurus</div></div></div>
  <form class="card up" data-form="petugas-masuk" style="animation-delay:80ms" novalidate>
    ${api.demo ? '<p class="small" style="background:var(--warm);border-radius:12px;padding:10px 12px">Mode demo: isi apa saja lalu tekan Masuk. Pada versi asli, akun petugas dibuat oleh admin di Supabase.</p>' : ''}
    <div><label class="lbl" for="em">Email petugas</label><input id="em" name="email" type="email" autocomplete="username" required></div>
    <div><label class="lbl" for="pw">Kata sandi</label><input id="pw" name="password" type="password" autocomplete="current-password" required></div>
    <div id="err" class="err" role="alert" hidden></div>
    <button class="btn block" type="submit">Masuk</button>
    <a class="small" href="#masuk">← Kembali ke halaman peserta</a>
  </form></div>`;
}

function vPetugas() {
  const a = S.admin;
  const tabs = a.peran === 'pengurus' ? [['absensi', 'Absensi'], ['vote', 'Vote & Ulasan'], ['statistik', 'Statistik']] : [['peserta', 'Peserta'], ['absensi', 'Absensi'], ['info', 'Pengumuman & WA'], ['skrining', 'Input skrining'], ['dok', 'Dokumentasi'], ['vote', 'Vote & Ulasan'], ['statistik', 'Statistik'], ['ayat', 'Ayat harian']];
  if (!tabs.some((t) => t[0] === S.tab)) S.tab = tabs[0][0];
  return `<header class="topbar"><div><div class="row">${LOGO(38, false)}<div><div style="font-weight:800">Petugas SSO Health360</div><div class="tiny muted">${esc(a.nama)} · ${esc(a.peran)}</div></div></div>
    <div class="row wrapx" style="gap:8px"><div class="tabs" role="tablist">${tabs.map(([k, t]) => `<button class="chip" role="tab" data-act="tab" data-id="${k}" aria-selected="${S.tab === k}">${t}</button>`).join('')}</div>
    <button class="btn ghost sm" data-act="keluar-petugas">Keluar</button></div></div></header>
  <div class="wide" id="tab"><div class="boot">Memuat…</div></div>`;
}

async function muatTab() {
  const box = $('#tab'); if (!box) return;
  try {
    if (S.tab === 'peserta') { S.list = await api.daftarPeserta(S.cari); box.innerHTML = tPeserta(); try { S.versiPin = await api.versiPin(); } catch (e) { /* abaikan */ } }
    else if (S.tab === 'skrining') { if (!S.list.length) S.list = await api.daftarPeserta(''); box.innerHTML = tSkrining(); pratinjau(); }
    else if (S.tab === 'statistik') { S.stat = await api.statistik(BATAS_IMT_LEBIH); box.innerHTML = tStatistik(); }
    else if (S.tab === 'ayat') { S.ayatAdmin = await api.daftarAyat(); box.innerHTML = tAyat(); }
    else if (S.tab === 'absensi') { await muatAbsensi(); box.innerHTML = tAbsensi(); }
    else if (S.tab === 'dok') { const [kg, gl] = await Promise.all([api.daftarKegiatan(), api.galeriPetugas()]); S.keg = kg; S.galeri = gl && gl.ok ? gl.item : []; if (!S.keg.some((k) => k.id === S.dokKeg)) S.dokKeg = (S.keg.find((k) => !k.akan_datang) || S.keg[0] || {}).id || null; box.innerHTML = tDok(); api.bersihkanYatim().catch(() => {}); }
    else if (S.tab === 'info') { const [g, l] = await Promise.all([api.daftarPengumuman(), api.daftarPeserta('')]); S.infoAdm = g; S.list = l; box.innerHTML = tInfo(); }
    else if (S.tab === 'vote') { const [pl, ul] = await Promise.all([api.hasilPolling(), api.ulasan()]); S.pol = pl; S.ul = ul; box.innerHTML = tVote(); }
  } catch (e) { box.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
}

function tPeserta() {
  const L = S.list;
  return `<div class="row between wrapx"><div><h1>Peserta</h1><p class="small muted">${L.length} peserta${S.cari ? ' cocok dengan pencarian' : ' terdaftar'}</p></div>
    <div class="row wrapx" style="gap:8px"><button class="btn" data-act="form-tambah">${S.formTambah ? 'Tutup formulir' : '+ Tambah peserta'}</button><button class="btn ghost" data-act="form-massal">${S.formMassal ? 'Tutup' : '+ Tambah banyak sekaligus'}</button></div></div>
  ${S.formMassal ? `<form class="card up" data-form="massal" novalidate style="max-width:720px">
    <h2>Tambah banyak anggota sekaligus</h2>
    <p class="small muted">Satu baris satu orang, format <b>Nama Lengkap ; L/P ; Bidang</b>. Bisa juga salin langsung 3 kolom dari Excel/Google Sheets.</p>
    <textarea id="mas" name="daftar" rows="8" placeholder="Yohana Simanjuntak ; P ; BPH&#10;Kevin Manurung ; L ; Litbang&#10;Grace Tambunan ; P ; Kerohanian" style="font-family:ui-monospace,monospace;font-size:14px"></textarea>
    <div id="masPv" class="small muted">Belum ada baris.</div>
    <label class="row small" style="align-items:flex-start;background:var(--soft);border-radius:12px;padding:12px;cursor:pointer"><input type="checkbox" name="setuju">
      <span>Semua anggota di daftar ini sudah <b>menyetujui</b> pemeriksaan skrining dan penyimpanan datanya untuk program SSO.</span></label>
    <div id="err" class="err" role="alert" hidden></div>
    <button class="btn" type="submit">Simpan semua &amp; buat kode + PIN</button>
  </form>` : ''}
  ${S.formTambah ? `<form class="card up" data-form="tambah" novalidate style="max-width:560px">
    <h2>Peserta baru</h2>
    <div><label class="lbl" for="nm">Nama lengkap</label><input id="nm" name="nama" maxlength="100" autocomplete="off" required placeholder="sesuai yang ingin tampil saat login"></div>
    <div><label class="lbl" for="bd">Bidang</label><input id="bd" name="bidang" maxlength="40" list="daftarBidang" autocomplete="off" placeholder="mis. BPH, Litbang, Mikat">${datalistBidang()}</div>
    <fieldset style="border:0;padding:0;margin:0"><legend class="lbl">Jenis kelamin <span class="tiny muted">(untuk batas lingkar pinggang)</span></legend><div class="seg">
      <label><input type="radio" name="jk" value="L"> Laki-laki</label><label><input type="radio" name="jk" value="P"> Perempuan</label></div></fieldset>
    <label class="row small" style="align-items:flex-start;background:var(--soft);border-radius:12px;padding:12px;cursor:pointer"><input type="checkbox" name="setuju">
      <span>Peserta sudah membaca dan <b>menyetujui</b> pemeriksaan skrining serta penyimpanan data kesehatannya untuk keperluan program SSO. Data hanya dilihat peserta dan petugas, dan dapat dihapus atas permintaan peserta.</span></label>
    <div id="err" class="err" role="alert" hidden></div>
    <button class="btn" type="submit">Simpan &amp; buat kode + PIN</button>
    <p class="tiny muted">Kode dan PIN dibuat acak oleh sistem. PIN bisa dilihat lagi lewat tombol “Tampilkan PIN”.</p>
  </form>` : ''}
  <div class="card"><div><label class="lbl" for="cari">Cari nama atau kode</label><input id="cari" data-input="cari" value="${esc(S.cari)}" placeholder="ketik lalu tunggu sebentar…" autocomplete="off"></div>
  <div class="row between wrapx"><span class="tiny muted">${S.pins ? 'PIN terlihat · otomatis disembunyikan lagi dalam 2 menit' : 'PIN disembunyikan'} · daftar diperbarui otomatis bila peserta mengganti PIN</span>
    <button class="btn sm ghost" data-act="pin-tampil">${I.eye} ${S.pins ? 'Sembunyikan PIN' : 'Tampilkan PIN'}</button></div>
  ${L.length ? `<table class="stack"><thead><tr><th class="num">No</th><th>Kode</th><th>PIN</th><th>Nama lengkap</th><th>Bidang</th><th>JK</th><th class="num">Cek</th><th>Terakhir</th><th></th></tr></thead><tbody>
    ${L.map((p, i) => `<tr class="click" data-act="detail" data-id="${esc(p.id)}"><td data-l="No" class="num">${i + 1}</td><td data-l="Kode"><span class="kode">${esc(p.kode)}</span></td>
      <td data-l="PIN">${S.pins ? (S.pins[p.id] ? `<span class="kode pinv ${S.pinBaru && S.pinBaru[p.id] ? 'kilat' : ''}">${esc(S.pins[p.id])}</span> <button class="iconbtn mini" data-act="salin-pin" data-id="${esc(p.id)}" aria-label="Salin kode dan PIN ${esc(p.nama_lengkap)}">${I.share}</button>` : '<span class="tiny muted">atur ulang PIN dulu</span>') : '<span class="kode muted">••••••</span>'}
        ${p.pin_oleh === 'peserta' ? `<div><span class="pill t-izin" title="Diganti peserta ${esc(fmtWaktu(p.pin_diubah))}">diganti peserta · ${esc(fmtWaktu(p.pin_diubah))}</span></div>` : ''}</td><td data-l="Nama"><b>${esc(p.nama_lengkap)}</b>${p.ada_email ? ' <span class="pill t-ok" title="Hasil dikirim otomatis ke email peserta">✉ email</span>' : ''}${p.terkunci ? ' <span class="pill t-bad">Terkunci</span>' : ''}</td><td data-l="Bidang">${esc(p.bidang || '–')}</td><td data-l="JK">${esc(p.jenis_kelamin)}</td><td data-l="Cek" class="num">${esc(p.jumlah_cek)}</td><td data-l="Terakhir">${esc(fmtTgl(p.terakhir))}</td>
      <td><button class="btn sm ghost" data-act="ke-skrining" data-id="${esc(p.id)}">Input skrining</button></td></tr>`).join('')}
  </tbody></table>` : '<p class="muted">Belum ada peserta. Tekan “Tambah peserta”.</p>'}</div>`;
}

function tSkrining() {
  const L = S.list;
  return `<div><h1>Input skrining</h1><p class="small muted">Ukur tensi setelah peserta duduk tenang ±5 menit. Ukur 2 kali berjarak 1–2 menit; sistem memakai rata-ratanya.</p></div>
  <div class="panel">
  <form class="card" data-form="skrining" novalidate>
    <div><label class="lbl" for="ps">Peserta</label><select id="ps" name="peserta" required><option value="">— pilih peserta —</option>${L.map((p) => `<option value="${esc(p.id)}" ${S.pilih === p.id ? 'selected' : ''}>${esc(p.nama_lengkap)} · ${esc(p.kode)}</option>`).join('')}</select></div>
    <div><label class="lbl" for="tg">Tanggal</label><input id="tg" name="tanggal" type="date" value="${isoLokal()}" max="${isoLokal()}"></div>
    <div class="grid2"><div><label class="lbl" for="ll">Lingkar lengan atas / LiLA (cm)</label><input id="ll" name="ll" type="number" inputmode="decimal" step="0.1" min="10" max="70" placeholder="ukur dulu sebelum tensi"></div><div id="mansetInfo" class="manset small" aria-live="polite">Ukur LiLA di titik tengah lengan atas kiri (antara bahu dan siku) untuk memilih ukuran manset tensi.</div></div>
    <div class="grid2"><div><label class="lbl" for="s1">Tensi 1 · sistolik</label><input id="s1" name="s1" type="number" inputmode="numeric" min="60" max="260" required></div><div><label class="lbl" for="d1">diastolik</label><input id="d1" name="d1" type="number" inputmode="numeric" min="30" max="160" required></div></div>
    <div class="grid2"><div><label class="lbl" for="s2">Tensi 2 · sistolik</label><input id="s2" name="s2" type="number" inputmode="numeric" min="60" max="260"></div><div><label class="lbl" for="d2">diastolik</label><input id="d2" name="d2" type="number" inputmode="numeric" min="30" max="160"></div></div>
    <div class="grid2"><div><label class="lbl" for="nd">Nadi (x/menit)</label><input id="nd" name="nadi" type="number" inputmode="numeric" min="30" max="220"></div><div><label class="lbl" for="lp">Lingkar pinggang (cm)</label><input id="lp" name="lp" type="number" inputmode="decimal" step="0.1" min="40" max="200"></div></div>
    <div class="grid2"><div><label class="lbl" for="bb">Berat (kg)</label><input id="bb" name="bb" type="number" inputmode="decimal" step="0.1" min="20" max="300"></div><div><label class="lbl" for="tb">Tinggi (cm)</label><input id="tb" name="tb" type="number" inputmode="decimal" step="0.1" min="100" max="230"></div></div>
    <label class="row small" style="background:var(--soft);border-radius:12px;padding:12px;cursor:pointer"><input type="checkbox" name="parq"><span>Ada jawaban <b>“ya”</b> pada kuesioner PAR-Q+</span></label>
    <fieldset style="border:0;padding:0;margin:0"><legend class="lbl">Keputusan petugas: status olahraga hari ini</legend><div class="seg">
      <label><input type="radio" name="status" value="boleh"> Boleh penuh</label><label><input type="radio" name="status" value="ringan"> Ringan–sedang</label><label><input type="radio" name="status" value="tunda"> Tunda</label></div></fieldset>
    <div><label class="lbl" for="ct">Pesan untuk peserta (opsional)</label><textarea id="ct" name="catatan" maxlength="300" placeholder="mis. Ukur ulang tensi bulan depan, ya."></textarea></div>
    <div id="err" class="err" role="alert" hidden></div>
    <button class="btn" type="submit">Simpan hasil</button>
  </form>
  <div class="card" style="position:sticky;top:12px"><h2>Pratinjau untuk peserta</h2><div id="pv" class="preview"><p class="small muted">Isi tensi untuk melihat interpretasi.</p></div>
    <p class="tiny muted">Interpretasi otomatis hanya alat bantu. Keputusan boleh/tidaknya berolahraga tetap ditentukan petugas, dan temuan merah dirujuk sesuai SOP.</p></div>
  </div>`;
}

function bacaSkrining(f) {
  const n = (k) => { const v = f.elements[k] && f.elements[k].value; return v === '' || v === undefined ? null : Number(v); };
  const s1 = n('s1'), d1 = n('d1'), s2 = n('s2'), d2 = n('d2');
  const sys = s1 && s2 ? Math.round((s1 + s2) / 2) : s1, dia = d1 && d2 ? Math.round((d1 + d2) / 2) : d1;
  return { sistolik: sys, diastolik: dia, nadi: n('nadi'), berat_kg: n('bb'), tinggi_cm: n('tb'), lingkar_pinggang_cm: n('lp'), lingkar_lengan_cm: n('ll'), parq_ada_ya: f.elements.parq.checked, status_olahraga: (f.querySelector('input[name=status]:checked') || {}).value || '', tanggal: f.elements.tanggal.value, catatan: f.elements.catatan.value.trim() };
}
function pratinjau() {
  const f = $('form[data-form=skrining]'), pv = $('#pv'); if (!f || !pv) return;
  const d = bacaSkrining(f);
  const p = S.list.find((x) => x.id === f.elements.peserta.value);
  const mi = $('#mansetInfo'), m = manset(d.lingkar_lengan_cm);
  if (mi) { mi.classList.toggle('on', !!m); mi.innerHTML = m ? `Pakai <b>${esc(m.nama)}</b> (LiLA ${esc(m.rentang)}).${Number(d.lingkar_lengan_cm) >= 35 ? ' Manset standar akan membuat tensi terbaca terlalu tinggi.' : Number(d.lingkar_lengan_cm) < 22 ? ' Manset standar akan membuat tensi terbaca terlalu rendah.' : ''}` : 'Ukur LiLA di titik tengah lengan atas kiri (antara bahu dan siku) untuk memilih ukuran manset tensi.'; }
  if (!d.sistolik || !d.diastolik) { pv.innerHTML = '<p class="small muted">Isi tensi untuk melihat interpretasi.</p>'; return; }
  const umur = p ? umurPada(p.tanggal_lahir, d.tanggal || isoLokal()) : null;
  const k = hasilKartu(d, p ? p.jenis_kelamin : 'L', umur);
  const ss = saranSistem(d.sistolik, d.diastolik, d.nadi || 0, d.parq_ada_ya);
  pv.innerHTML = `<p class="small"><b>Rata-rata tensi: ${esc(d.sistolik)}/${esc(d.diastolik)} mmHg</b>${umur !== null ? ' · usia ' + esc(umur) + ' th' : ' · <span class="muted">tanggal lahir belum diisi peserta</span>'}</p>
    ${m ? `<p class="small">Manset: <b>${esc(m.nama)}</b></p>` : '<p class="small" style="color:var(--warn)">LiLA belum diisi: pastikan ukuran manset sudah sesuai lengan peserta.</p>'}
    ${k.map((x) => `<div class="row between small"><span>${esc(x.label)}</span><span class="pill t-${x.k[0]}">${esc(x.k[1])}</span></div>`).join('')}
    <div class="small" style="border-radius:10px;padding:10px;background:${ss[0] === 'tunda' ? 'var(--bad-bg)' : ss[0] === 'ringan' ? 'var(--warn-bg)' : 'var(--ok-bg)'}">${esc(ss[1])}</div>`;
}

const BIDANG_UMUM = ['BPH', 'Kerohanian', 'Litbang', 'Mikat'];
function datalistBidang() {
  const ada = Array.from(new Set(BIDANG_UMUM.concat(S.list.map((p) => p.bidang).filter(Boolean)))).sort();
  return `<datalist id="daftarBidang">${ada.map((b) => `<option value="${esc(b)}">`).join('')}</datalist>`;
}
function bacaMassal(teks) {
  const baris = String(teks || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const hasil = [], salahB = [];
  baris.forEach((b, i) => {
    const k = b.split(/\t|;|\|/).map((x) => x.trim());
    const [nama, jk0, bidang] = k.length >= 2 ? k : b.split(',').map((x) => x.trim());
    const jk = String(jk0 || '').toUpperCase().replace(/^LAKI.*/, 'L').replace(/^PEREMPUAN|^WANITA/, 'P');
    if (!nama || nama.length < 2 || !['L', 'P'].includes(jk)) salahB.push(i + 1); else hasil.push({ nama, jk, bidang: bidang || '' });
  });
  return { hasil, salahB, n: baris.length };
}
async function muatAbsensi() {
  const [keg, rekap] = await Promise.all([api.daftarKegiatan(), api.rekapKehadiran()]);
  S.keg = keg; S.rekap = rekap;
  if (S.admin.peran === 'pengurus') S.absMode = 'rekap';
  if (!S.keg.some((k) => k.id === S.kegPilih)) { const lalu = S.keg.find((k) => !k.akan_datang); S.kegPilih = (lalu || S.keg[0] || {}).id || null; }
  S.absen = S.kegPilih && S.absMode === 'kegiatan' ? await api.absensi(S.kegPilih) : [];
}
function rekapDari(id) { return S.rekap.find((r) => r.id === id); }
function ringkasAbsen() {
  const c = (st) => S.absen.filter((r) => r.status === st).length; const n = S.absen.length || 1;
  const pk = Math.round((c('H') / n) * 100);
  return `<div class="grid4"><div class="stat"><b style="color:var(--ok)">${c('H')}</b><span class="small muted">Hadir</span></div><div class="stat"><b style="color:var(--warn)">${c('S')}</b><span class="small muted">Sakit</span></div><div class="stat"><b style="color:var(--izin)">${c('I')}</b><span class="small muted">Izin</span></div><div class="stat"><b style="color:var(--bad)">${c('A')}</b><span class="small muted">Alpa</span></div></div>
  <div class="hbar"><span>Kehadiran</span><div class="prog"><i style="width:${pk}%;background:${pk >= 50 ? 'var(--ok)' : '#E0A33A'}"></i></div><span class="num" style="text-align:right">${pk}%</span></div>
  <p class="tiny muted">Target proker: partisipasi ≥ 50% pengurus aktif · ${pk >= 50 ? '<b style="color:var(--ok)">tercapai</b>' : '<b style="color:var(--warn)">belum tercapai</b>'}</p>`;
}
function barisAbsen(r, i) {
  const rk = rekapDari(r.id); const ro = S.admin.peran === 'pengurus';
  const tombol = ['H', 'S', 'I', 'A'].map((st) => `<button class="stb s-${st}" data-act="hadir-set" data-id="${esc(r.id)}" data-st="${st}" aria-pressed="${r.status === st}" title="${STATUS_HADIR[st].label}" ${ro ? 'disabled' : ''}>${st}</button>`).join('');
  return `<tr data-row="${esc(r.id)}"><td class="num" data-l="No">${i + 1}</td><td data-l="Nama"><b>${esc(r.nama_lengkap)}</b>${r.sumber === 'skrining' ? ' <span class="tiny" style="color:var(--ok)">✓ dari skrining</span>' : ''}</td><td data-l="Bidang">${esc(r.bidang || '–')}</td>
    <td data-l="Status"><div class="stgrp" role="group" aria-label="Status ${esc(r.nama_lengkap)}">${tombol}</div>${r.status === 'A' && r.otomatis ? '<div class="tiny muted">Alpa otomatis</div>' : ''}</td>
    <td data-l="Keterangan"><input class="ket" data-input="ket" data-id="${esc(r.id)}" maxlength="200" value="${esc(r.keterangan || '')}" placeholder="${r.status === 'H' ? '–' : r.status === 'A' ? 'tanpa keterangan' : 'alasan singkat'}" ${ro ? 'disabled' : ''} aria-label="Keterangan ${esc(r.nama_lengkap)}"></td>
    <td data-l="Total hadir" class="num">${rk ? `<b>${esc(rk.hadir)}</b>/${esc(rk.total)}${rk.alpa >= 2 ? ' <span class="pill t-bad" title="Alpa ' + esc(rk.alpa) + ' kali">ingatkan</span>' : ''}` : '–'}</td></tr>`;
}
function tAbsensi() {
  const ro = S.admin.peran === 'pengurus';
  const bidangs = ['Semua'].concat(Array.from(new Set(S.rekap.map((r) => r.bidang || 'Tanpa bidang'))).sort());
  const cocok = (r) => (S.absBidang === 'Semua' || (r.bidang || 'Tanpa bidang') === S.absBidang) && (!S.absCari || (r.nama_lengkap || '').toLowerCase().includes(S.absCari.toLowerCase()));
  const k = S.keg.find((x) => x.id === S.kegPilih);
  const kepala = `<div class="row between wrapx"><div><h1>Absensi</h1><p class="small muted">Status: H hadir · S sakit · I izin · A alpa. Yang tidak diberi keterangan otomatis <b>Alpa</b>. Peserta yang diskrining pada tanggal kegiatan otomatis <b>Hadir</b>.</p></div>
    <div class="tabs">${ro ? '' : `<button class="chip" data-act="abs-mode" data-id="kegiatan" aria-pressed="${S.absMode === 'kegiatan'}">Per kegiatan</button>`}<button class="chip" data-act="abs-mode" data-id="rekap" aria-pressed="${S.absMode === 'rekap'}">Rekap anggota</button></div></div>`;
  const filter = `<div class="row wrapx" style="gap:8px">${bidangs.map((b) => `<button class="chip" data-act="abs-bidang" data-id="${esc(b)}" aria-pressed="${S.absBidang === b}">${esc(b)}</button>`).join('')}
    <input data-input="abs-cari" value="${esc(S.absCari)}" placeholder="Cari nama…" style="max-width:220px;min-height:40px" aria-label="Cari nama anggota"></div>`;
  if (S.absMode === 'rekap') {
    const L = S.rekap.filter(cocok);
    return `${kepala}<div class="card">${filter}
      ${L.length ? `<table class="stack"><thead><tr><th class="num">No</th><th>Nama lengkap</th><th>Bidang</th><th class="num">Hadir</th><th class="num">Sakit</th><th class="num">Izin</th><th class="num">Alpa</th><th>Kehadiran</th></tr></thead><tbody>
      ${L.map((r, i) => { const pk = r.total ? Math.round((r.hadir / r.total) * 100) : 0; return `<tr><td class="num" data-l="No">${i + 1}</td><td data-l="Nama"><b>${esc(r.nama_lengkap)}</b>${r.alpa >= 2 ? ' <span class="pill t-bad">perlu diingatkan</span>' : ''}</td><td data-l="Bidang">${esc(r.bidang || '–')}</td><td class="num" data-l="Hadir">${esc(r.hadir)}</td><td class="num" data-l="Sakit">${esc(r.sakit)}</td><td class="num" data-l="Izin">${esc(r.izin)}</td><td class="num" data-l="Alpa"><b style="color:${r.alpa ? 'var(--bad)' : 'inherit'}">${esc(r.alpa)}</b></td><td data-l="Kehadiran"><div class="hbar mini"><div class="prog"><i style="width:${pk}%;background:${pk >= 50 ? 'var(--ok)' : '#E0A33A'}"></i></div><span class="num">${pk}%</span></div></td></tr>`; }).join('')}
      </tbody></table>` : '<p class="muted small">Belum ada anggota.</p>'}
      <p class="tiny muted">Dihitung dari ${esc((S.rekap[0] || {}).total || 0)} kegiatan yang sudah berlangsung. Diurutkan dari yang paling sering alpa.</p>
      ${ro ? '' : '<button class="btn sm ghost" data-act="salin-pengingat">Salin pesan pengingat (yang alpa ≥ 2 kali)</button>'}</div>`;
  }
  const L = S.absen.filter(cocok);
  return `${kepala}
  <div class="panel">
    <div class="card"><h2>Kegiatan</h2>
      ${S.keg.length ? `<div class="kegl">${S.keg.map((x) => `<button class="kegb" data-act="keg-pilih" data-id="${esc(x.id)}" aria-pressed="${x.id === S.kegPilih}"><b>${esc(x.nama)}</b><span class="tiny muted">${esc(fmtTgl(x.tanggal, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))}${x.akan_datang ? ' · akan datang' : ' · ' + esc(x.hadir) + '/' + esc(x.total) + ' hadir'}</span></button>`).join('')}</div>` : '<p class="small muted">Belum ada kegiatan. Buat dulu di bawah.</p>'}
      <form data-form="kegiatan" novalidate style="display:flex;flex-direction:column;gap:10px;border-top:1px solid var(--line);padding-top:12px">
        <h3 class="lbl">+ Kegiatan baru</h3>
        <div class="grid2"><div><label class="lbl" for="kt">Tanggal</label><input id="kt" name="tanggal" type="date" value="${isoLokal()}"></div><div><label class="lbl" for="kn">Nama</label><input id="kn" name="nama" maxlength="80" value="${esc('SSO ' + new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }))}"></div></div>
        <div id="err" class="err" role="alert" hidden></div><button class="btn sm" type="submit">Buat kegiatan</button>
      </form>
      ${k && S.admin.peran === 'admin' ? `<button class="btn sm danger" data-act="hapus-keg-tanya" data-id="${esc(k.id)}" style="align-self:flex-start">Hapus kegiatan ini</button>` : ''}
    </div>
    <div class="card" id="absSum">${k ? `<h2>${esc(k.nama)}</h2><p class="small muted">${esc(fmtTgl(k.tanggal, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</p>${ringkasAbsen()}
      <div class="row wrapx" style="gap:8px">${S.admin.peran === 'pengurus' ? '' : '<button class="btn sm" data-act="absen-cepat">⚡ Absen cepat (centang)</button>'}<button class="btn sm ghost" data-act="salin-tidak-hadir">Salin daftar yang belum hadir</button></div>` : '<p class="muted">Pilih atau buat kegiatan.</p>'}</div>
  </div>
  ${k ? `<div class="card">${filter}
    <table class="stack absen"><thead><tr><th class="num">No</th><th>Nama lengkap</th><th>Bidang</th><th>Status</th><th>Keterangan</th><th class="num">Total hadir</th></tr></thead>
    <tbody>${L.map((r, i) => barisAbsen(r, i)).join('')}</tbody></table>
    ${L.length ? '' : '<p class="muted small">Tidak ada anggota yang cocok.</p>'}
    <p class="tiny muted">Keterangan tersimpan otomatis saat kamu pindah kolom. Keterangan ikut tampil di halaman peserta, jadi tulis singkat dan sopan (mis. “sakit”, “praktikum”); jangan menulis diagnosis.</p></div>` : ''}`;
}
function hitungAc() { const n = $$('#modal .acrow input:checked').length, t = $$('#modal .acrow input').length; const h = $('#acHitung'); if (h) h.textContent = n + ' dari ' + t + ' hadir'; }
$('#modal').addEventListener('change', (e) => { if (e.target.closest('.acrow')) hitungAc(); });
$('#modal').addEventListener('input', (e) => { if (e.target.id === 'acCari') { const q = e.target.value.toLowerCase().trim(); $$('#modal .acrow').forEach((r) => { r.hidden = !!q && !r.dataset.nama.includes(q); }); } });
async function gantiStatus(pid, st, ketBaru) {
  const r = S.absen.find((x) => x.id === pid); if (!r) return;
  const ket = ketBaru !== undefined ? ketBaru : (st === 'H' ? '' : (r.keterangan || ''));
  await api.setKehadiran(S.kegPilih, pid, st, ket);
  r.status = st; r.keterangan = ket || null; r.otomatis = st === 'A' && !ket; r.sumber = 'petugas';
  S.rekap = await api.rekapKehadiran();
  const k = S.keg.find((x) => x.id === S.kegPilih); if (k) { const c = (s2) => S.absen.filter((x) => x.status === s2).length; k.hadir = c('H'); k.sakit = c('S'); k.izin = c('I'); k.alpa = c('A'); }
  const tr = $(`tr[data-row="${pid}"]`, app); const idx = tr ? Number(tr.querySelector('td').textContent) - 1 : 0;
  if (tr) tr.outerHTML = barisAbsen(r, idx);
  const sum = $('#absSum', app); if (sum && k) sum.innerHTML = `<h2>${esc(k.nama)}</h2><p class="small muted">${esc(fmtTgl(k.tanggal, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</p>${ringkasAbsen()}<div class="row wrapx" style="gap:8px"><button class="btn sm" data-act="absen-cepat">⚡ Absen cepat (centang)</button><button class="btn sm ghost" data-act="salin-tidak-hadir">Salin daftar yang belum hadir</button></div>`;
  const kb = $(`.kegb[data-id="${S.kegPilih}"] .tiny`, app); if (kb && k) kb.textContent = fmtTgl(k.tanggal, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + (k.akan_datang ? ' · akan datang' : ' · ' + k.hadir + '/' + k.total + ' hadir');
}

const TIPE_DOK = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'video/mp4', 'video/quicktime', 'video/webm'];
const EKST_MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', hif: 'image/heif', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', qt: 'video/quicktime', webm: 'video/webm' };
// Windows/Chrome sering memberi type kosong untuk .HEIC/.MOV → tentukan dari ekstensi.
function mimeFile(f) {
  const t = String(f.type || '').toLowerCase();
  if (/^image\/hei[cf]/.test(t)) return t.startsWith('image/heif') ? 'image/heif' : 'image/heic';
  if (TIPE_DOK.includes(t)) return t;
  return EKST_MIME[(String(f.name).split('.').pop() || '').toLowerCase()] || t;
}
const adalahHeic = (m) => m === 'image/heic' || m === 'image/heif';
let HeicMuat = null;
// heic-to (libheif, LGPL-3.0) versi "csp": berjalan tanpa 'unsafe-eval'; disimpan di repo sendiri (vendor/).
function muatHeic() {
  if (!HeicMuat) HeicMuat = import('./vendor/heic-to-1.6.7-csp.js').then((m) => m.heicTo).catch(() => { HeicMuat = null; throw new Error('Pengubah HEIC gagal dimuat. Periksa internet lalu coba lagi.'); });
  return HeicMuat;
}
// HEIC → JPG resolusi penuh (kualitas 92%). Safari bisa langsung; Chrome/Edge memakai heic-to.
async function heicKeJpg(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0);
    const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)); if (b && b.size > 1000) return b;
  } catch (e) { /* browser tidak bisa membaca HEIC → pakai heic-to */ }
  const h = await muatHeic();
  try { const out = await h({ blob: file, type: 'image/jpeg', quality: 0.92 }); if (!out || !out.size) throw new Error('kosong'); return out; }
  catch (e) { throw new Error('Foto HEIC ini tidak bisa diubah ke JPG. Coba ekspor ulang dari iPhone (Pengaturan › Kamera › Format › Paling Kompatibel).'); }
}
const BATAS_DOK = 50 * 1048576;
function tDok() {
  const ada = S.keg.length, grup = [];
  (S.galeri || []).forEach((x) => { let g = grup.find((y) => y.k.id === x.kegiatan.id); if (!g) { g = { k: x.kegiatan, item: [] }; grup.push(g); } g.item.push(x); });
  return `<div><h1>Dokumentasi</h1><p class="small muted">Foto &amp; video disimpan <b>asli</b> (tidak dikompres) dan tampil sebagai slide otomatis di Beranda peserta. Peserta bisa mengunduh satu per satu atau semuanya. Maks 50 MB per file (JPG, PNG, WebP, <b>HEIC iPhone</b>, MP4, MOV, WebM). Foto HEIC otomatis dibuatkan salinan JPG agar bisa dibuka di semua HP; file HEIC aslinya tetap disimpan.</p></div>
  ${ada ? `<form class="card" data-form="unggah" novalidate>
    <div class="grid2"><div><label class="lbl" for="dk">Kegiatan</label><select id="dk" name="kegiatan">${S.keg.map((k, i) => `<option value="${esc(k.id)}" ${k.id === S.dokKeg ? 'selected' : ''}>SSO ${esc(S.keg.length - i)} · ${esc(k.nama)} · ${esc(fmtTgl(k.tanggal))}</option>`).join('')}</select></div>
      <div><label class="lbl" for="dkt">Keterangan (untuk semua file ini)</label><input id="dkt" name="ket" maxlength="200" placeholder="mis. Pemanasan bersama sebelum futsal"></div></div>
    <label class="drop" for="dkf" id="drop">${I.img}<b>Pilih atau tarik foto/video ke sini</b><span class="small muted">Bisa banyak sekaligus</span>
      <input id="dkf" type="file" multiple accept="${TIPE_DOK.join(',')},.heic,.heif,.mov,.mp4" class="sr" data-input="dok-file"></label>
    <div id="antre" class="antre">${tAntre()}</div>
    <div id="err" class="err" role="alert" hidden></div>
    <button class="btn" type="submit" ${S.antre.some((a) => a.st === 'siap') ? '' : 'disabled'}>Unggah ${S.antre.filter((a) => a.st === 'siap').length || ''} file</button>
  </form>` : '<div class="card"><p class="muted">Buat kegiatan dulu di tab Absensi, lalu unggah dokumentasinya di sini.</p></div>'}
  ${grup.map((g) => `<div class="card"><div class="row between wrapx"><h2>SSO ${esc(g.k.no || '–')} · ${esc(g.k.nama)}</h2><span class="small muted">${g.item.length} file · ${esc(ukuranTeks(g.item.reduce((a, x) => a + Number(x.ukuran || 0), 0)))}</span></div>
    <div class="dokadm">${g.item.map((x) => `<div class="da"><img src="${esc(x.pratinjau)}" alt="" loading="lazy">${x.jenis === 'video' ? `<span class="slplay kecil">${I.play}</span>` : ''}
      <div class="dai"><div class="tiny muted" title="${esc(x.nama_file)}">${esc(x.nama_file)} · ${esc(ukuranTeks(x.ukuran))}</div>
        <input class="ket" data-input="dok-ket" data-id="${esc(x.id)}" maxlength="200" value="${esc(x.keterangan || '')}" placeholder="Keterangan…" aria-label="Keterangan ${esc(x.nama_file)}" ${S.admin.peran === 'pengurus' ? 'disabled' : ''}>
        ${S.admin.peran === 'pengurus' ? '' : `<button class="btn sm danger" data-act="dok-hapus" data-id="${esc(x.id)}">Hapus</button>`}</div></div>`).join('')}</div></div>`).join('')}`;
}
function tAntre() {
  if (!S.antre.length) return '';
  return S.antre.map((a, i) => `<div class="aq ${a.st}"><img src="${esc(a.pv || '')}" alt="" ${a.pv ? '' : 'hidden'}><div style="flex:1;min-width:0"><div class="small" style="font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.f.name)}</div>
    <div class="tiny muted">${esc(ukuranTeks(a.f.size))} · ${a.st === 'siap' ? 'siap diunggah' + (a.heic ? ' · HEIC + salinan JPG' : '') : a.st === 'proses' ? (a.tahap || 'menyiapkan pratinjau…') : a.st === 'naik' ? 'mengunggah ' + Math.round((a.p || 0) * 100) + '%' : a.st === 'ok' ? '✓ selesai' : '✕ ' + esc(a.err || 'gagal')}</div>
    ${a.st === 'naik' ? `<div class="prog"><i style="width:${Math.round((a.p || 0) * 100)}%"></i></div>` : ''}</div>${a.st === 'siap' || a.st === 'gagal' ? `<button type="button" class="iconbtn mini" data-act="antre-hapus" data-id="${i}" aria-label="Batalkan ${esc(a.f.name)}">${I.x}</button>` : ''}</div>`).join('');
}
function segarkanAntre() { const b = $('#antre'); if (b) b.innerHTML = tAntre(); const s2 = $('form[data-form=unggah] button[type=submit]'); if (s2) { const n = S.antre.filter((a) => a.st === 'siap').length; s2.disabled = !n || S.antre.some((a) => a.st === 'naik'); s2.textContent = 'Unggah ' + (n || '') + ' file'; } }
async function buatPratinjau(file) {
  const kanvas = (w, h) => { const sk = Math.min(1, 1280 / Math.max(w, h)); const c = document.createElement('canvas'); c.width = Math.round(w * sk); c.height = Math.round(h * sk); return c; };
  if (file.type.startsWith('image/')) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
    if (!bmp) throw new Error('Gambar tidak bisa dibaca. Pakai JPG/PNG.');
    const c = kanvas(bmp.width, bmp.height); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return { blob: await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82)), w: bmp.width, h: bmp.height };
  }
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('video')); setTimeout(() => rej(new Error('video')), 15000); });
    v.currentTime = Math.min(1, (v.duration || 2) / 2); await new Promise((res) => { v.onseeked = res; setTimeout(res, 4000); });
    const c = kanvas(v.videoWidth || 1280, v.videoHeight || 720); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    return { blob: await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82)), w: v.videoWidth, h: v.videoHeight };
  } catch (e) {
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 1280, 720); gr.addColorStop(0, '#0F5C4D'); gr.addColorStop(1, '#F08A4B'); x.fillStyle = gr; x.fillRect(0, 0, 1280, 720);
    x.fillStyle = '#fff'; x.font = 'bold 64px sans-serif'; x.textAlign = 'center'; x.fillText('▶ Video SSO', 640, 380);
    return { blob: await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85)), w: null, h: null };
  } finally { URL.revokeObjectURL(url); }
}
async function tambahKeAntre(files) {
  for (const f of files) {
    const m = mimeFile(f), a = { f, m, st: 'proses', heic: adalahHeic(m) }; S.antre.push(a);
    if (!TIPE_DOK.includes(m)) { a.st = 'gagal'; a.err = 'format tidak didukung (pakai JPG/PNG/WebP/HEIC/MP4/MOV/WebM)'; continue; }
    if (f.size > BATAS_DOK) { a.st = 'gagal'; a.err = 'lebih dari 50 MB'; continue; }
  }
  segarkanAntre();
  for (const a of S.antre.filter((x) => x.st === 'proses')) {
    try {
      let sumber = a.f.type === a.m ? a.f : new File([a.f], a.f.name, { type: a.m });
      if (a.heic) { a.tahap = 'mengubah HEIC ke JPG…'; segarkanAntre(); a.jpgBlob = await heicKeJpg(a.f); sumber = new File([a.jpgBlob], 'x.jpg', { type: 'image/jpeg' }); }
      const p = await buatPratinjau(sumber); a.pvBlob = p.blob; a.w = p.w; a.h = p.h; a.pv = URL.createObjectURL(p.blob); a.st = 'siap';
    } catch (e) { a.st = 'gagal'; a.err = e.message; }
    segarkanAntre();
  }
}
const namaAman = (n) => String(n).normalize('NFKD').replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '_').replace(/^\.+/, '').slice(-100) || 'file';
const uidAcak = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

function bintangBaca(v, sz = 18) { const n = Math.round(Number(v) || 0); return `<span class="bbaca" aria-label="${esc(angka(v, 1))} dari 5 bintang">${[1, 2, 3, 4, 5].map((b) => I.star(b <= n, sz)).join('')}</span>`; }
function tVote() {
  const ro = S.admin.peran === 'pengurus';
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1); const bulanDepan = isoLokal(d).slice(0, 7);
  const kartuPol = (P) => {
    const mx = Math.max(...P.jumlah), menang = mx ? P.jumlah.indexOf(mx) + 1 : null, seri = mx && P.jumlah.filter((x) => x === mx).length > 1;
    const r = menang ? rentangMinggu(P.bulan, menang) : null;
    let saran = r ? r.mulai : ''; if (r) { for (let x = keTanggal(r.mulai); isoLokal(x) <= r.selesai; x.setDate(x.getDate() + 1)) { if (x.getDay() === 6) { saran = isoLokal(x); break; } } }
    return `<div class="card">
      <div class="row between wrapx"><div><h2>Vote SSO ${esc(namaBulan(P.bulan))}</h2><p class="small muted">${esc(P.total)} dari ${esc(P.peserta_total)} anggota sudah memilih (${P.peserta_total ? Math.round((P.total / P.peserta_total) * 100) : 0}%)</p></div>
        <div class="row wrapx" style="gap:6px"><span class="pill ${P.buka ? 't-ok' : 't-bad'}">${P.buka ? 'Dibuka' : 'Ditutup'}</span>${ro ? '' : `<button class="btn sm ghost" data-act="pol-atur" data-id="${esc(P.id)}" data-buka="${P.buka ? '0' : '1'}">${P.buka ? 'Tutup vote' : 'Buka lagi'}</button>`}${S.admin.peran === 'admin' ? `<button class="btn sm danger" data-act="pol-hapus" data-id="${esc(P.id)}">Hapus</button>` : ''}</div></div>
      ${[1, 2, 3, 4].map((m) => { const n = P.jumlah[m - 1], pc = P.total ? Math.round((n / P.total) * 100) : 0; return `<div class="hbar lebar"><span>${m === menang ? '<b>★ ' : ''}Minggu ${m}${m === menang ? '</b>' : ''} <span class="tiny muted">${esc(rentangMinggu(P.bulan, m).teks)}</span></span><div class="prog"><i style="width:${pc}%;background:${m === menang ? 'var(--ok)' : 'var(--teal)'}"></i></div><span class="num" style="text-align:right">${n} · ${pc}%</span></div>`; }).join('')}
      ${seri ? '<p class="small" style="color:var(--warn);font-weight:700">Ada hasil seri. Diskusikan dengan BPH atau buka vote lebih lama.</p>' : ''}
      ${P.kegiatan_bulan_ini ? `<p class="small" style="background:var(--ok-bg);color:var(--ok);border-radius:10px;padding:10px 12px;font-weight:700">✓ Sudah dijadwalkan: ${esc(P.kegiatan_bulan_ini.nama)} · ${esc(fmtTgl(P.kegiatan_bulan_ini.tanggal, { weekday: 'long', day: 'numeric', month: 'long' }))}</p>`
        : (!ro && menang ? `<form data-form="jadwal" class="jadwal" novalidate><div class="small" style="font-weight:700">Jadwalkan dari hasil vote (minggu ke-${menang})</div>
          <div class="grid2"><div><label class="lbl" for="jt${P.id}">Tanggal</label><input id="jt${P.id}" name="tanggal" type="date" value="${saran}" min="${P.bulan}"></div><div><label class="lbl" for="jn${P.id}">Nama</label><input id="jn${P.id}" name="nama" maxlength="80" value="${esc('SSO ' + namaBulan(P.bulan))}"></div></div>
          <div id="err" class="err" role="alert" hidden></div><button class="btn sm" type="submit">Buat kegiatan</button><p class="tiny muted">Kegiatan langsung muncul di tab Absensi dan di menu Kehadiran peserta.</p></form>` : '')}
      <details${P.komentar.length ? ' open' : ''}><summary class="small" style="font-weight:700;cursor:pointer">Komentar (${P.komentar.length})</summary>
        ${P.komentar.length ? `<ul class="daftar" style="margin-top:8px">${P.komentar.map((c) => `<li class="orang"><div style="flex:1"><b>${esc(c.nama)}</b> <span class="tiny muted">${esc(c.bidang || '')} · pilih minggu ${esc(c.minggu)} · ${esc(fmtWaktu(c.waktu))}</span><div class="small">${esc(c.komentar)}</div></div></li>`).join('')}</ul>` : '<p class="small muted">Belum ada komentar.</p>'}</details>
    </div>`;
  };
  const kartuUl = (U) => `<div class="card">
    <div class="row between wrapx"><div><h2>SSO ${esc(U.no)} · ${esc(U.nama)}</h2><p class="small muted">${esc(fmtTgl(U.tanggal, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</p></div>
      <div style="text-align:right">${U.rata ? `<div style="font-size:26px;font-weight:800">${esc(angka(U.rata, 1))}<span class="small muted">/5</span></div>${bintangBaca(U.rata)}` : '<span class="small muted">Belum ada penilaian</span>'}</div></div>
    <p class="small muted">${esc(U.jumlah)} penilai dari ${esc(U.hadir)} yang hadir</p>
    ${U.jumlah ? [5, 4, 3, 2, 1].map((b) => { const n = U.sebaran[b - 1], pc = Math.round((n / U.jumlah) * 100); return `<div class="hbar mini2"><span>${b} ★</span><div class="prog"><i style="width:${pc}%;background:#F5B300"></i></div><span class="num" style="text-align:right">${n}</span></div>`; }).join('') : ''}
    <details${U.masukan.length ? ' open' : ''}><summary class="small" style="font-weight:700;cursor:pointer">Kritik &amp; saran (${U.masukan.length})</summary>
      ${U.masukan.length ? `<ul class="daftar" style="margin-top:8px">${U.masukan.map((c) => `<li class="orang"><div style="flex:1"><b>${c.nama ? esc(c.nama) : 'Anonim'}</b> <span class="tiny muted">${c.bidang ? esc(c.bidang) + ' · ' : ''}${esc(c.bintang)} ★ · ${esc(fmtWaktu(c.waktu))}</span><div class="small">${esc(c.kritik_saran)}</div></div></li>`).join('')}</ul>` : '<p class="small muted">Belum ada kritik &amp; saran.</p>'}</details>
  </div>`;
  return `<div><h1>Vote &amp; Ulasan</h1><p class="small muted">Vote jadwal membantu memastikan minimal 1 SSO setiap bulan. Ulasan bintang &amp; kritik saran muncul di tombol melayang Beranda peserta selama 60 hari setelah kegiatan.</p></div>
  <div class="panel">
    <div style="display:flex;flex-direction:column;gap:14px">
      <h2 style="margin-top:4px">Vote jadwal</h2>
      ${ro ? '' : `<form class="card" data-form="polling" novalidate><div class="row wrapx" style="gap:8px;align-items:flex-end"><div style="flex:1;min-width:160px"><label class="lbl" for="pbln">Buka vote untuk bulan</label><input id="pbln" name="bulan" type="month" value="${bulanDepan}" min="${isoLokal().slice(0, 7)}"></div><button class="btn" type="submit">Buka vote</button></div>
        <p class="tiny muted">Peserta memilih minggu ke-1 sampai ke-4 lewat tombol melayang di Beranda. Jumlah suara terlihat peserta; komentar hanya terlihat petugas.</p><div id="err" class="err" role="alert" hidden></div></form>`}
      ${S.pol.length ? S.pol.map(kartuPol).join('') : '<div class="card"><p class="muted small">Belum ada vote.</p></div>'}
    </div>
    <div style="display:flex;flex-direction:column;gap:14px">
      <h2 style="margin-top:4px">Ulasan kegiatan</h2>
      ${S.ul.length ? S.ul.map(kartuUl).join('') : '<div class="card"><p class="muted small">Belum ada kegiatan yang selesai.</p></div>'}
    </div>
  </div>`;
}

function tStatistik() {
  const s = S.stat || {}; const n = s.diskrining_bulan_ini || 0;
  const pct = (v) => n ? Math.round((v / n) * 100) : 0;
  const cukup = n >= 5;
  const row = (l, v, warna) => `<div class="hbar"><span>${esc(l)}</span><div class="prog"><i style="width:${cukup ? pct(v) : 0}%;background:${warna}"></i></div><span class="num" style="text-align:right">${cukup ? pct(v) + '%' : '–'}</span></div>`;
  const pb = s.per_bulan || []; const maxp = Math.max(1, ...pb.map((x) => x.peserta));
  return `<div><h1>Statistik program</h1><p class="small muted">Data agregat tanpa identitas · bulan ${esc(new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }))}</p></div>
  <div class="grid3"><div class="stat"><b>${esc(s.total_peserta || 0)}</b><span class="small muted">Peserta terdaftar</span></div><div class="stat"><b>${esc(n)}</b><span class="small muted">Diskrining bulan ini</span></div><div class="stat"><b>${s.total_peserta ? Math.round((n / s.total_peserta) * 100) : 0}%</b><span class="small muted">Cakupan skrining</span></div></div>
  <div class="panel"><div class="card"><h2>Temuan bulan ini</h2>
    ${cukup ? '' : '<p class="small" style="background:var(--warm);border-radius:12px;padding:10px">Persentase baru ditampilkan bila ≥5 peserta diskrining, agar tidak ada peserta yang bisa dikenali.</p>'}
    ${row('Tensi normal', s.td_normal || 0, 'var(--ok)')}${row('Tensi sedikit tinggi', s.td_sedikit_tinggi || 0, '#E0A33A')}${row('Tensi ≥140/90', s.td_tinggi || 0, 'var(--bad)')}
    ${row('IMT di atas normal', s.imt_lebih || 0, '#E0A33A')}${row('PAR-Q+ ada “ya”', s.parq_ya || 0, 'var(--muted)')}${row('Olahraga ditunda', s.tunda || 0, 'var(--bad)')}</div>
  <div class="card"><h2>Peserta diskrining per bulan</h2>${pb.length ? pb.map((x) => `<div class="hbar"><span>${esc(fmtTgl(x.bulan + '-01', { month: 'short', year: '2-digit' }))}</span><div class="prog"><i style="width:${Math.round((x.peserta / maxp) * 100)}%"></i></div><span style="text-align:right">${esc(x.peserta)}</span></div>`).join('') : '<p class="muted small">Belum ada data.</p>'}
    <p class="tiny muted">Bandingkan dengan target proker: partisipasi ≥50% pengurus aktif setiap bulan.</p></div></div>`;
}

function tAyat() {
  return `<div><h1>Ayat harian</h1><p class="small muted">Ayat aktif tampil bergiliran setiap hari di halaman peserta. Cantumkan terjemahan yang dipakai; kutip singkat saja.</p></div>
  <div class="panel"><form class="card" data-form="ayat" novalidate><h2>Tambah ayat</h2>
    <div><label class="lbl" for="at">Teks ayat</label><textarea id="at" name="teks" maxlength="500" required></textarea></div>
    <div><label class="lbl" for="ar">Referensi</label><input id="ar" name="ref" maxlength="60" placeholder="mis. Roma 12:1" required></div>
    <div id="err" class="err" role="alert" hidden></div><button class="btn" type="submit">Tambah</button></form>
  <div class="card"><h2>${S.ayatAdmin.length} ayat</h2>${S.ayatAdmin.map((a) => `<div class="row between" style="align-items:flex-start;border-bottom:1px solid var(--line);padding-bottom:10px"><div><p class="small">“${esc(a.teks)}”</p><p class="tiny" style="font-weight:700;color:var(--orange-ink)">${esc(a.referensi)}</p></div><button class="btn sm danger" data-act="hapus-ayat" data-id="${esc(a.id)}">Hapus</button></div>`).join('')}</div></div>`;
}

/* ---------- modal ---------- */
function modal(html) { const m = $('#modal'); m.className = 'modal'; m.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; m.hidden = false; const f = m.querySelector('button, input'); if (f) f.focus(); }
function tutupModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') tutupModal(); });
document.addEventListener('click', (e) => {
  const lb = $('#lb'); if (!lb || !lb.contains(e.target)) return;
  const el = e.target.closest('[data-act]'); if (!el) { if (e.target === lb) tutupLightbox(); return; }
  if (el.dataset.act === 'lb-demo') e.preventDefault();
  const f = AKSI[el.dataset.act]; if (f) { if (el.tagName === 'BUTTON') e.preventDefault(); f(el); }
});
document.addEventListener('keydown', (e) => {
  if ($('#lb')) { if (e.key === 'Escape') tutupLightbox(); else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') AKSI['lb-geser']({ dataset: { id: e.key === 'ArrowRight' ? '1' : '-1' } }); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) tutupModal(); else if (e.key === 'Escape' && S.fabBuka) { S.fabBuka = false; gambarFab(); } });
function kartuKode(nama, kode, pin, judul) {
  modal(`<h2>${esc(judul)}</h2><p class="small muted">Tulis di kartu peserta atau tunjukkan langsung. <b>PIN hanya ditampilkan sekali ini.</b></p>
  <div class="card" style="background:var(--soft);box-shadow:none"><div class="row">${LOGO(36, false)}<b>${esc(nama)}</b></div>
    <div class="grid2"><div><div class="tiny muted">Kode peserta</div><div class="bigcode" style="font-size:22px">${esc(kode)}</div></div><div><div class="tiny muted">PIN</div><div class="bigcode" style="font-size:22px">${esc(pin)}</div></div></div></div>
  <div class="row wrapx"><button class="btn" data-act="salin" data-teks="${esc('SSO Health360 — ' + nama + ' · Kode: ' + kode + ' · PIN: ' + pin)}">Salin</button><button class="btn ghost" data-act="tutup">Selesai</button></div>`);
}

/* =====================================================================
   AKSI
   ===================================================================== */
function sibuk(btn, on, teks) { if (!btn) return; if (on) { btn.dataset.t = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin" aria-hidden="true"></span> ' + esc(teks || 'Memproses…'); } else { btn.disabled = false; if (btn.dataset.t) btn.innerHTML = btn.dataset.t; } }
function salah(form, msg) { const e = form.querySelector('#err'); if (e) { e.textContent = msg; e.hidden = !msg; } }
async function salin(teks, pesan) { try { await navigator.clipboard.writeText(teks); toast(pesan); } catch (e) { toast('Tidak bisa menyalin otomatis. Salin manual, ya.'); } }

function gantiAyat() { const v = $('.verse', app); if (v) v.outerHTML = kartuAyat(true); }
async function keluarPeserta(msg) { tutupLightbox(); clearTimeout(slideTimer); const ai = $('#ai'); if (ai) ai.remove(); const ifs = $('#infoSheet'); if (ifs) ifs.remove(); S.info = null; S.infoPopupSudah = new Set(); S.aiBuka = false; S.aiChat = []; S.aiMode = null; S.aiSibuk = false; document.body.style.overflow = ''; const t = S.token; S.token = null; S.data = null; S.absenSaya = null; S.inter = null; S.galeri = null; S.fabBuka = false; S.fabTab = null; S.fixThumb = false; S.hadirMode = 'sso'; S.tips = {}; S.open = null; store.set('sso_t', null); if (t) api.pesertaLogout(t); toast(msg || 'Kamu sudah keluar. Sampai jumpa di SSO berikutnya!'); ke('masuk'); }
async function keluarPetugas(msg) { await api.adminLogout(); S.admin = null; S.list = []; S.pins = null; S.galeri = null; S.antre = []; S.pinBaru = null; S.versiPin = null; S.absen = []; S.rekap = []; toast(msg || 'Petugas sudah keluar.'); ke('petugas'); }

const AKSI = {
  'muat-ulang': () => location.reload(),
  'lihat-pin': () => { S.showPin = !S.showPin; const i = $('#pin'); i.type = S.showPin ? 'text' : 'password'; const b = $('[data-act=lihat-pin]'); b.setAttribute('aria-pressed', S.showPin); b.setAttribute('aria-label', S.showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'); },
  'ayat-prev': () => { S.off = Math.max(-30, S.off - 1); S.amin = false; gantiAyat(); },
  'ayat-next': () => { if (S.off < 0) { S.off++; S.amin = false; gantiAyat(); } },
  'amin': () => { S.amin = !S.amin; gantiAyat(); if (S.amin) { toast('Amin. Tuhan memberkati harimu!'); konfeti($('[data-act=amin]', app), true); } },
  'salin-ayat': () => { const x = ayatKini(); if (x) salin('“' + x.a.teks + '” — ' + x.a.referensi, 'Ayat disalin — siap dibagikan.'); },
  'buka': (el) => {
    const id = el.dataset.id; S.open = S.open === id ? null : id;
    $$('.res[aria-expanded=true]', app).forEach((b) => { b.setAttribute('aria-expanded', 'false'); const d = b.querySelector('.det'); if (d) d.remove(); });
    if (S.open) { const ls = S.data.skrining[S.data.skrining.length - 1]; const k = hasilKartu(ls, S.data.jk, umurPada(S.data.tanggal_lahir, ls.tanggal)).find((x) => x.id === id); el.setAttribute('aria-expanded', 'true'); el.insertAdjacentHTML('beforeend', `<div class="det up" style="animation-duration:.3s">${esc(k.k[3])}</div>`); }
  },
  'tip': (el) => { const id = el.dataset.id; S.tips[id] = !S.tips[id]; if (S.tips[id]) konfeti(el, true); el.setAttribute('aria-pressed', S.tips[id]); el.closest('.tip').classList.toggle('on', S.tips[id]); const n = Object.values(S.tips).filter(Boolean).length; const p = el.closest('.card').querySelector('.tiny.muted'); if (p) p.textContent = 'Centang yang ingin kamu coba minggu ini · ' + n + ' dipilih.'; if (S.tips[id]) toast('Mantap! Kita cek bareng di SSO berikutnya.'); },
  'metrik': (el) => { S.metric = el.dataset.id; render(true); },
  'ajak': () => salin('Yuk ikut Sukacita Olahraga (SSO) PMKP bulan depan! Olahraga bareng + cek kesehatan gratis.', 'Ajakan disalin. Kirim ke temanmu!'),
  'edu': (el) => { S.eduCat = el.dataset.id; render(true); },
  'keluar': () => keluarPeserta(),
  'keg-lihat': (el) => { S.kegLihat = Number(el.dataset.id); render(true); },
  'sl-suara': () => { const v = vidAktif(); S.suara = v ? v.muted : !S.suara; if (v) { v.muted = !S.suara; if (v.paused) v.play().catch(() => {}); } gambarSuara(v); },
  'ai-buka': () => bukaAI(),
  'ai-tanya': (el) => bukaAI(el.dataset.teks),
  'ai-tutup': () => tutupAI(),
  'ai-baru': () => { S.aiChat = []; bukaAI(); },
  'agen': (el) => {
    const g = el.dataset.id || ''; if ($('#ai')) tutupAI();
    if (g.startsWith('fab:')) { S.fabBuka = true; S.fabTab = g.slice(4); if (rute() !== 'beranda') return ke('beranda'); gambarFab(); return; }
    const [h, t] = g.split('#'); S.sorot = t || null; ke(h);
  },
  'lb-buka': (el) => { S.lb = Number(el.dataset.id); lightbox(); },
  'lb-tutup': () => tutupLightbox(),
  'lb-geser': (el) => { const g = S.galeri || [], i = g.findIndex((x) => x.id === S.lb); S.lb = g[(i + Number(el.dataset.id) + g.length) % g.length].id; lightbox(); },
  'lb-demo': () => toast('Mode demo: unduhan asli tersedia di versi online.'),
  'sl-geser': (el) => keSlide(S.slide + Number(el.dataset.id)),
  'sl-ke': (el) => keSlide(Number(el.dataset.id)),
  'zip': (el) => unduhZip(el.dataset.id, el),
  'fab': () => { S.fabBuka = !S.fabBuka; S.fabPilih = null; S.fabBintang = null; gambarFab(); if (S.fabBuka) { const b = $('.fabpanel button', app); if (b) b.focus(); } else { const b = $('.fab', app); if (b) b.focus(); } },
  'fab-tab': (el) => { S.fabTab = el.dataset.id; gambarFab(); },
  'fab-minggu': (el) => { S.fabPilih = Number(el.dataset.id); gambarFab(); const b = $(`.op[data-id="${el.dataset.id}"]`, app); if (b) b.focus(); },
  'fab-bintang': (el) => { S.fabBintang = Number(el.dataset.id); gambarFab(); const b = $(`.bt[data-id="${el.dataset.id}"]`, app); if (b) { b.focus(); b.classList.add('pop'); } },
  'fab-kirim-vote': async (el) => {
    const P = S.inter.polling, m = S.fabPilih || P.pilihan_saya; if (!m) return toast('Pilih minggunya dulu, ya.');
    sibuk(el, true, 'Mengirim…');
    try { const r = await api.pesertaVote(S.token, P.id, m, ($('#fk', app) || {}).value || ''); if (!r.ok) { toast(r.pesan); sibuk(el, false); return; }
      S.inter.polling = Object.assign({}, r.polling, { pilihan_saya: m, komentar_saya: (($('#fk', app) || {}).value || '').trim() || null }); S.fabPilih = null; gambarFab(); toast('Terima kasih! Vote minggu ke-' + m + ' tersimpan.'); konfeti($('#fab', app)); }
    catch (e) { toast(e.message); sibuk(el, false); }
  },
  'fab-kirim-nilai': async (el) => {
    const K = S.inter.kegiatan, b = S.fabBintang || K.bintang_saya; if (!b) return toast('Pilih jumlah bintang dulu, ya.');
    const kr = (($('#fkr', app) || {}).value || '').trim(), an = !!(($('#fan', app) || {}).checked);
    sibuk(el, true, 'Mengirim…');
    try { const r = await api.pesertaUlas(S.token, K.id, b, kr, an); if (!r.ok) { toast(r.pesan); sibuk(el, false); return; }
      Object.assign(K, { bintang_saya: b, kritik_saran_saya: kr || null, anonim_saya: an }); S.fabBintang = null;
      if (S.inter.polling && !S.inter.polling.pilihan_saya) S.fabTab = 'vote'; gambarFab(); toast('Terima kasih atas penilaianmu! 🙏'); konfeti($('#fab', app)); }
    catch (e) { toast(e.message); sibuk(el, false); }
  },
  'hadir-mode': (el) => { S.hadirMode = el.dataset.id; render(true); },
  'sel-ket': (el) => {
    const a = S.absenSaya; const k = a && a.kegiatan[Number(el.dataset.i)]; if (!k) return;
    const x = detailKeg(a, k).find((y) => String(y.n) === el.dataset.n); if (!x) return;
    toast(namaDepan(x.nama) + ' · SSO ' + k.no + ': ' + STATUS_HADIR[x.status].label + (x.keterangan ? ' — ' + x.keterangan : x.status === 'A' ? ' (tanpa keterangan)' : ''));
  },
  'form-massal': () => { S.formMassal = !S.formMassal; S.formTambah = false; $('#tab').innerHTML = tPeserta(); const t = $('#mas'); if (t) t.focus(); },
  'pin-tampil': async (el) => {
    if (S.pins) { S.pins = null; $('#tab').innerHTML = tPeserta(); return; }
    sibuk(el, true, 'Membuka…');
    try { S.pins = await api.daftarPin(); $('#tab').innerHTML = tPeserta(); clearTimeout(S.pinTimer); S.pinTimer = setTimeout(() => { S.pins = null; if (S.tab === 'peserta' && $('#tab')) $('#tab').innerHTML = tPeserta(); }, 120000); }
    catch (e) { toast(e.message); sibuk(el, false); }
  },
  'salin-pin': (el) => { const p = S.list.find((x) => x.id === el.dataset.id); if (p && S.pins) salin('SSO Health360 — ' + p.nama_lengkap + ' · Kode: ' + p.kode + ' · PIN: ' + S.pins[p.id], 'Kode & PIN ' + namaDepan(p.nama_lengkap) + ' disalin.'); },
  'antre-hapus': (el) => { const a = S.antre[Number(el.dataset.id)]; if (a && a.pv) URL.revokeObjectURL(a.pv); S.antre.splice(Number(el.dataset.id), 1); segarkanAntre(); },
  'dok-hapus': (el) => { modal(`<h2>Hapus file ini?</h2><p class="muted">File asli dan pratinjaunya dihapus permanen dari penyimpanan. Peserta tidak bisa mengunduhnya lagi.</p><div class="row wrapx"><button class="btn danger" data-act="dok-hapus-ya" data-id="${esc(el.dataset.id)}">Ya, hapus</button><button class="btn ghost" data-act="tutup">Batal</button></div>`); },
  'dok-hapus-ya': async (el) => { sibuk(el, true, 'Menghapus…'); try { await api.hapusDok(Number(el.dataset.id)); tutupModal(); toast('File dihapus.'); S.galeri = null; muatTab(); } catch (e) { toast(e.message); sibuk(el, false); } },
  'pol-atur': async (el) => { sibuk(el, true, '…'); try { await api.aturPolling(Number(el.dataset.id), el.dataset.buka === '1'); toast(el.dataset.buka === '1' ? 'Vote dibuka lagi.' : 'Vote ditutup.'); muatTab(); } catch (e) { toast(e.message); sibuk(el, false); } },
  'pol-hapus': (el) => { modal(`<h2>Hapus vote ini?</h2><p class="muted">Semua suara dan komentar pada vote ini ikut terhapus.</p><div class="row wrapx"><button class="btn danger" data-act="pol-hapus-ya" data-id="${esc(el.dataset.id)}">Ya, hapus</button><button class="btn ghost" data-act="tutup">Batal</button></div>`); },
  'pol-hapus-ya': async (el) => { sibuk(el, true, 'Menghapus…'); try { await api.hapusPolling(Number(el.dataset.id)); tutupModal(); toast('Vote dihapus.'); muatTab(); } catch (e) { toast(e.message); sibuk(el, false); } },
  'absen-cepat': () => {
    const k = S.keg.find((x) => x.id === S.kegPilih); if (!k) return;
    const L = S.absen.slice().sort((a, b) => (a.bidang || '~').localeCompare(b.bidang || '~') || a.nama_lengkap.localeCompare(b.nama_lengkap));
    modal(`<div class="row between"><h2>⚡ Absen cepat</h2><button class="iconbtn" data-act="tutup" aria-label="Tutup">${I.x}</button></div>
      <p class="small muted">${esc(k.nama)} · ${esc(fmtTgl(k.tanggal))}. Centang yang <b>hadir</b>. Yang tidak dicentang: Hadir → Alpa otomatis, Sakit/Izin tetap.</p>
      <div class="row wrapx" style="gap:6px"><button class="btn sm ghost" data-act="ac-semua">Centang semua</button><button class="btn sm ghost" data-act="ac-kosong">Kosongkan</button><input id="acCari" placeholder="Cari nama…" style="flex:1;min-width:140px;min-height:40px" aria-label="Cari nama"></div>
      <div class="aclist">${L.map((r) => `<label class="acrow" data-nama="${esc((r.nama_lengkap + ' ' + (r.bidang || '')).toLowerCase())}"><input type="checkbox" value="${esc(r.id)}" ${r.status === 'H' ? 'checked' : ''}><span class="acnm"><b>${esc(r.nama_lengkap)}</b><small>${esc(r.bidang || '–')}</small></span>${r.status === 'S' || r.status === 'I' ? labelStatus(r.status, false) : ''}</label>`).join('')}</div>
      <div class="row between wrapx" style="position:sticky;bottom:0;background:var(--card);padding-top:8px"><b id="acHitung"></b><button class="btn" data-act="ac-simpan">Simpan absensi</button></div>`);
    hitungAc();
  },
  'ac-semua': () => { $$('#modal .acrow').forEach((r) => { if (!r.hidden) r.querySelector('input').checked = true; }); hitungAc(); },
  'ac-kosong': () => { $$('#modal .acrow').forEach((r) => { if (!r.hidden) r.querySelector('input').checked = false; }); hitungAc(); },
  'ac-simpan': async (el) => {
    const ids = $$('#modal .acrow input:checked').map((x) => x.value);
    sibuk(el, true, 'Menyimpan…');
    try { const r = await api.absenCepat(S.kegPilih, ids); tutupModal(); toast('Absensi tersimpan: ' + r.hadir + ' hadir.'); S.absen = await api.absensi(S.kegPilih); S.rekap = await api.rekapKehadiran(); S.keg = await api.daftarKegiatan(); $('#tab').innerHTML = tAbsensi(); }
    catch (e) { toast(e.message); sibuk(el, false); }
  },
  'abs-mode': async (el) => { S.absMode = el.dataset.id; const box = $('#tab'); box.innerHTML = '<div class="boot">Memuat…</div>'; try { await muatAbsensi(); box.innerHTML = tAbsensi(); } catch (e) { box.innerHTML = `<div class="err">${esc(e.message)}</div>`; } },
  'abs-bidang': (el) => { S.absBidang = el.dataset.id; $('#tab').innerHTML = tAbsensi(); },
  'keg-pilih': async (el) => { S.kegPilih = Number(el.dataset.id) || el.dataset.id; const box = $('#tab'); try { S.absen = await api.absensi(S.kegPilih); box.innerHTML = tAbsensi(); } catch (e) { toast(e.message); } },
  'hadir-set': async (el) => {
    const pid = el.dataset.id, st = el.dataset.st; const r = S.absen.find((x) => x.id === pid); if (!r || (r.status === st && !(st === 'A' && !r.otomatis))) return;
    const inp = $(`input.ket[data-id="${pid}"]`, app); const ketKini = inp ? inp.value.trim() : '';
    try { await gantiStatus(pid, st, st === 'H' ? '' : ketKini); if (st === 'S' || st === 'I') { const i2 = $(`input.ket[data-id="${pid}"]`, app); if (i2 && !i2.value) i2.focus(); } }
    catch (e) { toast(e.message); }
  },
  'salin-tidak-hadir': () => {
    const k = S.keg.find((x) => x.id === S.kegPilih); if (!k) return;
    const t = S.absen.filter((r) => r.status !== 'H');
    salin(k.nama + ' (' + fmtTgl(k.tanggal) + ')\nBelum hadir:\n' + t.map((r, i) => (i + 1) + '. ' + r.nama_lengkap + (r.bidang ? ' (' + r.bidang + ')' : '') + ' — ' + STATUS_HADIR[r.status].label + (r.keterangan ? ': ' + r.keterangan : '')).join('\n'), 'Daftar disalin. Siap dikirim ke grup.');
  },
  'salin-pengingat': () => {
    const L = S.rekap.filter((r) => r.alpa >= 2);
    if (!L.length) return toast('Belum ada yang alpa 2 kali atau lebih. Puji Tuhan!');
    salin('Shalom teman-teman! 🙌 Kami rindu kalian di Sukacita Olahraga (SSO) PMKP.\n' + L.map((r, i) => (i + 1) + '. ' + r.nama_lengkap + (r.bidang ? ' (' + r.bidang + ')' : '') + ' — hadir ' + r.hadir + '/' + r.total).join('\n') + '\nYuk hadir di SSO berikutnya, bergerak bersama dalam sukacita! (Ibrani 10:24–25)', 'Pesan pengingat disalin.');
  },
  'hapus-keg-tanya': (el) => { const k = S.keg.find((x) => String(x.id) === el.dataset.id); if (!k) return; modal(`<h2>Hapus ${esc(k.nama)}?</h2><p class="muted">Seluruh catatan kehadiran kegiatan ini ikut terhapus. Hasil skrining peserta tidak terhapus.</p><div class="row wrapx"><button class="btn danger" data-act="hapus-keg" data-id="${esc(k.id)}">Ya, hapus</button><button class="btn ghost" data-act="tutup">Batal</button></div>`); },
  'hapus-keg': async (el) => { sibuk(el, true, 'Menghapus…'); try { await api.hapusKegiatan(Number(el.dataset.id)); tutupModal(); S.kegPilih = null; toast('Kegiatan dihapus.'); muatTab(); } catch (e) { toast(e.message); sibuk(el, false); } },
  'unduh-pdf': async (el) => {
    sibuk(el, true, 'Membuat PDF…');
    try { const r = await api.unduhPdf(S.token); if (!r.ok) { toast(r.pesan); return; } await unduhBlob(r.blob, r.nama); toast('PDF diunduh. Cek folder Unduhan.'); }
    catch (e) { toast(e.message); } finally { sibuk(el, false); }
  },
  'kirim-pdf': async (el) => {
    sibuk(el, true, 'Mengirim…');
    try { const r = await api.kirimPdfPeserta(S.token); if (r.status === 'sesi') return keluarPeserta(r.pesan); toast((PESAN_KIRIM[r.status] || (() => r.pesan || 'Gagal mengirim. Coba unduh PDF.'))(r)); }
    catch (e) { toast(e.message); } finally { sibuk(el, false); }
  },
  'hapus-email': async (el) => {
    sibuk(el, true, 'Menghapus…');
    try { const r = await api.pesertaSimpanEmail(S.token, '', false); if (!r.ok) { toast(r.pesan); sibuk(el, false); return; } S.data.email = null; toast('Email dihapus. Hasil tidak lagi dikirim ke email.'); render(true); }
    catch (e) { toast(e.message); sibuk(el, false); }
  },
  'hapus-foto': async (el) => {
    sibuk(el, true, '…');
    try { const r = await api.pesertaSimpanFoto(S.token, null, null); if (!r.ok) { toast(r.pesan); sibuk(el, false); return; } S.data.foto = null; S.absenSaya = null; toast('Foto dihapus.'); render(true); }
    catch (e) { toast(e.message); sibuk(el, false); }
  },
  'keluar-petugas': () => keluarPetugas(),
  'tab': (el) => { S.tab = el.dataset.id; S.formTambah = false; render(); },
  'form-tambah': () => { S.formTambah = !S.formTambah; S.formMassal = false; $('#tab').innerHTML = tPeserta(); const n = $('#nm'); if (n) n.focus(); },
  'ke-skrining': (el) => { tutupModal(); S.pilih = el.dataset.id; S.tab = 'skrining'; render(); },
  'tutup': () => tutupModal(),
  'salin': (el) => salin(el.dataset.teks, 'Disalin.'),
  'detail': async (el) => {
    const p = S.list.find((x) => x.id === el.dataset.id); if (!p) return;
    modal(`<h2>${esc(p.nama_lengkap)}</h2><p class="small muted">Memuat riwayat…</p>`);
    try {
      const r = await api.riwayat(p.id);
      modal(`<div class="row between"><div><h2>${esc(p.nama_lengkap)}</h2><p class="small muted"><span class="kode">${esc(p.kode)}</span>${S.pins && S.pins[p.id] ? ' · PIN <span class="kode">' + esc(S.pins[p.id]) + '</span>' : ''} · ${esc(p.bidang || 'Bidang –')} · ${p.jenis_kelamin === 'P' ? 'Perempuan' : 'Laki-laki'}${p.tanggal_lahir ? ' · ' + esc(umurPada(p.tanggal_lahir)) + ' th' : ''}${p.terkunci ? ' · <b style="color:var(--bad)">login terkunci</b>' : ''}</p></div><button class="iconbtn" data-act="tutup" aria-label="Tutup">✕</button></div>
      ${r.length ? `<div style="overflow-x:auto"><table><thead><tr><th>Tanggal</th><th class="num">Tensi</th><th class="num">Nadi</th><th class="num">IMT</th><th class="num">LP</th><th class="num">LiLA</th><th>Status</th></tr></thead><tbody>${r.map((s) => `<tr><td>${esc(fmtTgl(s.tanggal))}</td><td class="num">${esc(s.sistolik)}/${esc(s.diastolik)}</td><td class="num">${esc(s.nadi ?? '–')}</td><td class="num">${esc(angka(imtDari(s), 1))}</td><td class="num">${esc(angka(s.lingkar_pinggang_cm, 0))}</td><td class="num">${esc(s.lingkar_lengan_cm ? angka(s.lingkar_lengan_cm, 1) : '–')}</td><td>${esc(s.status_olahraga)}${s.parq_ada_ya ? ' · PAR-Q+' : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Belum ada riwayat skrining.</p>'}
      <details class="ubah"><summary class="small" style="font-weight:700;cursor:pointer">Ubah nama, bidang, atau jenis kelamin</summary>
        <form data-form="ubah" data-id="${esc(p.id)}" novalidate style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
          <div><label class="lbl" for="un">Nama lengkap</label><input id="un" name="nama" maxlength="100" value="${esc(p.nama_lengkap)}"></div>
          <div><label class="lbl" for="ub">Bidang</label><input id="ub" name="bidang" maxlength="40" list="daftarBidang" value="${esc(p.bidang || '')}">${datalistBidang()}</div>
          <div><label class="lbl" for="uw">Nomor WhatsApp</label><input id="uw" name="wa" type="tel" inputmode="tel" maxlength="20" placeholder="081234567890" value="${p.no_wa ? '0' + esc(p.no_wa.slice(2)) : ''}"></div>
          <div class="seg"><label><input type="radio" name="jk" value="L" ${p.jenis_kelamin === 'L' ? 'checked' : ''}> Laki-laki</label><label><input type="radio" name="jk" value="P" ${p.jenis_kelamin === 'P' ? 'checked' : ''}> Perempuan</label></div>
          <div id="err" class="err" role="alert" hidden></div><button class="btn sm" type="submit">Simpan perubahan</button></form></details>
      <div class="row wrapx"><button class="btn" data-act="ke-skrining" data-id="${esc(p.id)}">Input skrining</button><button class="btn ghost" data-act="reset-pin" data-id="${esc(p.id)}">Atur ulang PIN</button>
      ${S.admin.peran === 'admin' ? `<button class="btn danger" data-act="hapus-tanya" data-id="${esc(p.id)}">Hapus peserta</button>` : ''}</div>`);
    } catch (e) { modal(`<p class="err">${esc(e.message)}</p><button class="btn ghost" data-act="tutup">Tutup</button>`); }
  },
  'reset-pin': async (el) => { const p = S.list.find((x) => x.id === el.dataset.id); sibuk(el, true); try { const r = await api.resetPin(p.id); if (S.pins) S.pins[p.id] = r.pin; kartuKode(p.nama_lengkap, p.kode, r.pin, 'PIN baru dibuat'); S.list = await api.daftarPeserta(S.cari); } catch (e) { toast(e.message); sibuk(el, false); } },
  'hapus-tanya': (el) => { const p = S.list.find((x) => x.id === el.dataset.id); modal(`<h2>Hapus ${esc(p.nama_lengkap)}?</h2><p class="muted">Semua riwayat skrining dan jawaban kuesioner peserta ini ikut terhapus permanen. Lakukan hanya atas permintaan peserta.</p><div class="row wrapx"><button class="btn danger" data-act="hapus" data-id="${esc(p.id)}">Ya, hapus permanen</button><button class="btn ghost" data-act="tutup">Batal</button></div>`); },
  'hapus': async (el) => { sibuk(el, true, 'Menghapus…'); try { await api.hapusPeserta(el.dataset.id); tutupModal(); toast('Peserta dan datanya sudah dihapus.'); muatTab(); } catch (e) { toast(e.message); sibuk(el, false); } },
  'hapus-ayat': async (el) => { sibuk(el, true, '…'); try { await api.hapusAyat(Number(el.dataset.id)); S.ayat = await api.ayat(); muatTab(); toast('Ayat dihapus.'); } catch (e) { toast(e.message); sibuk(el, false); } }
};
app.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (!el || el.disabled) return; if (el.tagName === 'A') return; e.preventDefault(); const f = AKSI[el.dataset.act]; if (f) f(el); });
$('#modal').addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (!el || el.disabled) return; e.preventDefault(); const f = AKSI[el.dataset.act]; if (f) f(el); });

let cariTimer;
app.addEventListener('input', (e) => {
  if (e.target.dataset.input === 'cari') { clearTimeout(cariTimer); const v = e.target.value; cariTimer = setTimeout(async () => { S.cari = v.trim().slice(0, 60); try { S.list = await api.daftarPeserta(S.cari); const pos = e.target.selectionStart; $('#tab').innerHTML = tPeserta(); const c = $('#cari'); c.focus(); c.setSelectionRange(pos, pos); } catch (er) { toast(er.message); } }, 350); }
  if (e.target.closest('form[data-form=skrining]')) pratinjau();
  if (e.target.id === 'mas') { const m = bacaMassal(e.target.value); const pv = $('#masPv'); if (pv) pv.innerHTML = m.n ? `<b>${m.hasil.length}</b> anggota siap disimpan${m.salahB.length ? ` · <span style="color:var(--bad)">baris ${esc(m.salahB.slice(0, 8).join(', '))}${m.salahB.length > 8 ? '…' : ''} belum sesuai format</span>` : ''}` : 'Belum ada baris.'; }
  if (e.target.dataset.input === 'abs-cari') { clearTimeout(cariTimer); const v = e.target.value; cariTimer = setTimeout(() => { S.absCari = v.trim().slice(0, 60); const pos = e.target.selectionStart; $('#tab').innerHTML = tAbsensi(); const c = $('input[data-input=abs-cari]'); if (c) { c.focus(); c.setSelectionRange(pos, pos); } }, 300); }
  if (e.target.id === 'pin' || e.target.classList.contains('pinin')) e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
  if (e.target.dataset.input === 'lihat-pin-baru') $$('.pinin', app).forEach((x) => { x.type = e.target.checked ? 'text' : 'password'; });
});
app.addEventListener('change', async (e) => {
  if (e.target.closest('form[data-form=skrining]')) pratinjau();
  if (e.target.dataset.input === 'dok-file') { const fs = Array.from(e.target.files || []); e.target.value = ''; if (fs.length) tambahKeAntre(fs); return; }
  if (e.target.dataset.input === 'dok-ket') { try { await api.ubahKetDok(Number(e.target.dataset.id), e.target.value.trim()); toast('Keterangan tersimpan.'); } catch (er) { toast(er.message); } return; }
  if (e.target.id === 'dk') { S.dokKeg = Number(e.target.value); return; }
  if (e.target.dataset.input === 'ket') {
    const pid = e.target.dataset.id; const r = S.absen.find((x) => x.id === pid); if (!r) return;
    const v = e.target.value.trim(); if ((r.keterangan || '') === v) return;
    const st = r.status === 'H' && v ? 'I' : r.status;
    try { await gantiStatus(pid, st, v); toast('Keterangan ' + namaDepan(r.nama_lengkap) + ' tersimpan' + (st !== r.status ? '' : '') + '.'); } catch (er) { toast(er.message); }
    return;
  }
  if (e.target.dataset.input === 'foto') {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    const box = $('.avbox', app); if (box) box.classList.add('loading');
    try {
      const foto = await olahFoto(f);
      const r = await api.pesertaSimpanFoto(S.token, foto.besar, foto.kecil);
      if (!r || !r.ok) throw new Error((r && r.pesan) || 'Foto gagal disimpan.');
      S.data.foto = foto.besar; S.data.ada_foto_kecil = true; S.absenSaya = null; render(true); toast('Foto profil diperbarui!');
    } catch (er) { if (box) box.classList.remove('loading'); toast(er.message); }
  }
});

const FORM = {
  async masuk(f, btn) {
    const kode = f.elements.kode.value.trim(), pin = f.elements.pin.value.trim();
    if (!kode || !/^\d{6}$/.test(pin)) return salah(f, 'Isi kode peserta dan PIN 6 angka.');
    sibuk(btn, true, 'Memeriksa…');
    const r = await api.pesertaLogin(kode, pin);
    if (!r || !r.ok) { sibuk(btn, false); f.elements.pin.value = ''; return salah(f, (r && r.pesan) || 'Kode atau PIN salah.'); }
    S.token = r.token; S.data = null; S.off = 0; S.amin = false; store.set('sso_t', r.token);
    toast('Selamat datang, ' + namaDepan(r.nama) + '!');
    ke('beranda');
  },
  async kuesioner(f, btn) {
    const n = (k) => f.elements[k].value === '' ? null : Number(f.elements[k].value);
    const rv = f.querySelector('input[name=merokok_vape]:checked');
    const d = { tidur_jam: n('tidur_jam'), olahraga_hari: n('olahraga_hari'), minuman_manis: n('minuman_manis'), duduk_jam: n('duduk_jam'), merokok_vape: rv ? rv.value === 'true' : null };
    const ok = d.tidur_jam !== null && d.tidur_jam >= 0 && d.tidur_jam <= 16 && d.olahraga_hari !== null && d.olahraga_hari >= 0 && d.olahraga_hari <= 7 && d.minuman_manis !== null && d.minuman_manis >= 0 && d.minuman_manis <= 20 && d.duduk_jam !== null && d.duduk_jam >= 0 && d.duduk_jam <= 24 && d.merokok_vape !== null;
    if (!ok) return salah(f, 'Lengkapi semua jawaban dengan angka yang wajar.');
    d.olahraga_hari = Math.round(d.olahraga_hari); d.minuman_manis = Math.round(d.minuman_manis); d.duduk_jam = Math.round(d.duduk_jam);
    sibuk(btn, true, 'Menyimpan…');
    const r = await api.pesertaSimpanKuesioner(S.token, d);
    if (!r || !r.ok) { sibuk(btn, false); return salah(f, (r && r.pesan) || 'Gagal menyimpan.'); }
    S.data.kuesioner = d; toast('Terima kasih! Saranmu sudah diperbarui.'); ke('beranda');
  },
  async 'tgl-lahir'(f, btn) {
    const tg = f.elements.tgl.value;
    if (!tg) return salah(f, 'Pilih tanggal lahirmu.');
    const u = umurPada(tg); if (tg > isoLokal() || u < 10 || u > 80) return salah(f, 'Tanggal lahir belum benar. Periksa tahun lahirmu.');
    sibuk(btn, true, 'Menyimpan…');
    const r = await api.pesertaSimpanTglLahir(S.token, tg);
    if (!r || !r.ok) { sibuk(btn, false); return salah(f, (r && r.pesan) || 'Gagal menyimpan.'); }
    S.data.tanggal_lahir = tg; render(true); toast('Tanggal lahir tersimpan. Interpretasi menyesuaikan usiamu.');
  },
  async 'ganti-pin'(f, btn) {
    const lama = f.elements.lama.value.trim(), baru = f.elements.baru.value.trim(), ulang = f.elements.ulang.value.trim();
    if (!/^\d{6}$/.test(lama)) return salah(f, 'Isi PIN lama (6 angka).');
    if (!/^\d{6}$/.test(baru)) return salah(f, 'PIN baru harus 6 angka.');
    if (baru !== ulang) return salah(f, 'Ulangi PIN baru belum sama.');
    if (baru === lama) return salah(f, 'PIN baru tidak boleh sama dengan PIN lama.');
    if (pinLemah(baru)) return salah(f, 'PIN terlalu mudah ditebak (angka sama semua atau berurutan). Pilih PIN lain.');
    sibuk(btn, true, 'Menyimpan…');
    const r = await api.pesertaGantiPin(S.token, lama, baru);
    if (!r || !r.ok) { sibuk(btn, false); f.elements.lama.value = ''; if (r && /Sesi berakhir/.test(r.pesan || '')) return keluarPeserta(r.pesan); return salah(f, (r && r.pesan) || 'Gagal mengganti PIN.'); }
    S.data.pin_bawaan = false; render(true); konfeti();
    toast('PIN berhasil diganti. Gunakan PIN baru saat masuk berikutnya.');
  },
  async email(f, btn) {
    const em = f.elements.email.value.trim(); const setuju = f.elements.setuju.checked;
    if (!em) return salah(f, 'Isi alamat email, atau tekan "Hapus email" bila tidak ingin dikirimi.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(em)) return salah(f, 'Format email belum benar. Contoh: nama@gmail.com');
    if (!setuju) return salah(f, 'Centang persetujuan terlebih dahulu.');
    sibuk(btn, true, 'Menyimpan…');
    const r = await api.pesertaSimpanEmail(S.token, em, true);
    if (!r || !r.ok) { sibuk(btn, false); return salah(f, (r && r.pesan) || 'Gagal menyimpan.'); }
    S.data.email = r.email; toast('Email tersimpan. Hasil berikutnya dikirim otomatis!'); render(true); konfeti();
  },
  async 'petugas-masuk'(f, btn) {
    const em = f.elements.email.value.trim(), pw = f.elements.password.value;
    if (!api.demo && (!em || !pw)) return salah(f, 'Isi email dan kata sandi.');
    sibuk(btn, true, 'Memeriksa…');
    const r = await api.adminLogin(em, pw);
    if (!r.ok) { sibuk(btn, false); return salah(f, r.pesan); }
    S.admin = { nama: r.nama, peran: r.peran }; S.tab = r.peran === 'pengurus' ? 'statistik' : 'peserta';
    toast('Halo, ' + namaDepan(r.nama) + '. Selamat melayani!'); render();
  },
  async massal(f, btn) {
    const m = bacaMassal(f.elements.daftar.value);
    if (!m.n) return salah(f, 'Tempel daftar anggota dulu.');
    if (m.salahB.length) return salah(f, 'Baris ' + m.salahB.join(', ') + ' belum sesuai format “Nama ; L/P ; Bidang”.');
    if (!f.elements.setuju.checked) return salah(f, 'Centang konfirmasi persetujuan anggota.');
    sibuk(btn, true, 'Menyimpan ' + m.hasil.length + ' anggota…');
    const hasil = await api.tambahMassal(m.hasil, true);
    S.formMassal = false; S.cari = ''; S.list = await api.daftarPeserta(''); if (S.pins) hasil.forEach((h) => { const p = S.list.find((x) => x.kode === h.kode); if (p) S.pins[p.id] = h.pin; });
    $('#tab').innerHTML = tPeserta();
    const teks = hasil.map((h, i) => (i + 1) + '. ' + h.nama + (h.bidang ? ' (' + h.bidang + ')' : '') + ' — Kode: ' + h.kode + ' · PIN: ' + h.pin).join('\n');
    modal(`<div class="row between"><h2>${hasil.length} anggota terdaftar</h2><button class="iconbtn" data-act="tutup" aria-label="Tutup">✕</button></div><p class="small muted">Bagikan kode &amp; PIN ke masing-masing anggota (lewat japri, bukan grup). PIN tetap bisa dilihat lagi lewat “Tampilkan PIN”.</p>
      <div style="max-height:50vh;overflow:auto"><table><thead><tr><th class="num">No</th><th>Nama</th><th>Bidang</th><th>Kode</th><th>PIN</th></tr></thead><tbody>${hasil.map((h, i) => `<tr><td class="num">${i + 1}</td><td>${esc(h.nama)}</td><td>${esc(h.bidang || '–')}</td><td><span class="kode">${esc(h.kode)}</span></td><td><span class="kode">${esc(h.pin)}</span></td></tr>`).join('')}</tbody></table></div>
      <div class="row wrapx"><button class="btn" data-act="salin" data-teks="${esc(teks)}">Salin semua</button><button class="btn ghost" data-act="tutup">Selesai</button></div>`);
  },
  async ubah(f, btn) {
    const id = f.dataset.id; const nama = f.elements.nama.value.replace(/\s+/g, ' ').trim(); const jk = (f.querySelector('input[name=jk]:checked') || {}).value; const bidang = f.elements.bidang.value.trim();
    if (nama.length < 2) return salah(f, 'Isi nama lengkap.');
    sibuk(btn, true, 'Menyimpan…');
    const waBaru = f.elements.wa ? f.elements.wa.value.replace(/\D/g, '') : null; const pLama = S.list.find((x) => x.id === id);
    if (waBaru && !/^(0|62|8)\d{8,13}$/.test(waBaru)) return salah(f, 'Nomor WhatsApp belum benar. Contoh: 081234567890');
    await api.ubahPeserta(id, nama, jk, bidang);
    if (f.elements.wa && pLama && (pLama.no_wa || '') !== (waBaru ? (waBaru.startsWith('0') ? '62' + waBaru.slice(1) : waBaru.startsWith('8') ? '62' + waBaru : waBaru) : '')) await api.ubahWa(id, waBaru);
    S.list = await api.daftarPeserta(S.cari); tutupModal(); $('#tab').innerHTML = tPeserta(); toast('Data ' + namaDepan(nama) + ' diperbarui.');
  },
  async unggah(f, btn) {
    const kid = Number(f.elements.kegiatan.value), ket = f.elements.ket.value.trim();
    const siap = S.antre.filter((a) => a.st === 'siap'); if (!siap.length) return salah(f, 'Pilih foto/video dulu.');
    btn.disabled = true; let ok = 0;
    for (const a of siap) {
      const id = uidAcak(), nama = namaAman(a.f.name), path = kid + '/' + id + '/' + nama, pvPath = kid + '/pratinjau/' + id + '.jpg';
      let jpgPath = a.jpgBlob ? kid + '/' + id + '/' + nama.replace(/\.[^.]*$/, '') + '.jpg' : null; if (jpgPath === path) jpgPath = path.replace(/\.[^.]*$/, '') + '-jpg.jpg';
      try {
        a.st = 'naik'; a.p = 0; segarkanAntre();
        await api.unggah(pvPath, new File([a.pvBlob], id + '.jpg', { type: 'image/jpeg' }));
        if (jpgPath) await api.unggah(jpgPath, new File([a.jpgBlob], 'x.jpg', { type: 'image/jpeg' }), (x) => { a.p = x * 0.35; segarkanAntre(); });
        await api.unggah(path, a.f.type === a.m ? a.f : new File([a.f], a.f.name, { type: a.m }), (x) => { a.p = jpgPath ? 0.35 + x * 0.65 : x; segarkanAntre(); });
        await api.tambahDok2({ kegiatan: kid, path, pratinjau: pvPath, jpg: jpgPath, ukuranJpg: a.jpgBlob ? a.jpgBlob.size : null, jenis: a.m.startsWith('video/') ? 'video' : 'foto', nama: a.f.name.slice(-160), mime: a.m, ukuran: a.f.size, lebar: a.w, tinggi: a.h, ket });
        a.st = 'ok'; ok++;
      } catch (e) { a.st = 'gagal'; a.err = e.message; }
      segarkanAntre();
    }
    toast(ok + ' file berhasil diunggah' + (ok < siap.length ? ', ' + (siap.length - ok) + ' gagal.' : '.'));
    S.dokKeg = kid; S.antre = S.antre.filter((a) => a.st === 'gagal'); S.galeri = null; muatTab();
  },
  async polling(f, btn) {
    const b = f.elements.bulan.value; if (!b) return salah(f, 'Pilih bulan.');
    sibuk(btn, true, 'Membuka…'); await api.buatPolling(b + '-01'); toast('Vote dibuka. Peserta akan melihatnya di Beranda.'); muatTab();
  },
  async jadwal(f, btn) {
    const t = f.elements.tanggal.value, n = f.elements.nama.value.trim();
    if (!t) return salah(f, 'Pilih tanggal.'); if (n.length < 2) return salah(f, 'Isi nama kegiatan.');
    sibuk(btn, true, 'Membuat…'); const r = await api.simpanKegiatan(null, t, n); S.kegPilih = r.id;
    toast('Kegiatan dibuat: ' + n + ', ' + fmtTgl(t) + '.'); muatTab();
  },
  async kegiatan(f, btn) {
    const t = f.elements.tanggal.value, n = f.elements.nama.value.trim();
    if (!t) return salah(f, 'Pilih tanggal kegiatan.');
    if (n.length < 2) return salah(f, 'Isi nama kegiatan.');
    sibuk(btn, true, 'Membuat…');
    const r = await api.simpanKegiatan(null, t, n); S.kegPilih = r.id; S.absMode = 'kegiatan';
    toast('Kegiatan dibuat. Yang sudah diskrining di tanggal itu otomatis hadir.'); muatTab();
  },
  async tambah(f, btn) {
    const nama = f.elements.nama.value.replace(/\s+/g, ' ').trim(); const jk = (f.querySelector('input[name=jk]:checked') || {}).value; const setuju = f.elements.setuju.checked;
    if (nama.length < 2) return salah(f, 'Isi nama lengkap peserta.');
    if (!jk) return salah(f, 'Pilih jenis kelamin.');
    if (!setuju) return salah(f, 'Centang persetujuan peserta terlebih dahulu.');
    sibuk(btn, true, 'Membuat kode…');
    const r = await api.tambahPeserta(nama, jk, true, f.elements.bidang.value.trim());
    S.formTambah = false; S.cari = ''; S.list = await api.daftarPeserta('');
    $('#tab').innerHTML = tPeserta();
    if (S.pins) S.pins[r.id] = r.pin;
    kartuKode(nama, r.kode, r.pin, 'Peserta terdaftar');
  },
  async skrining(f, btn) {
    const id = f.elements.peserta.value; const d = bacaSkrining(f);
    if (!id) return salah(f, 'Pilih peserta dulu.');
    if (!d.sistolik || !d.diastolik) return salah(f, 'Isi minimal satu pengukuran tensi (sistolik & diastolik).');
    if (d.sistolik <= d.diastolik) return salah(f, 'Sistolik harus lebih besar dari diastolik. Periksa kembali.');
    if (!d.status_olahraga) return salah(f, 'Pilih keputusan status olahraga.');
    if (d.tanggal > isoLokal()) return salah(f, 'Tanggal tidak boleh di masa depan.');
    sibuk(btn, true, 'Menyimpan…');
    const hasilSimpan = await api.simpanSkrining(id, d);
    const p = S.list.find((x) => x.id === id);
    const nm = p ? namaDepan(p.nama_lengkap) : 'peserta';
    toast('Hasil ' + nm + ' tersimpan. Peserta bisa melihatnya sekarang.');
    if (p && p.ada_email) {
      api.kirimPdfPetugas(id, hasilSimpan && hasilSimpan.id).then((r) => {
        if (r.status === 'terkirim') toast('PDF hasil ' + nm + ' terkirim ke ' + r.ke + '.');
        else if (r.status === 'belum_aktif') toast('Hasil tersimpan. Email otomatis belum aktif (atur Brevo di Supabase).');
        else if (r.status !== 'tanpa_email') toast('Hasil tersimpan, tetapi PDF ke email ' + nm + ' gagal dikirim.');
      }).catch(() => {});
    }
    S.pilih = ''; S.list = await api.daftarPeserta(''); $('#tab').innerHTML = tSkrining(); pratinjau(); window.scrollTo(0, 0);
  },
  async ayat(f, btn) {
    const t = f.elements.teks.value.trim(), r = f.elements.ref.value.trim();
    if (t.length < 5 || r.length < 3) return salah(f, 'Isi teks ayat dan referensinya.');
    sibuk(btn, true, 'Menyimpan…');
    await api.tambahAyat(t, r); S.ayat = await api.ayat(); toast('Ayat ditambahkan.'); muatTab();
  }
};
$('#modal').addEventListener('submit', async (e) => {
  const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
  const btn = f.querySelector('button[type=submit]'); salah(f, '');
  try { await FORM[f.dataset.form](f, btn); } catch (er) { sibuk(btn, false); salah(f, er.message || 'Terjadi kesalahan. Coba lagi.'); }
});
app.addEventListener('submit', async (e) => {
  const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
  const btn = f.querySelector('button[type=submit]'); salah(f, '');
  try { await FORM[f.dataset.form](f, btn); } catch (er) { sibuk(btn, false); salah(f, er.message || 'Terjadi kesalahan. Coba lagi.'); }
});

/* =====================================================================
   MIKROINTERAKSI: ripple, getar halus, konfeti, muncul saat digulir
   ===================================================================== */
const GERAK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
function getar(ms = 8) { try { if (navigator.vibrate && GERAK()) navigator.vibrate(ms); } catch (e) { /* tidak didukung */ } }
function sapaan() { const h = new Date().getHours(); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam'; }
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.btn, .chip, .vb, .op, .res, .navb, .aichip, .agc, .gd, .check, .aiajak, .kegb');
  if (!b || b.disabled || !GERAK()) return;
  const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2.2;
  const sp = document.createElement('span'); sp.className = 'rpl'; sp.setAttribute('aria-hidden', 'true');
  sp.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
  b.classList.add('rplhost'); b.appendChild(sp); sp.addEventListener('animationend', () => sp.remove());
}, { passive: true });
document.addEventListener('click', (e) => { if (e.target.closest('[data-act], .navb, .btn')) getar(6); }, true);
function konfeti(dari, kecil) {
  if (!GERAK()) return;
  const r = dari && dari.isConnected ? dari.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 3, width: 0, height: 0 };
  const x0 = r.left + r.width / 2, y0 = r.top + r.height / 2, n = kecil ? 14 : 34;
  const box = document.createElement('div'); box.className = 'konfeti'; box.setAttribute('aria-hidden', 'true'); document.body.appendChild(box);
  const warna = ['#0F5C4D', '#F08A4B', '#F5B300', '#2F5FB3', '#9DD6C3', '#E4572E'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i'); p.style.background = warna[i % warna.length]; p.style.left = x0 + 'px'; p.style.top = y0 + 'px';
    if (i % 3 === 0) p.style.borderRadius = '50%'; box.appendChild(p);
    const a = Math.random() * Math.PI * 2, v = (kecil ? 40 : 90) + Math.random() * (kecil ? 70 : 150), dx = Math.cos(a) * v, dy = Math.sin(a) * v - (kecil ? 40 : 90);
    p.animate([{ transform: 'translate(-50%,-50%) rotate(0)', opacity: 1 }, { transform: `translate(${dx}px,${dy + (kecil ? 90 : 230)}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }],
      { duration: 900 + Math.random() * 600, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' });
  }
  setTimeout(() => box.remove(), 1700);
}
let pengamat = null;
function ungkap() {
  if (!GERAK() || !('IntersectionObserver' in window)) return;
  if (pengamat) pengamat.disconnect();
  pengamat = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); pengamat.unobserve(en.target); } }), { rootMargin: '0px 0px -6% 0px' });
  $$('.wrap > .card, .wrap > .warmcard, .wrap > .verse, .wrap > .alert, .wrap > section, .wrap > .tip', app).forEach((el) => {
    if (el.getBoundingClientRect().top > innerHeight) { el.classList.remove('up'); el.classList.add('rv'); pengamat.observe(el); }
  });
}
function ketik() {
  $$('[data-ketik]', app).forEach((el) => {
    const teks = el.dataset.ketik; if (!GERAK()) { el.textContent = teks; return; }
    el.textContent = ''; el.classList.add('mengetik'); let i = 0;
    const lang = () => { if (!el.isConnected) return; i += 2; el.textContent = teks.slice(0, i); if (i < teks.length) setTimeout(lang, 22); else el.classList.remove('mengetik'); };
    setTimeout(lang, 450);
  });
}
function sorotTarget() {
  if (!S.sorot) return; const el = $('#' + S.sorot, app); S.sorot = null; if (!el) return;
  setTimeout(() => {
    el.scrollIntoView({ behavior: GERAK() ? 'smooth' : 'auto', block: 'center' }); el.classList.remove('kilat'); void el.offsetWidth; el.classList.add('kilat');
    const i = el.querySelector('input:not([type=hidden]):not([type=checkbox])'); if (i) setTimeout(() => i.focus({ preventScroll: true }), 450);
  }, 120);
}

/* =====================================================================
   ASISTEN SSO: kartu agen proaktif di Beranda + obrolan AI
   ===================================================================== */
function langkahAgen() {
  const d = S.data, it = S.inter || {}, L = [];
  const nb = belumBaca(); if (nb) L.push({ ic: '📢', t: nb + ' pemberitahuan baru', go: 'info' });
  if (d.pin_bawaan) L.push({ ic: '🔒', t: 'Ganti PIN bawaan', go: 'profil#gantiPin' });
  if (it.polling && it.polling.buka !== false && !it.polling.pilihan_saya) L.push({ ic: '🗳️', t: 'Vote jadwal SSO', go: 'fab:vote' });
  if (it.kegiatan && !it.kegiatan.bintang_saya) L.push({ ic: '⭐', t: 'Nilai SSO terakhir', go: 'fab:nilai' });
  if (!d.tanggal_lahir) L.push({ ic: '🎂', t: 'Lengkapi tanggal lahir', go: 'profil#formTgl' });
  if (!d.no_wa) L.push({ ic: '💬', t: 'Isi nomor WA untuk pengingat', go: 'profil#formWa' });
  if (!d.email) L.push({ ic: '📧', t: 'Hasil otomatis ke email', go: 'profil#formEmail' });
  if (!d.kuesioner) L.push({ ic: '📝', t: 'Isi kuesioner 1 menit', go: 'kuesioner' });
  if (!d.foto) L.push({ ic: '📷', t: 'Pasang foto profil', go: 'profil' });
  return L;
}
function saranTanya() {
  const d = S.data, last = (d.skrining || []).slice(-1)[0], Q = [];
  if (last) {
    Q.push('Jelaskan hasil cek terakhirku');
    if (last.sistolik >= 120 || last.diastolik >= 80) Q.push('Tips menurunkan tensi');
    const imt = imtDari(last); if (imt && imt >= 23) Q.push('Cara aman menurunkan berat badan');
    else if (imt && imt < 18.5) Q.push('Cara sehat menaikkan berat badan');
  }
  Q.push('Olahraga yang cocok untukku', 'Tips tidur lebih nyenyak');
  return Q.slice(0, 4);
}
function kartuAgen() {
  const d = S.data, L = langkahAgen();
  const cek = [!d.pin_bawaan, !!d.tanggal_lahir, !!d.email, !!d.kuesioner, !!d.foto], ok = cek.filter(Boolean).length, pct = Math.round((ok / cek.length) * 100);
  const pesan = L.length ? `Aku sudah cek akunmu. Ada ${L.length} hal kecil yang bisa kamu lakukan sekarang.` : 'Akunmu sudah lengkap. Ada yang ingin kamu tanyakan soal kesehatan?';
  return `<section class="agen up" style="animation-delay:140ms" aria-label="Asisten SSO">
    <div class="row between" style="align-items:flex-start"><div class="row" style="gap:10px;align-items:flex-start"><span class="agava hidup">${I.spark}</span>
      <div><b>Asisten SSO</b><div class="small agpesan"><span data-ketik="${esc(pesan)}">${esc(pesan)}</span></div></div></div>
      <button class="btn sm" data-act="ai-buka">Tanya</button></div>
    <div class="agprog"><div class="tiny"><b>Profil ${ok}/${cek.length} lengkap</b>${ok === cek.length ? ' · mantap! 🎉' : ''}</div><div class="prog"><i style="width:${pct}%"></i></div></div>
    ${L.length ? `<div class="agchips">${L.slice(0, 4).map((x, i) => `<button class="agc" data-act="agen" data-id="${esc(x.go)}" style="animation-delay:${500 + i * 70}ms"><span aria-hidden="true">${x.ic}</span>${esc(x.t)}</button>`).join('')}</div>` : ''}
    <div class="agchips">${saranTanya().slice(0, 2).map((q) => `<button class="aichip" data-act="ai-tanya" data-teks="${esc(q)}">${I.spark}${esc(q)}</button>`).join('')}</div>
  </section>`;
}

function fmtAI(t) {
  const baris = esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*(?!\s)([^*\n]+?)\*(?=[\s).,!?]|$)/g, '$1<i>$2</i>').replace(/^#{1,4}\s+/gm, '').split('\n');
  let out = '', ul = false;
  baris.forEach((b) => {
    const m = b.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)/);
    if (m) { if (!ul) { out += '<ul>'; ul = true; } out += '<li>' + m[1] + '</li>'; }
    else { if (ul) { out += '</ul>'; ul = false; } if (b.trim()) out += '<p>' + b + '</p>'; }
  });
  if (ul) out += '</ul>';
  return out;
}
function sambutanAI() {
  return `${sapaan()}, ${namaDepan(S.data.nama)}! Aku **Asisten SSO** ✨\nAku bisa menjelaskan hasil cek kesehatanmu, memberi tips olahraga & gaya hidup sehat, atau menunjukkan fitur website. Mau mulai dari mana?`;
}
function gambarAI(gulir) {
  if (!S.aiBuka) return;
  let el = $('#ai'); const baru = !el;
  if (baru) { el = document.createElement('div'); el.id = 'ai'; el.className = 'aiwrap'; document.body.appendChild(el); }
  const nilai = (($('#aiIn') || {}).value) || '';
  const dasar = S.aiMode === 'dasar';
  const msgs = S.aiChat.map((m, i) => `<div class="msg ${m.peran === 'user' ? 'u' : 'a'} ${i === S.aiChat.length - 1 && i ? 'baru' : ''}">${m.peran === 'user' ? esc(m.teks) : fmtAI(m.teks)}${m.aksi && m.aksi.length ? `<div class="msgaksi">${m.aksi.map((a) => `<button class="aichip" data-act="agen" data-id="${esc(a.go)}">${esc(a.label)} →</button>`).join('')}</div>` : ''}</div>`).join('');
  el.innerHTML = `<div class="aisheet" role="dialog" aria-modal="true" aria-labelledby="aiJ">
    <header class="aihead"><span class="agava hidup">${I.spark}</span><div style="flex:1;min-width:0"><b id="aiJ">Asisten SSO</b><div class="tiny aistat"><i class="dotlive"></i>${S.aiSibuk ? 'sedang mengetik…' : dasar ? 'Mode dasar · jawaban siap pakai' : 'Online · bisa keliru, bukan diagnosis'}</div></div>
      ${S.aiChat.length > 2 ? '<button class="iconbtn" data-act="ai-baru" aria-label="Mulai obrolan baru" title="Obrolan baru">↺</button>' : ''}<button class="iconbtn" data-act="ai-tutup" aria-label="Tutup asisten">${I.x}</button></header>
    <div class="aimsgs" id="aiMsgs" aria-live="polite">${msgs}${S.aiSibuk ? '<div class="msg a ketikan" aria-label="Asisten sedang mengetik"><i></i><i></i><i></i></div>' : ''}
      ${!S.aiSibuk && S.aiChat.length <= 1 ? `<div class="aisaran">${saranTanya().concat(['Cara ganti PIN', 'Lihat dokumentasi SSO']).map((q) => `<button class="aichip" data-act="ai-tanya" data-teks="${esc(q)}">${esc(q)}</button>`).join('')}</div>` : ''}</div>
    ${dasar ? '' : `<label class="aitoggle"><input type="checkbox" id="aiHasil" ${S.aiHasil ? 'checked' : ''}> Izinkan asisten membaca ringkasan hasil skriningku agar jawaban lebih personal</label>`}
    <form class="aiform" data-ai="1" novalidate><textarea id="aiIn" rows="1" maxlength="600" placeholder="Tulis pertanyaanmu…" aria-label="Pertanyaan untuk Asisten SSO" ${S.aiSibuk ? 'disabled' : ''}></textarea><button class="aisend" type="submit" aria-label="Kirim" ${S.aiSibuk ? 'disabled' : ''}>${I.kirim}</button></form>
    <p class="tiny aicat">Percakapan tidak disimpan. Darurat (nyeri dada, sesak berat, pingsan)? Hubungi <b>119</b>.</p>
  </div>`;
  const inp = $('#aiIn'); if (inp) { inp.value = nilai; autoTinggi(inp); }
  const box = $('#aiMsgs'); if (box && (gulir || baru)) box.scrollTop = box.scrollHeight;
}
function autoTinggi(t) { t.style.height = 'auto'; t.style.height = Math.min(120, t.scrollHeight) + 'px'; }
function bukaAI(tanya) {
  if (!S.data) return;
  S.aiBuka = true; $$('.slvid', app).forEach((v) => v.pause());
  if (!S.aiChat.length) S.aiChat.push({ peran: 'asisten', teks: sambutanAI() });
  gambarAI(true); document.body.style.overflow = 'hidden';
  if (tanya) kirimAI(tanya); else setTimeout(() => { const i = $('#aiIn'); if (i && matchMedia('(pointer:fine)').matches) i.focus(); }, 80);
}
function tutupAI() {
  S.aiBuka = false; const el = $('#ai'); document.body.style.overflow = '';
  if (el) { if (GERAK()) { el.classList.add('keluar'); setTimeout(() => el.remove(), 200); } else el.remove(); }
  const b = $('.aibtn', app); if (b) b.focus({ preventScroll: true });
  putarSlide();
}
const jedaMs = (ms) => new Promise((r) => setTimeout(r, ms));
async function kirimAI(teks) {
  teks = String(teks || '').replace(/\s+/g, ' ').trim().slice(0, 600); if (!teks || S.aiSibuk) return;
  S.aiChat.push({ peran: 'user', teks }); S.aiSibuk = true; gambarAI(true);
  let jawab = cekDarurat(teks);
  if (!jawab && S.aiMode !== 'dasar') {
    try {
      const riwayat = S.aiChat.slice(-16).map((m) => ({ peran: m.peran, teks: m.teks }));
      const r = await api.asisten(S.token, riwayat, S.aiHasil);
      if (r.status === 'ok' && r.balasan) { S.aiMode = 'ai'; jawab = { teks: r.balasan, aksi: aksiDariTeks(r.balasan) }; }
      else if (r.status === 'belum_aktif') S.aiMode = 'dasar';
      else if (r.status === 'kuota') jawab = { teks: r.pesan + '\nSementara itu, aku tetap bisa menjawab pertanyaan umum dengan mode dasar.' };
      else if (r.status === 'sesi') { S.aiSibuk = false; tutupAI(); return keluarPeserta('Sesi berakhir. Silakan masuk lagi.'); }
    } catch (e) { /* jatuh ke mode dasar */ }
  }
  if (!jawab) { await jedaMs(450 + Math.random() * 450); jawab = jawabLokal(teks); }
  if (!S.aiBuka) { S.aiSibuk = false; S.aiChat.push({ peran: 'asisten', teks: jawab.teks, aksi: jawab.aksi }); return; }
  S.aiSibuk = false; S.aiChat.push({ peran: 'asisten', teks: jawab.teks, aksi: jawab.aksi }); gambarAI(true); getar(6);
  const i = $('#aiIn'); if (i && matchMedia('(pointer:fine)').matches) i.focus();
}
// Tombol pintas yang relevan dengan jawaban AI (agen: langsung bawa ke fiturnya)
function aksiDariTeks(t) {
  const q = t.toLowerCase(), A = [];
  if (/ganti pin|ubah pin/.test(q)) A.push({ label: 'Ganti PIN', go: 'profil#gantiPin' });
  if (/tanggal lahir/.test(q) && !S.data.tanggal_lahir) A.push({ label: 'Isi tanggal lahir', go: 'profil#formTgl' });
  if (/email|pdf/.test(q)) A.push({ label: 'Atur email', go: 'profil#formEmail' });
  if (/kuesioner/.test(q)) A.push({ label: 'Isi kuesioner', go: 'kuesioner' });
  if (/menu edukasi|materi edukasi/.test(q)) A.push({ label: 'Buka Edukasi', go: 'edukasi' });
  if (/vote|jadwal sso/.test(q) && S.inter && S.inter.polling) A.push({ label: 'Vote jadwal', go: 'fab:vote' });
  if (/dokumentasi/.test(q)) A.push({ label: 'Lihat dokumentasi', go: 'galeri' });
  if (/perjalanan|grafik/.test(q)) A.push({ label: 'Lihat Perjalanan', go: 'perjalanan' });
  return A.slice(0, 3);
}
function cekDarurat(teks) {
  const q = teks.toLowerCase();
  if (/bunuh diri|ingin mati|pengen mati|pengin mati|mau mati aja|akhiri hidup|mengakhiri hidup|menyakiti diri|melukai diri|nyakitin diri|self.?harm|gak mau hidup|tidak ingin hidup|ga mau hidup lagi/.test(q))
    return { teks: 'Terima kasih sudah mau cerita. Kedengarannya kamu sedang menanggung sesuatu yang sangat berat, dan kamu tidak harus menghadapinya sendirian. 🤍\n- Kalau kamu merasa dalam bahaya **sekarang**, hubungi **119 ext 8** (layanan kesehatan jiwa) atau datang ke IGD terdekat.\n- Hubungi orang yang kamu percaya: teman, keluarga, kakak pembina, atau pelayanan pastoral PMKP.\n- Layanan konseling kampus juga siap mendengarkan.\nKalau mau, ceritakan apa yang sedang kamu rasakan. Aku di sini.' };
  if (/(nyeri|sakit|sesak|tertekan|perih|ngilu)\s*(di\s*)?dada|dada\b.{0,20}(sakit|nyeri|sesak|tertekan|berat|perih|ngilu)|sesak (napas|nafas) berat|susah (napas|nafas)|pingsan|lumpuh|bicara pelo|wajah mencong|mulut mencong|kejang|lemah sebelah/.test(q))
    return { teks: '⚠️ **Ini bisa tanda darurat.**\n- **Hentikan** aktivitas dan duduk/berbaring di tempat aman.\n- Beri tahu petugas SSO atau orang di dekatmu sekarang.\n- Hubungi **119** atau segera ke **IGD** terdekat, terutama bila nyeri dada menjalar ke lengan/rahang, sesak berat, pingsan, wajah mencong, atau bicara pelo.\nJangan menunggu keluhan hilang sendiri, ya.' };
  return null;
}
function jawabLokal(teks) {
  const q = teks.toLowerCase(), d = S.data, last = (d.skrining || []).slice(-1)[0];
  const umur = umurPada(d.tanggal_lahir, last && last.tanggal), nama = namaDepan(d.nama);
  const R = (t, aksi) => ({ teks: t, aksi });
  const ringkas = () => {
    if (!last) return null;
    const k = hasilKartu(last, d.jk, umur);
    return 'Hasil cek terakhirmu (' + fmtTgl(last.tanggal) + '):\n' + k.map((x) => '- **' + x.label + '**: ' + x.html.replace(/<[^>]+>/g, '') + ' ' + x.unit + ' → ' + x.k[1].replace(/^[✓!✕]\s*/, '') + '. ' + x.k[2]).join('\n');
  };
  if (/^(hai|halo|hallo|hi|hello|hey|pagi|siang|sore|malam|permisi|shalom|syalom)\b/.test(q) && q.length < 25)
    return R(`Halo ${nama}! 👋 Aku bisa bantu:\n- menjelaskan hasil cek kesehatanmu\n- tips olahraga, tidur, makan, dan berhenti merokok\n- menunjukkan fitur website (PIN, email PDF, vote, dokumentasi)\nCoba tanya, misalnya "Jelaskan hasil cek terakhirku".`);
  if (/makasih|terima ?kasih|thanks|thank you|tq\b|mantap|oke+|sip\b/.test(q) && q.length < 30)
    return R(`Sama-sama, ${nama}! Semangat jaga kesehatan. Sampai jumpa di SSO berikutnya 💪`);
  if (/pin/.test(q)) return R('Cara ganti PIN:\n- Buka menu **Profil** › bagian **Ganti PIN**.\n- Isi PIN lama, lalu PIN baru 6 angka dua kali.\n- Hindari PIN mudah ditebak (111111, 123456, tanggal lahir).\nPIN barumu langsung berlaku. Lupa PIN? Minta petugas SSO mengatur ulang.', [{ label: 'Ganti PIN sekarang', go: 'profil#gantiPin' }]);
  if (/email|pdf|surel/.test(q)) return R('Hasil cek bisa dikirim otomatis ke email dalam bentuk PDF (ringkasan, interpretasi singkat, dan edukasi).\n- Buka **Profil** › **Email untuk hasil**, isi email, centang persetujuan, lalu simpan.\n- Setiap petugas mencatat hasil baru, PDF langsung terkirim.\n- Kamu juga bisa mengunduh PDF dari Beranda.', [{ label: 'Atur email', go: 'profil#formEmail' }]);
  if (/tanggal lahir|ulang tahun|umur|usia/.test(q)) return R('Tanggal lahir dipakai agar interpretasi IMT, tensi, dan zona latihan sesuai usiamu. Isi di menu **Profil** › **Tanggal lahir**.', [{ label: 'Isi tanggal lahir', go: 'profil#formTgl' }]);
  if (/foto profil|ganti foto|avatar/.test(q)) return R('Ganti foto profil di menu **Profil**: ketuk foto bulat di atas, pilih gambar, otomatis dipotong rapi.', [{ label: 'Buka Profil', go: 'profil' }]);
  if (/pengumuman|pemberitahuan|lokasi|dimana|di mana|bawa apa|perlu dibawa|titik kumpul|berangkat|hiking|kemana|ke mana/.test(q) && (S.info || []).length) {
    const x = (S.info || []).find((y) => y.tanggal && selisihHari(y.tanggal) >= 0) || S.info[0];
    return R(`📢 **${x.judul}**` + (x.tanggal ? `\n- Tanggal: ${fmtTgl(x.tanggal, { weekday: 'long', day: 'numeric', month: 'long' })}${x.jam_mulai ? ', ' + jamTeks(x) : ''}` : '') + (x.lokasi ? `\n- Lokasi: ${x.lokasi}` : '') + (x.bawa && x.bawa.length ? `\n- Bawa: ${x.bawa.join(', ')}` : '') + (x.peringatan ? `\n⚠️ ${x.peringatan}` : '') + '\nDetail, foto tempat, dan link Maps ada di menu **Pemberitahuan**.', [{ label: 'Buka Pemberitahuan', go: 'info' }]);
  }
  if (/vote|jadwal|kapan sso|sso berikut|minggu ke/.test(q)) {
    const P = S.inter && S.inter.polling;
    return R(P ? `Vote jadwal SSO ${namaBulan(P.bulan)} sedang dibuka${P.pilihan_saya ? ` dan kamu sudah memilih minggu ke-${P.pilihan_saya}. Kamu masih bisa mengubahnya` : '. Pilih minggu yang paling pas untukmu'}. Jadwal resmi akan diumumkan setelah vote ditutup dan bisa dilihat di menu **Kehadiran**.` : 'Jadwal SSO berikutnya bisa dilihat di menu **Kehadiran** (bagian "Kegiatan berikutnya"). Saat vote jadwal dibuka, tombol oranye "Vote jadwal" muncul di Beranda.', P ? [{ label: 'Vote sekarang', go: 'fab:vote' }, { label: 'Lihat Kehadiran', go: 'kehadiran' }] : [{ label: 'Lihat Kehadiran', go: 'kehadiran' }]);
  }
  if (/nilai|rating|bintang|kritik|saran untuk|ulasan|masukan/.test(q)) return R('Kamu bisa memberi bintang 1–5 serta kritik & saran untuk SSO terakhir lewat tombol oranye di Beranda. Bisa juga anonim. Masukanmu dibaca langsung oleh panitia 🙏', S.inter && S.inter.kegiatan ? [{ label: 'Nilai SSO', go: 'fab:nilai' }] : null);
  if (/dokumentasi|galeri|foto sso|video|unduh foto/.test(q)) return R('Semua foto & video SSO ada di **Dokumentasi**. Ketuk untuk melihat besar, lalu unduh file aslinya (tidak pecah) satu per satu atau sekaligus dalam ZIP.', [{ label: 'Lihat dokumentasi', go: 'galeri' }]);
  if (/hadir|absen|kehadiran|alpa|izin/.test(q)) return R('Rekap kehadiranmu (Hadir/Sakit/Izin/Alpa) dari SSO 1 sampai sekarang ada di menu **Kehadiran**. Berhalangan? Sampaikan ke petugas agar dicatat Sakit/Izin, bukan Alpa.', [{ label: 'Buka Kehadiran', go: 'kehadiran' }]);
  if (/ayat|firman|renungan|doa/.test(q)) { const x = ayatKini(); return R(x ? `Ayat hari ini:\n“${x.a.teks}” (${x.a.referensi})\nTubuh kita juga anugerah. Merawatnya adalah bagian dari ucapan syukur 🙏` : 'Ayat harian ada di Beranda. Tubuh kita adalah anugerah; merawatnya adalah bagian dari ucapan syukur 🙏'); }
  if (/lila|lingkar lengan|manset|lengan atas|\bkek\b|kurang energi/.test(q)) {
    const ll = last && last.lingkar_lengan_cm ? Number(last.lingkar_lengan_cm) : null;
    let t = ''; if (ll) { const k = katLL(ll, d.jk, umur); t = `LiLA terakhirmu **${angka(ll, 1)} cm** → ${k[1].replace(/^[✓!✕i]\s*/, '')}. ${k[3]}\n`; }
    return R(t + 'Kenapa LiLA diukur?\n- **Memilih manset tensi**: manset yang terlalu kecil membuat tensi terbaca lebih tinggi, yang terlalu besar membuatnya lebih rendah.\n- **Status gizi**: LiLA rendah (perempuan < 23,5 cm, laki-laki < ±23 cm) menandakan cadangan energi & otot kurang.\nCara ukur: titik tengah antara bahu dan siku, lengan kiri santai, pita tidak terlalu kencang.');
  }
  if (/tensi|tekanan darah|darah tinggi|hipertensi|darah rendah|hipotensi|sistolik|diastolik/.test(q)) {
    let t = '';
    if (last) { const k = katTD(last.sistolik, last.diastolik); t = `Tensi terakhirmu **${last.sistolik}/${last.diastolik} mmHg** → ${k[1].replace(/^[✓!✕]\s*/, '')}. ${k[3]}\n`; }
    return R(t + 'Cara menjaga tensi tetap sehat:\n- Kurangi garam: maksimal ±1 sendok teh sehari (termasuk mi instan, saus, camilan asin).\n- Bergerak minimal 150 menit/minggu (jalan cepat, futsal, badminton).\n- Tidur 7–9 jam; begadang menaikkan tensi.\n- Batasi kopi/minuman energi, hindari rokok & vape.\n- Ukur dengan benar: duduk tenang 5 menit, lengan setinggi jantung, tidak bicara.\nBila hasil ≥140/90 di beberapa kali ukur, periksakan ke klinik/dokter.', [{ label: 'Lihat Perjalanan', go: 'perjalanan' }, { label: 'Baca Edukasi', go: 'edukasi' }]);
  }
  if (/imt|bmi|berat|gemuk|kurus|obesitas|diet|langsing|lingkar pinggang|perut buncit/.test(q)) {
    let t = ''; const imt = last && imtDari(last);
    if (imt) { const k = katIMT(imt, umur); t = `IMT terakhirmu **${angka(imt, 1)}** → ${k[1].replace(/^[✓!✕]\s*/, '')}. ${k[2]}\n`; }
    const naik = /kurus|naik/.test(q) || (imt && imt < 18.5);
    return R(t + (naik ? 'Untuk menaikkan berat dengan sehat:\n- Makan 3x + 2 camilan bergizi (kacang, susu, telur, pisang).\n- Tambah protein di tiap makan (lauk hewani/nabati).\n- Latihan kekuatan 2–3x/minggu agar yang naik otot, bukan lemak.\n- Bila berat turun tanpa sebab, konsultasikan ke dokter.' : 'Untuk berat & lingkar pinggang yang sehat:\n- Pakai pola **Isi Piringku**: ½ piring sayur & buah, ¼ karbohidrat, ¼ lauk.\n- Ganti minuman manis dengan air putih.\n- Turunkan perlahan dan konsisten; hindari diet ekstrem.\n- Gabungkan kardio (jalan cepat, futsal) dengan latihan kekuatan.\nIMT hanya perkiraan; otot yang banyak juga bisa membuat IMT tinggi.'), [{ label: 'Baca Edukasi', go: 'edukasi' }]);
  }
  if (/nadi|jantung|berdebar|deg-?degan|denyut/.test(q)) {
    const t = last && last.nadi ? `Nadi istirahat terakhirmu **${last.nadi} kali/menit** (normal 60–100). ` : '';
    return R(t + 'Nadi istirahat yang lebih rendah (dalam batas normal) biasanya tanda jantung bugar. Kafein, kurang tidur, stres, dan demam bisa menaikkannya.\nJika berdebar disertai nyeri dada, sesak, atau hampir pingsan, hentikan aktivitas dan segera cari pertolongan (119/IGD).');
  }
  if (/olahraga|latihan|lari|jogging|futsal|badminton|gym|fitness|workout|pemanasan|zona/.test(q)) {
    const st = last ? STATUS[last.status_olahraga] : null; let t = st ? `Status olahragamu dari petugas: **${st.judul}** (${st.sub.split(' · ')[0]}).\n` : '';
    if (umur !== null && umur >= 15) { const mx = Math.round(208 - 0.7 * umur); t += `Zona latihan aerobikmu ±${Math.round(mx * 0.64)}–${Math.round(mx * 0.76)} denyut/menit (intensitas sedang).\n`; }
    return R(t + 'Panduan aman:\n- Target 150–300 menit/minggu intensitas sedang (masih bisa bicara, tidak bisa bernyanyi).\n- Pemanasan 5–10 menit dan pendinginan + peregangan setelahnya.\n- Latihan kekuatan otot 2x/minggu.\n- Minum air sebelum, selama, dan sesudah olahraga.\n- Berhenti bila nyeri dada, pusing berat, atau sesak tidak wajar.', last ? null : [{ label: 'Isi kuesioner', go: 'kuesioner' }]);
  }
  if (/tidur|begadang|insomnia|ngantuk|susah tidur/.test(q)) return R('Tips tidur lebih nyenyak:\n- Usahakan 7–9 jam, dengan jam tidur & bangun yang sama tiap hari (termasuk akhir pekan).\n- Jauhkan HP 30–60 menit sebelum tidur; cahaya layar menunda kantuk.\n- Hindari kopi/teh/minuman energi setelah pukul 2 siang.\n- Kamar gelap, sejuk, dan tenang.\n- Olahraga rutin membantu tidur lebih dalam, asal tidak terlalu dekat jam tidur.\nKalau sulit tidur berlangsung berminggu-minggu, ceritakan ke dokter atau konselor kampus.');
  if (/makan|gizi|sarapan|minum manis|gula|boba|kopi susu|sayur|buah|air putih|nutrisi/.test(q)) return R('Pola makan sehat ala anak kos:\n- **Isi Piringku**: ½ sayur & buah, ¼ nasi/karbohidrat, ¼ lauk.\n- Sarapan walau sederhana (roti + telur, oat, pisang).\n- Minuman manis maksimal 1x/hari; segelas boba/kopi susu bisa berisi 8–12 sdt gula.\n- Air putih ±8 gelas/hari, lebih banyak saat olahraga.\n- Kurangi gorengan & makanan sangat asin.');
  if (/rokok|merokok|vape|vapor|pod\b|nikotin/.test(q)) return R('Berhenti merokok/vape adalah langkah terbaik untuk jantung & paru-parumu 💪\n- Tentukan tanggal berhenti dan beri tahu teman dekat.\n- Kenali pemicu (kopi, stres, nongkrong) dan siapkan pengganti: permen karet, minum air, jalan sebentar.\n- Keinginan kuat biasanya hilang dalam 5–10 menit; tunda dan alihkan.\n- Butuh pendamping? Layanan Berhenti Merokok Kemenkes: **0800-177-6565** (bebas pulsa).');
  if (/stres|stress|cemas|anxiety|sedih|capek|lelah|burnout|overthinking|galau|tertekan/.test(q)) return R('Kedengarannya kamu sedang lelah. Itu wajar, apalagi saat jadwal kuliah padat. 🤍\n- Coba napas 4-7-8: tarik 4 detik, tahan 7, buang 8 (ulang 4x).\n- Bergerak ringan 10–20 menit; olahraga terbukti menurunkan stres.\n- Tidur cukup dan makan teratur.\n- Ceritakan ke teman, kakak pembina, atau pelayanan pastoral PMKP.\n- Bila berlangsung lama atau mengganggu kuliah, layanan konseling kampus siap membantu.');
  if (/hasil|cek|skrining|kesehatan(ku)?|interpretasi|arti/.test(q)) {
    const r = ringkas();
    return R(r ? r + '\nIni skrining, bukan diagnosis. Grafik perkembangan ada di menu **Perjalanan**.' : 'Kamu belum punya hasil cek. Hasil akan muncul setelah petugas memeriksamu di SSO. Sambil menunggu, isi kuesioner kebiasaan sehat agar saranmu lebih pas.', r ? [{ label: 'Lihat Perjalanan', go: 'perjalanan' }] : [{ label: 'Isi kuesioner', go: 'kuesioner' }]);
  }
  if (/kuesioner|kebiasaan/.test(q)) return R('Kuesioner kebiasaan sehat hanya 1 menit (tidur, olahraga, minuman manis, rokok, lama duduk). Jawabanmu membuat saran di Beranda lebih personal.', [{ label: 'Isi kuesioner', go: 'kuesioner' }]);
  return R(`Maaf ${nama}, aku belum paham pertanyaan itu 🙏 Saat ini aku bisa membantu soal:\n- hasil cek (tensi, nadi, IMT, lingkar pinggang)\n- olahraga, tidur, makan, stres, berhenti merokok\n- fitur website: PIN, email PDF, tanggal lahir, vote, nilai SSO, kehadiran, dokumentasi\nCoba tulis dengan kata kunci, misalnya "tips tidur" atau "cara ganti PIN".`);
}
document.addEventListener('click', (e) => {
  const ai = $('#ai'); if (!ai || !ai.contains(e.target)) return;
  if (e.target === ai) { tutupAI(); return; }
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  e.preventDefault(); const f = AKSI[el.dataset.act]; if (f) f(el);
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('#ai form[data-ai]'); if (!f) return; e.preventDefault();
  const i = $('#aiIn'); const v = i.value; if (!v.trim()) return; i.value = ''; kirimAI(v);
});
document.addEventListener('keydown', (e) => {
  if (!$('#ai')) return;
  if (e.key === 'Escape') { e.stopPropagation(); tutupAI(); }
  else if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'aiIn' && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); }
}, true);
document.addEventListener('input', (e) => { if (e.target.id === 'aiIn') autoTinggi(e.target); });
document.addEventListener('change', (e) => {
  if (e.target.id !== 'aiHasil') return; S.aiHasil = e.target.checked;
  try { localStorage.setItem('sso_ai_hasil', S.aiHasil ? '1' : '0'); } catch (er) { /* abaikan */ }
  toast(S.aiHasil ? 'Asisten boleh membaca ringkasan hasilmu.' : 'Asisten tidak akan membaca hasilmu.');
});

/* =====================================================================
   PEMBERITAHUAN (pengumuman kegiatan) — peserta
   ===================================================================== */
S.info = null; S.infoPopupSudah = new Set(); S.infoBuka = null;
S.infoAdm = []; S.infoEdit = null; S.infoFoto = []; S.wa = null;
const LINK_INFO = () => location.origin + location.pathname + '#info';
const JENIS_INFO = { kegiatan: ['📅', 'Kegiatan', 't-ok'], info: ['📢', 'Info', 't-izin'], peringatan: ['⚠️', 'Peringatan', 't-bad'] };
const jamTeks = (x) => x.jam_mulai ? x.jam_mulai.slice(0, 5).replace(':', '.') + (x.jam_selesai ? '–' + x.jam_selesai.slice(0, 5).replace(':', '.') : '') + ' WIB' : '';
const selisihHari = (t) => Math.round((keTanggal(t) - keTanggal(isoLokal())) / 86400000);
function hitungMundur(x) {
  if (!x.tanggal) return null; const n = selisihHari(x.tanggal);
  if (n < 0) return ['Sudah lewat', 't-muted']; if (n === 0) return ['Hari ini!', 't-bad']; if (n === 1) return ['Besok', 't-warn']; return ['H-' + n, n <= 3 ? 't-warn' : 't-ok'];
}
const mapsDari = (x) => x.maps_url || (x.lokasi ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(x.lokasi) : '');
const fotoUrl = (p) => api.fotoInfo(p);
function waHtml(t) { return esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/(^|\s)_([^_\n]+)_/g, '$1<i>$2</i>').replace(/~([^~\n]+)~/g, '<s>$1</s>').replace(/\n/g, '<br>'); }
const bawaKunci = (id) => 'sso_bawa_' + id;
function bawaSiap(id) { try { return JSON.parse(localStorage.getItem(bawaKunci(id)) || '[]'); } catch (e) { return []; } }
function kartuInfoRingkas(x, i) {
  const j = JENIS_INFO[x.jenis] || JENIS_INFO.info, hm = hitungMundur(x);
  return `<button class="infocard lift up ${x.dibaca ? '' : 'baru'}" data-act="info-buka" data-id="${esc(x.id)}" style="animation-delay:${60 + i * 60}ms">
    ${x.foto && x.foto.length ? `<img src="${esc(fotoUrl(x.foto[0]))}" alt="" loading="lazy">` : `<span class="infoic" aria-hidden="true">${j[0]}</span>`}
    <span class="infotx"><span class="row wrapx" style="gap:6px">${!x.dibaca ? '<span class="pill t-bad">Baru</span>' : ''}<span class="pill ${j[2]}">${esc(j[1])}</span>${hm ? `<span class="pill ${hm[1]}">${esc(hm[0])}</span>` : ''}</span>
      <b>${esc(x.judul)}</b>
      <span class="tiny muted">${x.tanggal ? esc(fmtTgl(x.tanggal, { weekday: 'long', day: 'numeric', month: 'long' })) + (x.jam_mulai ? ' · ' + esc(jamTeks(x)) : '') : esc((x.isi || '').slice(0, 80))}${x.lokasi ? ' · 📍 ' + esc(x.lokasi) : ''}</span></span>${I.right}</button>`;
}
function vInfo() {
  const g = S.info || [], datang = g.filter((x) => x.tanggal && selisihHari(x.tanggal) >= 0), umum = g.filter((x) => !x.tanggal), lewat = g.filter((x) => x.tanggal && selisihHari(x.tanggal) < 0);
  const blok = (judul, arr, off) => arr.length ? `<h2 class="up" style="animation-delay:${off}ms">${judul}</h2><div class="stack">${arr.map((x, i) => kartuInfoRingkas(x, i)).join('')}</div>` : '';
  return `<div class="wrap">
  <div class="up"><a class="small" href="#beranda">← Beranda</a><h1>Pemberitahuan</h1><p class="small muted">Rencana kegiatan, lokasi, barang bawaan, dan info penting dari panitia SSO.</p></div>
  ${g.length ? blok('Akan datang', datang, 40) + blok('Info', umum, 80) + blok('Sudah lewat', lewat, 120) : '<div class="card up"><p class="muted">Belum ada pemberitahuan. Kalau panitia membuat pengumuman, kamu akan melihatnya di sini.</p></div>'}
  </div>${navPeserta('beranda')}`;
}
function detailInfo(x, pratinjau) {
  const j = JENIS_INFO[x.jenis] || JENIS_INFO.info, hm = hitungMundur(x), mp = mapsDari(x), siap = bawaSiap(x.id);
  const telp = (x.kontak || '').match(/(\+?62|0)8[0-9 \-]{7,14}/);
  return `${x.foto && x.foto.length ? `<div class="infofoto">${x.foto.map((p, i) => `<img src="${esc(fotoUrl(p))}" alt="Foto lokasi ${i + 1}" ${i ? 'loading="lazy"' : ''}>`).join('')}</div>${x.foto.length > 1 ? `<p class="tiny muted" style="text-align:center;margin-top:-4px">Geser untuk melihat ${x.foto.length} foto →</p>` : ''}` : ''}
    <div class="row wrapx" style="gap:6px"><span class="pill ${j[2]}">${j[0]} ${esc(j[1])}</span>${hm ? `<span class="pill ${hm[1]}">${esc(hm[0])}</span>` : ''}</div>
    <h2 style="font-size:22px;line-height:1.25">${esc(x.judul)}</h2>
    ${x.tanggal || x.lokasi ? `<div class="infodetail">
      ${x.tanggal ? `<div><span aria-hidden="true">📅</span><div><b>${esc(fmtTgl(x.tanggal, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</b>${x.jam_mulai ? `<div class="small muted">⏰ ${esc(jamTeks(x))}</div>` : ''}</div></div>` : ''}
      ${x.lokasi ? `<div><span aria-hidden="true">📍</span><div><b>${esc(x.lokasi)}</b></div></div>` : ''}
      <div class="row wrapx" style="gap:8px">${mp ? `<a class="btn sm" href="${esc(mp)}" target="_blank" rel="noopener">🗺️ Buka Google Maps</a>` : ''}${x.tanggal && !pratinjau ? `<button class="btn sm ghost" data-act="info-ics" data-id="${esc(x.id)}">🔔 Simpan ke kalender</button>` : ''}</div>
    </div>` : ''}
    ${x.peringatan ? `<div class="infowarn"><b>⚠️ Perhatian</b><div>${waHtml(x.peringatan)}</div></div>` : ''}
    ${x.bawa && x.bawa.length ? `<div class="infobawa"><div class="row between"><b>🎒 Yang perlu dibawa</b><span class="tiny muted" id="bawaN">${siap.filter((s) => x.bawa.includes(s)).length}/${x.bawa.length} siap</span></div>
      ${x.bawa.map((b) => `<label class="bawa"><input type="checkbox" data-input="bawa" data-id="${esc(x.id)}" value="${esc(b)}" ${siap.includes(b) ? 'checked' : ''} ${pratinjau ? 'disabled' : ''}><span>${esc(b)}</span></label>`).join('')}</div>` : ''}
    ${x.isi ? `<div class="infoisi">${fmtAI(x.isi)}</div>` : ''}
    ${x.kontak ? `<div class="small"><b>Narahubung:</b> ${esc(x.kontak)}${telp ? ` · <a href="https://wa.me/${esc(telp[0].replace(/[^0-9]/g, '').replace(/^0/, '62'))}" target="_blank" rel="noopener">Chat WA</a>` : ''}</div>` : ''}`;
}
function bukaInfo(id, opsi = {}) {
  const x = opsi.data || (S.info || []).find((y) => String(y.id) === String(id)); if (!x) return;
  S.infoBuka = x.id; let el = $('#infoSheet');
  if (!el) { el = document.createElement('div'); el.id = 'infoSheet'; el.className = 'aiwrap'; document.body.appendChild(el); }
  const sisa = (S.info || []).filter((y) => !y.dibaca && y.tampil_popup && y.id !== x.id && !S.infoPopupSudah.has(y.id));
  el.innerHTML = `<div class="aisheet infosheet" role="dialog" aria-modal="true" aria-label="${esc(x.judul)}">
    <header class="aihead"><span class="agava">${I.bel}</span><div style="flex:1"><b>${opsi.pratinjau ? 'Pratinjau pemberitahuan' : opsi.popup ? 'Pemberitahuan baru' : 'Pemberitahuan'}</b><div class="tiny aistat">Panitia SSO · PMKP UNDIP</div></div><button class="iconbtn" data-act="info-tutup" aria-label="Tutup">${I.x}</button></header>
    <div class="aimsgs infobody">${detailInfo(x, opsi.pratinjau)}</div>
    <div class="infofoot">${opsi.pratinjau ? '<button class="btn block" data-act="info-tutup">Tutup pratinjau</button>' : `<button class="btn" data-act="info-oke">${sisa.length && opsi.popup ? 'Mengerti, lanjut (' + sisa.length + ' lagi) →' : 'Mengerti 👍'}</button>${rute() !== 'info' ? '<a class="btn ghost" href="#info" data-act="info-semua">Lihat semua</a>' : ''}<button class="iconbtn" data-act="info-bagikan" aria-label="Bagikan">${I.share}</button>`}</div>
  </div>`;
  el.dataset.pratinjau = opsi.pratinjau ? '1' : ''; el.dataset.popup = opsi.popup ? '1' : '';
  document.body.style.overflow = 'hidden'; $$('.slvid', app).forEach((v) => v.pause());
}
async function tandaiBaca(id) {
  const x = (S.info || []).find((y) => y.id === id); if (!x || x.dibaca) return; x.dibaca = true;
  try { await api.pesertaBacaPengumuman(S.token, id); } catch (e) { /* coba lagi lain kali */ }
  gambarBel();
}
function tutupInfo(lanjut) {
  const el = $('#infoSheet'); const id = S.infoBuka; const pr = el && el.dataset.pratinjau === '1', pop = el && el.dataset.popup === '1';
  S.infoBuka = null; if (el) el.remove(); document.body.style.overflow = '';
  if (!pr && id) { S.infoPopupSudah.add(id); tandaiBaca(id); if (rute() === 'info') { const c = $(`.infocard[data-id="${id}"]`, app); if (c) { c.classList.remove('baru'); const b = c.querySelector('.pill.t-bad'); if (b && b.textContent === 'Baru') b.remove(); } } }
  if (lanjut && pop) { if (cekPopupInfo()) return; }
  if (!pr) putarSlide();
}
function cekPopupInfo() {
  if (!S.token || rute() !== 'beranda' || $('#infoSheet') || $('#ai') || S.lb || !$('#modal').hidden) return false;
  const x = (S.info || []).find((y) => !y.dibaca && y.tampil_popup && !S.infoPopupSudah.has(y.id)); if (!x) return false;
  bukaInfo(x.id, { popup: true }); return true;
}
const belumBaca = () => (S.info || []).filter((x) => !x.dibaca).length;
function tombolBel() { const n = belumBaca(); return `<a class="belbtn ${n ? 'ada' : ''}" href="#info" aria-label="Pemberitahuan${n ? ', ' + n + ' baru' : ''}">${I.bel}${n ? `<i class="badge">${n > 9 ? '9+' : n}</i>` : ''}</a>`; }
function gambarBel() { const b = $('.belbtn', app); if (b) b.outerHTML = tombolBel(); }
function buatIcs(x) {
  const [y, m, d] = x.tanggal.split('-').map(Number);
  const pad = (n) => String(n).padStart(2, '0'), utc = (dt) => dt.getUTCFullYear() + pad(dt.getUTCMonth() + 1) + pad(dt.getUTCDate()) + 'T' + pad(dt.getUTCHours()) + pad(dt.getUTCMinutes()) + '00Z';
  const bersih = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  let mulai, selesai;
  if (x.jam_mulai) { const [h, mi] = x.jam_mulai.split(':').map(Number); const a = new Date(Date.UTC(y, m - 1, d, h - 7, mi)); mulai = 'DTSTART:' + utc(a);
    let b; if (x.jam_selesai) { const [h2, m2] = x.jam_selesai.split(':').map(Number); b = new Date(Date.UTC(y, m - 1, d, h2 - 7, m2)); if (b <= a) b = new Date(a.getTime() + 2 * 3600e3); } else b = new Date(a.getTime() + 2 * 3600e3); selesai = 'DTEND:' + utc(b); }
  else { const b = new Date(Date.UTC(y, m - 1, d + 1)); mulai = 'DTSTART;VALUE=DATE:' + x.tanggal.replace(/-/g, ''); selesai = 'DTEND;VALUE=DATE:' + b.toISOString().slice(0, 10).replace(/-/g, ''); }
  const desk = [x.peringatan ? 'PERHATIAN: ' + x.peringatan : '', x.bawa && x.bawa.length ? 'Bawa: ' + x.bawa.join(', ') : '', x.isi || '', 'Detail: ' + LINK_INFO()].filter(Boolean).join('\n\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SSO Health360//PMKP UNDIP//ID', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', 'UID:sso-info-' + x.id + '@sso-health360', 'DTSTAMP:' + utc(new Date()), mulai, selesai,
    'SUMMARY:' + bersih(x.judul), x.lokasi ? 'LOCATION:' + bersih(x.lokasi) : '', 'DESCRIPTION:' + bersih(desk), mapsDari(x) ? 'URL:' + mapsDari(x) : '',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + bersih(x.judul), 'TRIGGER:-P1D', 'END:VALARM', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + bersih(x.judul), 'TRIGGER:-PT2H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
}
function teksBagikan(x) {
  return [x.judul, x.tanggal ? '📅 ' + fmtTgl(x.tanggal, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + (x.jam_mulai ? ', ' + jamTeks(x) : '') : '', x.lokasi ? '📍 ' + x.lokasi : '', mapsDari(x) ? '🗺️ ' + mapsDari(x) : '', 'Detail: ' + LINK_INFO()].filter(Boolean).join('\n');
}
document.addEventListener('click', (e) => {
  const sh = $('#infoSheet'); if (!sh || !sh.contains(e.target)) return;
  if (e.target === sh) { tutupInfo(); return; }
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.dataset.act === 'info-semua') { tutupInfo(); return; }
  e.preventDefault(); const f = AKSI[el.dataset.act]; if (f) f(el);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#infoSheet')) { e.stopPropagation(); tutupInfo(); } }, true);
document.addEventListener('change', (e) => {
  if (e.target.dataset.input !== 'bawa') return;
  const id = e.target.dataset.id, box = e.target.closest('.infobawa');
  const v = $$('input[data-input=bawa]:checked', box).map((x) => x.value);
  try { localStorage.setItem(bawaKunci(id), JSON.stringify(v)); } catch (er) { /* abaikan */ }
  const n = $('#bawaN'); const tot = $$('input[data-input=bawa]', box).length; if (n) n.textContent = v.length + '/' + tot + ' siap';
  if (v.length === tot) { toast('Semua barang siap. Sampai jumpa di lokasi! 🎒'); konfeti(e.target, true); }
});

/* =====================================================================
   PENGUMUMAN & WHATSAPP — petugas
   ===================================================================== */
function tInfo() {
  const g = S.infoAdm || [], ro = S.admin.peran === 'pengurus', adaWa = S.list.filter((p) => p.no_wa).length;
  return `<div class="row between wrapx"><div><h1>Pengumuman &amp; WhatsApp</h1><p class="small muted">Pengumuman muncul otomatis sebagai pop-up setelah peserta login, lalu tetap tersimpan di menu Pemberitahuan (ikon lonceng).</p></div>
    ${ro ? '' : `<div class="row wrapx" style="gap:8px"><button class="btn" data-act="info-baru">${S.infoEdit === 'baru' ? 'Tutup formulir' : '+ Buat pengumuman'}</button><button class="btn ghost" data-act="wa-buka">💬 Pesan WA</button><button class="btn ghost" data-act="wa-nomor">📱 Nomor WA (${adaWa}/${S.list.length})</button><button class="btn ghost" data-act="bot-buka">🤖 Bot balas otomatis</button></div>`}</div>
  ${S.infoEdit ? formInfo() : ''}
  ${g.length ? `<div class="stack">${g.map((x) => { const j = JENIS_INFO[x.jenis] || JENIS_INFO.info, hm = hitungMundur(x);
    return `<div class="card infoadm ${x.aktif ? '' : 'mati'}"><div class="row" style="align-items:flex-start;gap:12px">
      ${x.foto && x.foto.length ? `<img src="${esc(fotoUrl(x.foto[0]))}" alt="" class="infothumb" loading="lazy">` : `<span class="infoic" aria-hidden="true">${j[0]}</span>`}
      <div style="flex:1;min-width:0"><div class="row wrapx" style="gap:6px"><span class="pill ${j[2]}">${esc(j[1])}</span>${hm ? `<span class="pill ${hm[1]}">${esc(hm[0])}</span>` : ''}${x.aktif ? '' : '<span class="pill t-muted">Nonaktif</span>'}${x.tampil_popup ? '<span class="pill t-izin">Pop-up</span>' : ''}</div>
        <h2 style="margin-top:4px">${esc(x.judul)}</h2><p class="small muted">${x.tanggal ? esc(fmtTgl(x.tanggal, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + (x.jam_mulai ? ' · ' + esc(jamTeks(x)) : '') : 'Tanpa tanggal'}${x.lokasi ? ' · 📍 ' + esc(x.lokasi) : ''}</p>
        <p class="small"><b>Dibaca ${esc(x.dibaca)}</b> dari ${esc(S.list.length)} peserta</p></div></div>
      ${ro ? '' : `<div class="row wrapx" style="gap:8px"><button class="btn sm" data-act="wa-buka" data-id="${esc(x.id)}">💬 Ingatkan via WA</button><button class="btn sm ghost" data-act="info-ubah" data-id="${esc(x.id)}">Ubah</button><button class="btn sm ghost" data-act="info-pratinjau" data-id="${esc(x.id)}">Pratinjau</button><button class="btn sm ghost" data-act="info-aktif" data-id="${esc(x.id)}">${x.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button><button class="btn sm danger" data-act="info-hapus" data-id="${esc(x.id)}">Hapus</button></div>`}
    </div>`; }).join('')}</div>` : (S.infoEdit ? '' : '<div class="card"><p class="muted">Belum ada pengumuman. Tekan “+ Buat pengumuman” untuk memberi tahu rencana SSO berikutnya.</p></div>')}`;
}
function formInfo() {
  const x = S.infoEdit === 'baru' ? { jenis: 'kegiatan', tampil_popup: true, aktif: true, bawa: [] } : (S.infoAdm.find((y) => y.id === S.infoEdit) || {});
  return `<form class="card up" data-form="info" novalidate style="max-width:820px">
    <h2>${S.infoEdit === 'baru' ? 'Pengumuman baru' : 'Ubah pengumuman'}</h2>
    ${S.infoEdit === 'baru' && S.keg && S.keg.length ? `<div><label class="lbl" for="ik">Ambil dari jadwal kegiatan (opsional)</label><select id="ik" data-input="info-keg"><option value="">— pilih kegiatan —</option>${S.keg.map((k) => `<option value="${esc(k.id)}">${esc(k.nama)} · ${esc(fmtTgl(k.tanggal))}</option>`).join('')}</select></div>` : ''}
    <div class="grid2"><div><label class="lbl" for="ij">Judul</label><input id="ij" name="judul" maxlength="120" required value="${esc(x.judul || '')}" placeholder="mis. SSO Desember: Hiking Curug Lawe"></div>
      <div><label class="lbl" for="ijn">Jenis</label><select id="ijn" name="jenis">${Object.entries(JENIS_INFO).map(([k, v]) => `<option value="${k}" ${x.jenis === k ? 'selected' : ''}>${v[0]} ${v[1]}</option>`).join('')}</select></div></div>
    <div class="grid3"><div><label class="lbl" for="it">Tanggal</label><input id="it" name="tanggal" type="date" value="${esc(x.tanggal || '')}"></div>
      <div><label class="lbl" for="im">Jam mulai</label><input id="im" name="jam_mulai" type="time" value="${esc((x.jam_mulai || '').slice(0, 5))}"></div>
      <div><label class="lbl" for="is">Jam selesai</label><input id="is" name="jam_selesai" type="time" value="${esc((x.jam_selesai || '').slice(0, 5))}"></div></div>
    <div class="grid2"><div><label class="lbl" for="il">Lokasi / titik kumpul</label><input id="il" name="lokasi" maxlength="200" value="${esc(x.lokasi || '')}" placeholder="mis. Basecamp Curug Lawe, Gunungpati"></div>
      <div><label class="lbl" for="imp">Link Google Maps</label><input id="imp" name="maps_url" inputmode="url" maxlength="600" value="${esc(x.maps_url || '')}" placeholder="tempel link dari Google Maps › Bagikan"></div></div>
    <div><label class="lbl" for="ib">Yang perlu dibawa (satu baris satu barang)</label><textarea id="ib" name="bawa" rows="4" placeholder="Air minum 1,5 L&#10;Sepatu yang tidak licin&#10;Jas hujan&#10;Obat pribadi">${esc((x.bawa || []).join('\n'))}</textarea></div>
    <div><label class="lbl" for="ipr">Peringatan (tampil menonjol)</label><textarea id="ipr" name="peringatan" rows="2" maxlength="1000" placeholder="mis. Jangan ikut trekking bila demam atau tensi ≥140/90. Jalur licin saat hujan.">${esc(x.peringatan || '')}</textarea></div>
    <div><label class="lbl" for="ii">Informasi lain</label><textarea id="ii" name="isi" rows="4" maxlength="4000" placeholder="Rundown, biaya, transportasi, dress code, dll. Baris diawali “- ” jadi daftar.">${esc(x.isi || '')}</textarea></div>
    <div><label class="lbl" for="ikt">Narahubung</label><input id="ikt" name="kontak" maxlength="160" value="${esc(x.kontak || '')}" placeholder="mis. Wira (Mikat) 0812xxxxxxx"></div>
    <div><span class="lbl">Foto tempat (maks 8, otomatis dikecilkan)</span><div class="fotogrid" id="infoFoto">${gambarFotoInfo()}</div></div>
    <div class="row wrapx" style="gap:14px"><label class="row small"><input type="checkbox" name="tampil_popup" ${x.tampil_popup !== false ? 'checked' : ''}> Tampilkan sebagai pop-up setelah login</label>
      <label class="row small"><input type="checkbox" name="aktif" ${x.aktif !== false ? 'checked' : ''}> Aktif (terlihat peserta)</label>
      ${S.infoEdit !== 'baru' ? '<label class="row small"><input type="checkbox" name="umumkan_ulang"> Umumkan ulang (muncul lagi sebagai baru)</label>' : ''}</div>
    <div id="err" class="err" role="alert" hidden></div>
    <div class="row wrapx" style="gap:8px"><button class="btn" type="submit">${S.infoEdit === 'baru' ? 'Terbitkan pengumuman' : 'Simpan perubahan'}</button><button type="button" class="btn ghost" data-act="info-pratinjau-form">Pratinjau</button><button type="button" class="btn ghost" data-act="info-batal">Batal</button></div>
  </form>`;
}
function gambarFotoInfo() {
  return S.infoFoto.map((f, i) => `<div class="fg"><img src="${esc(f.url)}" alt=""><button type="button" class="iconbtn mini" data-act="info-foto-hapus" data-id="${i}" aria-label="Hapus foto">${I.x}</button></div>`).join('')
    + (S.infoFoto.length < 8 ? `<label class="fg tambah" for="ifoto">+<span class="tiny">Foto</span><input id="ifoto" type="file" accept="image/*,.heic,.heif" multiple class="sr" data-input="info-foto"></label>` : '');
}
async function kecilkanFoto(file, maks = 1600) {
  let src = file;
  if (adalahHeic(mimeFile(file))) src = await heicKeJpg(file);
  const bmp = await createImageBitmap(src, { imageOrientation: 'from-image' }).catch(() => null); if (!bmp) throw new Error('Gambar tidak bisa dibaca.');
  const sk = Math.min(1, maks / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sk); c.height = Math.round(bmp.height * sk);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
}
function dataFormInfo(f) {
  const v = (n) => (f.elements[n] ? f.elements[n].value.trim() : '');
  let mp = v('maps_url'); if (mp && !/^https:\/\//i.test(mp)) mp = 'https://' + mp.replace(/^http:\/\//i, '');
  return { judul: v('judul'), jenis: v('jenis'), tanggal: v('tanggal'), jam_mulai: v('jam_mulai'), jam_selesai: v('jam_selesai'), lokasi: v('lokasi'), maps_url: mp,
    bawa: v('bawa').split(/\r?\n/).map((s) => s.replace(/^[-•*\s]+/, '').trim()).filter(Boolean), isi: v('isi'), peringatan: v('peringatan'), kontak: v('kontak'),
    tampil_popup: !!(f.elements.tampil_popup && f.elements.tampil_popup.checked), aktif: !!(f.elements.aktif && f.elements.aktif.checked), umumkan_ulang: !!(f.elements.umumkan_ulang && f.elements.umumkan_ulang.checked) };
}

/* ---------- WhatsApp: AI agent → pesan → WA ---------- */
function templatWa(x) {
  if (!x) return 'Shalom {nama}! 👋\n\n…tulis pesanmu di sini…\n\nTuhan memberkati 🙏\n— Panitia SSO PMKP UNDIP';
  const mp = mapsDari(x), hm = x.tanggal ? selisihHari(x.tanggal) : null;
  const kapan = hm === 0 ? '*hari ini*' : hm === 1 ? '*besok*' : hm > 1 ? hm + ' hari lagi' : '';
  return [`Shalom {nama}! 👋`, '', `Mengingatkan ${x.jenis === 'peringatan' ? '⚠️ ' : ''}*${x.judul}*${kapan ? ' ' + kapan : ''} ya!`,
    x.tanggal ? `📅 ${fmtTgl(x.tanggal, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}` : '', x.jam_mulai ? `⏰ ${jamTeks(x)}` : '',
    x.lokasi ? `📍 ${x.lokasi}` : '', mp ? '🗺️ {maps}' : '',
    x.bawa && x.bawa.length ? '\n🎒 *Yang perlu dibawa:*\n' + x.bawa.map((b) => '• ' + b).join('\n') : '',
    x.peringatan ? `\n⚠️ *Penting:* ${x.peringatan}` : '', '', 'Detail & foto lokasi: {link}', 'Sampai jumpa, jangan lupa ajak teman! 🙌', '— Panitia SSO PMKP UNDIP'].filter((s, i, a) => s !== '' || (a[i - 1] !== '' && i > 0)).join('\n').replace(/\n{3,}/g, '\n\n');
}
function isiUmum(t, x) {
  return String(t || '').replace(/\{judul\}/g, x ? x.judul : '').replace(/\{tanggal\}/g, x && x.tanggal ? fmtTgl(x.tanggal, { weekday: 'long', day: 'numeric', month: 'long' }) : '')
    .replace(/\{jam\}/g, x ? jamTeks(x) : '').replace(/\{lokasi\}/g, x ? x.lokasi || '' : '').replace(/\{maps\}/g, x ? mapsDari(x) : '').replace(/\{link\}/g, LINK_INFO());
}
const isiPribadi = (t, p) => t.replace(/\{nama\}/g, namaDepan(p.nama_lengkap)).replace(/\{kode\}/g, p.kode || '').replace(/\{bidang\}/g, p.bidang || '');
const linkWa = (p, t) => 'https://wa.me/' + p.no_wa + '?text=' + encodeURIComponent(t);
function penerimaWa() {
  const w = S.wa, x = w.info; let L = S.list.slice();
  if (w.filter === 'belum' && x) { const sudah = new Set(x.dibaca_oleh || []); L = L.filter((p) => !sudah.has(p.id)); }
  else if (w.filter.startsWith('bidang:')) { const b = w.filter.slice(7); L = L.filter((p) => (p.bidang || '') === b); }
  else if (w.filter === 'manual') L = L.filter((p) => w.pilih.has(p.id));
  return L;
}
function htmlPenerima() {
  const w = S.wa, L = penerimaWa(), ada = L.filter((p) => p.no_wa), q = (w.cari || '').toLowerCase();
  const daftar = (w.filter === 'manual' ? S.list : L).filter((p) => !q || p.nama_lengkap.toLowerCase().includes(q) || (p.bidang || '').toLowerCase().includes(q));
  return `<div class="small"><b>${ada.length} penerima</b> siap dikirimi${L.length - ada.length ? ` · <span style="color:var(--warn)">${L.length - ada.length} belum punya nomor WA</span> <button type="button" class="linkbtn" data-act="wa-nomor">isi nomor</button>` : ''}</div>
    <input type="search" id="waCari" placeholder="Cari nama atau bidang…" value="${esc(w.cari || '')}" style="margin:6px 0">
    <div class="walist">${daftar.map((p) => `<label class="warow ${p.no_wa ? '' : 'tanpa'}"><input type="checkbox" data-input="wa-pilih" value="${esc(p.id)}" ${!p.no_wa ? 'disabled' : w.filter === 'manual' ? (w.pilih.has(p.id) ? 'checked' : '') : 'checked disabled'}><span>${esc(p.nama_lengkap)}<span class="tiny muted"> · ${esc(p.bidang || '–')}</span></span><span class="tiny muted">${p.no_wa ? '+' + esc(p.no_wa) : 'tanpa nomor'}</span></label>`).join('') || '<p class="small muted">Tidak ada peserta.</p>'}</div>`;
}
function pratinjauWa() {
  const w = S.wa, p = penerimaWa().find((y) => y.no_wa) || S.list[0] || { nama_lengkap: 'Teman', kode: 'SSO-XXXXX', bidang: '' };
  return `<div class="tiny muted">Pratinjau untuk ${esc(namaDepan(p.nama_lengkap))}:</div><div class="wabubble">${waHtml(isiPribadi(isiUmum(w.pesan, w.info), p))}</div>`;
}
function htmlWa() {
  const w = S.wa, x = w.info, bidang = Array.from(new Set(S.list.map((p) => p.bidang).filter(Boolean))).sort();
  const opsi = [['semua', 'Semua anggota']].concat(x ? [['belum', 'Belum membaca pengumuman']] : [], bidang.map((b) => ['bidang:' + b, 'Bidang ' + b]), [['manual', 'Pilih manual']]);
  return `<div class="row between"><div><h2>💬 Kirim pesan WhatsApp</h2><p class="small muted">${x ? 'Pengingat untuk: <b>' + esc(x.judul) + '</b>' : 'Pesan bebas ke anggota'}</p></div><button class="iconbtn" data-act="tutup" aria-label="Tutup">✕</button></div>
    <div><label class="lbl" for="waF">Penerima</label><select id="waF" data-input="wa-filter">${opsi.map(([k, t]) => `<option value="${esc(k)}" ${w.filter === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
    <div id="waPen">${htmlPenerima()}</div>
    <div class="waai"><label class="lbl" for="waIns">✨ Asisten AI menulis pesan</label><div class="row" style="gap:8px"><input id="waIns" maxlength="300" placeholder="mis. nada santai, tekankan bawa jas hujan, ajak teman" style="flex:1"><button type="button" class="btn sm" data-act="wa-ai">Tulis</button></div></div>
    <div><label class="lbl" for="waP">Isi pesan</label><textarea id="waP" rows="9" maxlength="3000">${esc(w.pesan)}</textarea>
      <div class="row wrapx" style="gap:6px;margin-top:6px">${['{nama}', '{judul}', '{tanggal}', '{jam}', '{lokasi}', '{maps}', '{link}'].map((k) => `<button type="button" class="chip mini" data-act="wa-sisip" data-id="${k}">${k}</button>`).join('')}</div></div>
    <div id="waPv">${pratinjauWa()}</div>
    <div class="wastat" id="waStat">${w.gateway === null ? 'Memeriksa WA otomatis…' : w.gateway && w.gateway.tersambung ? `🟢 WA otomatis tersambung (+${esc(w.gateway.nomor || '')})${w.gateway.kuota != null ? ' · kuota ' + esc(w.gateway.kuota) : ''}` : w.gateway && w.gateway.status === 'ok' ? '🔴 Perangkat WA di Fonnte terputus. Buka fonnte.com lalu scan ulang QR.' : '⚪ WA otomatis belum diaktifkan. Gunakan “Kirim satu-satu” (gratis), atau aktifkan Fonnte (lihat README).'}</div>
    <div class="row wrapx" style="gap:8px">${EXT ? `<button class="btn" data-act="wa-ekstensi">${AGEN_HP() ? '🤖 Kirim otomatis dari HP ini' : '🧩 Otomatis via WhatsApp Web'} (${penerimaWa().filter((p) => p.no_wa).length})</button>` : ''}<button class="btn ${EXT ? 'ghost' : ''}" data-act="wa-manual">📲 Kirim satu-satu (${penerimaWa().filter((p) => p.no_wa).length})</button>${w.gateway && w.gateway.tersambung ? '<button class="btn ghost" data-act="wa-otomatis">🤖 Otomatis via Fonnte</button>' : ''}</div>
    ${EXT ? '' : '<button type="button" class="linkbtn small" data-act="wa-pasang" style="align-self:flex-start">🧩 Ingin kirim otomatis gratis dengan nama masing-masing? Pasang ekstensi Chrome atau aplikasi Android “SSO WA Agen” →</button>'}
    <p class="tiny muted">${EXT ? (AGEN_HP() ? 'Otomatis: dikirim dari WhatsApp di HP ini satu per satu, jeda acak 10–25 detik. Biarkan layar menyala & jangan sentuh HP selama mengirim. ' : 'Otomatis: dikirim dari WhatsApp Web-mu satu per satu dengan jeda acak 10–25 detik (aman). ') : ''}Satu-satu: WhatsApp-mu terbuka dengan pesan siap kirim, tinggal tekan Kirim lalu kembali ke sini.</p>`;
}
function htmlAntreWa() {
  const w = S.wa, a = w.antre, n = a.list.length;
  if (a.i >= n) return `<div style="text-align:center;display:flex;flex-direction:column;gap:12px;align-items:center"><div style="font-size:48px">🎉</div><h2>Selesai!</h2><p class="small muted">${a.dibuka} dari ${n} pesan dibuka di WhatsApp${a.lewat ? ', ' + a.lewat + ' dilewati' : ''}.</p><button class="btn" data-act="tutup">Tutup</button></div>`;
  const p = a.list[a.i], t = isiPribadi(isiUmum(w.pesan, w.info), p);
  return `<div class="row between"><h2>📲 Kirim satu-satu · ${a.i + 1}/${n}</h2><button class="iconbtn" data-act="wa-kembali-edit" aria-label="Kembali ke pesan">✕</button></div>
    <div class="prog"><i style="width:${Math.round((a.i / n) * 100)}%"></i></div>
    <div class="row" style="gap:10px"><div class="infoic" aria-hidden="true">👤</div><div><b>${esc(p.nama_lengkap)}</b><div class="tiny muted">+${esc(p.no_wa)} · ${esc(p.bidang || '–')}</div></div></div>
    <div class="wabubble">${waHtml(t)}</div>
    <a class="btn block wabuka" href="${esc(linkWa(p, t))}" target="_blank" rel="noopener">Buka WhatsApp → ${esc(namaDepan(p.nama_lengkap))}</a>
    <div class="row wrapx" style="gap:8px;justify-content:space-between"><button class="btn sm ghost" data-act="wa-mundur" ${a.i ? '' : 'disabled'}>← Sebelumnya</button><button class="btn sm ghost" data-act="wa-lewati">Lewati</button><button class="btn sm ghost" data-act="wa-selesai">Selesai</button></div>
    <p class="tiny muted">Setelah menekan Kirim di WhatsApp, kembali ke tab ini; orang berikutnya otomatis disiapkan.</p>`;
}
function segarPenerima() { const b = $('#waPen'); if (!b) return; const l = $('.walist', b), st = l ? l.scrollTop : 0; b.innerHTML = htmlPenerima(); const l2 = $('.walist', b); if (l2) l2.scrollTop = st; }
function gambarWa() { const m = $('#modal'); if (!m || m.hidden || !S.wa) return; const d = m.querySelector('[role=dialog]'); if (d) d.innerHTML = S.ext ? htmlExt() : S.wa.pasang ? htmlPasangExt() : S.wa.antre ? htmlAntreWa() : htmlWa(); }
async function bukaWa(id) {
  const x = id ? S.infoAdm.find((y) => String(y.id) === String(id)) : null;
  S.wa = { info: x, filter: x && (x.dibaca || 0) > 0 ? 'belum' : 'semua', pilih: new Set(), cari: '', pesan: templatWa(x), gateway: null, antre: null };
  if (S.ext && !S.ext.berjalan) S.ext = null;
  modal(S.ext ? htmlExt() : htmlWa()); $('#modal').classList.add('lebar');
  try { const r = await api.kirimWa({ aksi: 'status' }); S.wa.gateway = r || { status: 'belum_aktif' }; } catch (e) { S.wa.gateway = { status: 'error' }; }
  if (!S.wa.antre) { const m = htmlWa().match(/<div class="wastat" id="waStat">([\s\S]*?)<\/div>/); const st = $('#waStat'); if (st && m) st.innerHTML = m[1]; const b = $('[data-act=wa-otomatis]'); if (b) b.disabled = !(S.wa.gateway && S.wa.gateway.tersambung); }
}
function formWaNomor() {
  const tanpa = S.list.filter((p) => !p.no_wa);
  modal(`<div class="row between"><h2>📱 Nomor WhatsApp anggota</h2><button class="iconbtn" data-act="tutup" aria-label="Tutup">✕</button></div>
    <p class="small muted">${S.list.length - tanpa.length} dari ${S.list.length} anggota sudah punya nomor. Tempel daftar dari Excel/Sheets/grup: satu baris <b>Nama lengkap atau Kode ; Nomor WA</b>. Peserta juga bisa mengisi sendiri di menu Profil.</p>
    <form data-form="wa-massal" novalidate style="display:flex;flex-direction:column;gap:10px"><textarea id="waMas" name="daftar" rows="8" placeholder="Yohana Simanjuntak ; 0812 3456 7890&#10;SSO-7KQ2M ; 6281234567890" style="font-family:ui-monospace,monospace;font-size:14px"></textarea>
    <div id="waMasPv" class="small muted">Belum ada baris.</div><div id="err" class="err" role="alert" hidden></div><button class="btn" type="submit">Simpan nomor</button></form>
    ${tanpa.length ? `<details><summary class="small" style="cursor:pointer;font-weight:700">Belum punya nomor (${tanpa.length})</summary><p class="small muted" style="margin-top:6px">${tanpa.map((p) => esc(p.nama_lengkap)).join(', ')}</p></details>` : ''}`);
  $('#modal').classList.add('lebar');
}
function bacaWaMassal(teks) {
  const hasil = [], salahB = [];
  String(teks || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean).forEach((b, i) => {
    const k = b.split(/\t|;|\|/).map((s) => s.trim()); const [kunci, nomor] = k.length >= 2 ? [k[0], k[k.length - 1]] : [b.replace(/[+\d\s-]+$/, '').trim(), (b.match(/[+\d][\d\s-]{8,}$/) || [''])[0]];
    const kc = (kunci || '').toLowerCase().replace(/\s+/g, ' ');
    const p = S.list.find((x) => x.kode.toLowerCase() === kc) || S.list.find((x) => x.nama_lengkap.toLowerCase() === kc) || S.list.filter((x) => x.nama_lengkap.toLowerCase().startsWith(kc)).length === 1 && S.list.find((x) => x.nama_lengkap.toLowerCase().startsWith(kc));
    const d = String(nomor || '').replace(/\D/g, ''), wa = d.startsWith('0') ? '62' + d.slice(1) : d.startsWith('8') ? '62' + d : d;
    if (!p || !/^62\d{8,13}$/.test(wa)) salahB.push(i + 1); else hasil.push({ id: p.id, wa, nama: p.nama_lengkap });
  });
  return { hasil, salahB };
}
document.addEventListener('input', (e) => {
  const t = e.target; if (!t.closest || !t.closest('#modal')) return;
  if (t.id === 'waP' && S.wa) { S.wa.pesan = t.value; const pv = $('#waPv'); if (pv) pv.innerHTML = pratinjauWa(); }
  else if (t.id === 'waCari' && S.wa) { S.wa.cari = t.value; const b = $('#waPen'); if (b) { b.innerHTML = htmlPenerima(); const c = $('#waCari'); c.focus(); c.setSelectionRange(c.value.length, c.value.length); } }
  else if (t.id === 'waMas') { const m = bacaWaMassal(t.value); const pv = $('#waMasPv'); if (pv) pv.innerHTML = m.hasil.length || m.salahB.length ? `<b>${m.hasil.length}</b> nomor cocok${m.salahB.length ? ` · <span style="color:var(--bad)">baris ${esc(m.salahB.slice(0, 10).join(', '))}${m.salahB.length > 10 ? '…' : ''} tidak cocok nama/kode atau nomornya salah</span>` : ''}` : 'Belum ada baris.'; }
});
document.addEventListener('change', (e) => {
  const t = e.target; if (!t.closest || !t.closest('#modal') || !S.wa) return;
  if (t.dataset.input === 'wa-filter') { S.wa.filter = t.value; if (t.value === 'manual' && !S.wa.pilih.size) S.list.forEach((p) => { if (p.no_wa) S.wa.pilih.add(p.id); }); segarPenerima(); const pv = $('#waPv'); if (pv) pv.innerHTML = pratinjauWa(); const bm = $('[data-act=wa-manual]'); if (bm) bm.textContent = '📲 Kirim satu-satu (' + penerimaWa().filter((p) => p.no_wa).length + ')'; }
  else if (t.dataset.input === 'wa-pilih') { if (t.checked) S.wa.pilih.add(t.value); else S.wa.pilih.delete(t.value); segarPenerima(); const bm = $('[data-act=wa-manual]'); if (bm) bm.textContent = '📲 Kirim satu-satu (' + penerimaWa().filter((p) => p.no_wa).length + ')'; }
});
// Tautan "Buka WhatsApp": biarkan terbuka di tab/aplikasi WA, lalu siapkan orang berikutnya.
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a.wabuka'); if (!a || !S.wa || !S.wa.antre) return;
  const q = S.wa.antre; q.dibuka++; getar(10);
  setTimeout(() => { q.i++; if (q.i >= q.list.length) api.catatWa(S.wa.info && S.wa.info.id, q.dibuka, 'manual'); gambarWa(); }, 700);
});
app.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.input === 'info-foto') {
    const fs = Array.from(t.files || []).slice(0, 8 - S.infoFoto.length); t.value = ''; if (!fs.length) return;
    toast('Menyiapkan ' + fs.length + ' foto…');
    for (const f of fs) { try { const b = await kecilkanFoto(f); S.infoFoto.push({ blob: b, url: URL.createObjectURL(b) }); } catch (er) { toast(f.name + ': ' + er.message); } }
    const box = $('#infoFoto'); if (box) box.innerHTML = gambarFotoInfo();
  } else if (t.dataset.input === 'info-keg') {
    const k = (S.keg || []).find((y) => String(y.id) === t.value); const f = t.closest('form'); if (!k || !f) return;
    if (!f.elements.judul.value) f.elements.judul.value = k.nama; f.elements.tanggal.value = k.tanggal;
  }
});

Object.assign(AKSI, {
  'info-buka': (el) => bukaInfo(el.dataset.id),
  'info-tutup': () => tutupInfo(),
  'info-oke': () => tutupInfo(true),
  'info-ics': async (el) => { const x = (S.info || []).find((y) => String(y.id) === el.dataset.id); if (!x) return; await unduhBlob(new Blob([buatIcs(x)], { type: 'text/calendar;charset=utf-8' }), ('SSO ' + x.judul).replace(/[^\p{L}\p{N} ._-]/gu, '').trim() + '.ics'); toast('Buka file .ics untuk menyimpan ke kalender (ada pengingat H-1 & 2 jam sebelumnya).'); },
  'info-bagikan': async () => { const x = (S.info || []).find((y) => y.id === S.infoBuka); if (!x) return; const t = teksBagikan(x); if (navigator.share) { try { await navigator.share({ title: x.judul, text: t }); return; } catch (e) { if (e && e.name === 'AbortError') return; } } salin(t, 'Info disalin. Tempel ke grup WA, ya!'); },
  'info-baru': async () => { if (S.infoEdit === 'baru') { S.infoEdit = null; S.infoFoto = []; } else { S.infoEdit = 'baru'; S.infoFoto = []; try { S.keg = await api.daftarKegiatan(); } catch (e) { S.keg = []; } } $('#tab').innerHTML = tInfo(); if (S.infoEdit) $('#ij').focus(); },
  'info-batal': () => { S.infoEdit = null; S.infoFoto = []; $('#tab').innerHTML = tInfo(); },
  'info-ubah': (el) => { const x = S.infoAdm.find((y) => String(y.id) === el.dataset.id); if (!x) return; S.infoEdit = x.id; S.infoFoto = (x.foto || []).map((p) => ({ path: p, url: fotoUrl(p) })); $('#tab').innerHTML = tInfo(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
  'info-foto-hapus': (el) => { S.infoFoto.splice(Number(el.dataset.id), 1); const b = $('#infoFoto'); if (b) b.innerHTML = gambarFotoInfo(); },
  'info-pratinjau': (el) => { const x = S.infoAdm.find((y) => String(y.id) === el.dataset.id); if (x) bukaInfo(null, { data: x, pratinjau: true }); },
  'info-pratinjau-form': () => { const f = $('form[data-form=info]'); if (!f) return; const d = dataFormInfo(f); if (!d.judul) return toast('Isi judul dulu.'); bukaInfo(null, { data: Object.assign({ id: 'pv' }, d, { foto: [] }), pratinjau: true }); const box = $('#infoSheet .infobody'); if (box && S.infoFoto.length) box.insertAdjacentHTML('afterbegin', `<div class="infofoto">${S.infoFoto.map((f2) => `<img src="${esc(f2.url)}" alt="">`).join('')}</div>`); },
  'info-aktif': async (el) => { const x = S.infoAdm.find((y) => String(y.id) === el.dataset.id); if (!x) return; sibuk(el, true, '…'); try { await api.simpanPengumuman(x.id, Object.assign({}, x, { aktif: !x.aktif, umumkan_ulang: false })); toast(x.aktif ? 'Pengumuman disembunyikan dari peserta.' : 'Pengumuman aktif lagi.'); muatTab(); } catch (e) { toast(e.message); sibuk(el, false); } },
  'info-hapus': async (el) => { const x = S.infoAdm.find((y) => String(y.id) === el.dataset.id); if (!x || !confirm('Hapus pengumuman “' + x.judul + '” beserta fotonya? Tindakan ini tidak bisa dibatalkan.')) return; sibuk(el, true, 'Menghapus…'); try { await api.hapusPengumuman(x.id); toast('Pengumuman dihapus.'); muatTab(); } catch (e) { toast(e.message); sibuk(el, false); } },
  'wa-buka': (el) => bukaWa(el.dataset.id),
  'wa-nomor': () => formWaNomor(),
  'wa-sisip': (el) => { const t = $('#waP'); if (!t) return; const a = t.selectionStart ?? t.value.length; t.value = t.value.slice(0, a) + el.dataset.id + t.value.slice(t.selectionEnd ?? a); t.focus(); t.setSelectionRange(a + el.dataset.id.length, a + el.dataset.id.length); S.wa.pesan = t.value; $('#waPv').innerHTML = pratinjauWa(); },
  'wa-ai': async (el) => {
    const w = S.wa; const ins = ($('#waIns') || {}).value || ''; sibuk(el, true, 'Menulis…');
    try {
      const x = w.info; const info = x ? { judul: x.judul, jenis: x.jenis, tanggal: x.tanggal ? fmtTgl(x.tanggal, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : null, jam: jamTeks(x) || null, lokasi: x.lokasi, ada_link_maps: !!mapsDari(x), bawa: x.bawa, peringatan: x.peringatan, info_lain: (x.isi || '').slice(0, 1200), kontak: x.kontak } : { catatan: 'pesan bebas dari panitia' };
      const r = await api.tulisWa(info, ins);
      if (r && r.status === 'ok' && r.teks) { w.pesan = r.teks; toast('Pesan ditulis oleh AI. Periksa dulu sebelum dikirim, ya.'); }
      else { w.pesan = templatWa(x); toast(r && r.status === 'belum_aktif' ? 'AI belum aktif; memakai template pintar. Aktifkan kunci AI di Supabase untuk tulisan AI.' : 'AI sedang sibuk; memakai template pintar.'); }
      const t = $('#waP'); if (t) t.value = w.pesan; $('#waPv').innerHTML = pratinjauWa();
    } catch (e) { toast(e.message); } finally { sibuk(el, false); }
  },
  'wa-manual': () => { const L = penerimaWa().filter((p) => p.no_wa); if (!L.length) return toast('Belum ada penerima dengan nomor WhatsApp.'); if ((S.wa.pesan || '').trim().length < 5 || S.wa.pesan.includes('…tulis pesanmu di sini…')) return toast('Isi pesannya dulu (ganti tulisan “…tulis pesanmu di sini…”).'); S.wa.antre = { list: L, i: 0, dibuka: 0, lewat: 0 }; gambarWa(); },
  'wa-lewati': () => { const q = S.wa.antre; q.lewat++; q.i++; if (q.i >= q.list.length) api.catatWa(S.wa.info && S.wa.info.id, q.dibuka, 'manual'); gambarWa(); },
  'wa-mundur': () => { const q = S.wa.antre; q.i = Math.max(0, q.i - 1); gambarWa(); },
  'wa-selesai': () => { const q = S.wa.antre; if (q.dibuka) api.catatWa(S.wa.info && S.wa.info.id, q.dibuka, 'manual'); q.i = q.list.length; gambarWa(); },
  'wa-kembali-edit': () => { S.wa.antre = null; S.wa.pasang = false; gambarWa(); },
  'wa-otomatis': async (el) => {
    const w = S.wa, L = penerimaWa().filter((p) => p.no_wa); if (!L.length) return toast('Belum ada penerima dengan nomor WhatsApp.');
    const pesan = isiUmum(w.pesan, w.info).trim(); if (pesan.length < 5 || pesan.includes('…tulis pesanmu di sini…')) return toast('Isi pesannya dulu.');
    if (!confirm('Kirim pesan ini ke ' + L.length + ' orang dari nomor WhatsApp-mu? Pesan dikirim bertahap (±' + Math.ceil((L.length * 14) / 60) + ' menit).')) return;
    sibuk(el, true, 'Mengirim…');
    try { const r = await api.kirimWa({ aksi: 'kirim', peserta_ids: L.map((p) => p.id), pesan, pengumuman_id: w.info ? w.info.id : null });
      if (r.status === 'antre') { tutupModal(); toast('✓ ' + r.jumlah + ' pesan masuk antrean WA. ' + r.pesan); konfeti(); } else { toast(r.pesan || 'Gagal mengirim.'); sibuk(el, false); } }
    catch (e) { toast(e.message); sibuk(el, false); }
  }
});
Object.assign(FORM, {
  async info(f, btn) {
    const d = dataFormInfo(f);
    if (d.judul.length < 3) return salah(f, 'Isi judul pengumuman (minimal 3 huruf).');
    if (d.jam_selesai && !d.jam_mulai) return salah(f, 'Isi jam mulai dulu.');
    if (d.maps_url && !/^https:\/\/[^\s]+\.[^\s]+/.test(d.maps_url)) return salah(f, 'Link Maps belum benar. Salin dari Google Maps › Bagikan.');
    if (!d.tanggal && d.jenis === 'kegiatan') return salah(f, 'Isi tanggal kegiatan.');
    sibuk(btn, true, 'Menyimpan…');
    let id = S.infoEdit === 'baru' ? null : S.infoEdit; const lama = id ? ((S.infoAdm.find((y) => y.id === id) || {}).foto || []) : [];
    if (!id) { const r = await api.simpanPengumuman(null, Object.assign({}, d, { foto: [] })); id = r.id; }
    const paths = [];
    for (const [i, ft] of S.infoFoto.entries()) { if (ft.path) { paths.push(ft.path); continue; } btn.innerHTML = '<span class="spin" aria-hidden="true"></span> Mengunggah foto ' + (i + 1) + '…'; const p = id + '/' + uidAcak() + '.jpg'; await api.unggahInfo(p, ft.blob); paths.push(p); }
    await api.simpanPengumuman(id, Object.assign({}, d, { foto: paths }));
    const buang = lama.filter((p) => !paths.includes(p)); if (buang.length) api.hapusFotoInfo(buang);
    toast(S.infoEdit === 'baru' ? 'Pengumuman terbit! Peserta melihatnya sebagai pop-up saat login.' : 'Pengumuman diperbarui.');
    const baru = S.infoEdit === 'baru'; S.infoEdit = null; S.infoFoto = []; await muatTab(); konfeti();
    if (baru) { const x = S.infoAdm.find((y) => y.id === id); if (x && S.list.some((p) => p.no_wa) && confirm('Sekalian kirim pengingat WhatsApp ke anggota?')) bukaWa(id); }
  },
  async 'wa-massal'(f, btn) {
    const m = bacaWaMassal(f.elements.daftar.value); if (!m.hasil.length) return salah(f, 'Belum ada baris yang cocok. Format: Nama atau Kode ; Nomor');
    sibuk(btn, true, 'Menyimpan…'); const r = await api.simpanWaMassal(m.hasil.map((x) => ({ id: x.id, wa: x.wa })));
    S.list = await api.daftarPeserta(''); tutupModal(); toast(r.ok + ' nomor WA tersimpan' + (r.salah ? ', ' + r.salah + ' gagal.' : '.')); if (S.tab === 'info') $('#tab').innerHTML = tInfo();
  },
  async wa(f, btn) {
    const no = f.elements.wa.value.trim(); const setuju = f.elements.setuju.checked;
    if (!no) return salah(f, 'Isi nomor WhatsApp, atau tekan "Hapus nomor".');
    const d = no.replace(/\D/g, ''); if (!/^(0|62|8)\d{8,13}$/.test(d)) return salah(f, 'Nomor belum benar. Contoh: 081234567890');
    if (!setuju) return salah(f, 'Centang persetujuan terlebih dahulu.');
    sibuk(btn, true, 'Menyimpan…'); const r = await api.pesertaSimpanWa(S.token, no, true);
    if (!r || !r.ok) { sibuk(btn, false); return salah(f, (r && r.pesan) || 'Gagal menyimpan.'); }
    S.data.no_wa = r.no_wa; toast('Nomor WA tersimpan. Kamu akan dapat pengingat SSO!'); render(true); konfeti();
  }
});
AKSI['hapus-wa'] = async (el) => { sibuk(el, true, 'Menghapus…'); try { const r = await api.pesertaSimpanWa(S.token, '', false); if (!r.ok) { toast(r.pesan); sibuk(el, false); return; } S.data.no_wa = null; toast('Nomor WA dihapus.'); render(true); } catch (e) { toast(e.message); sibuk(el, false); } };
function kartuWaProfil(d) {
  return `<form class="card up" data-form="wa" id="formWa" style="animation-delay:130ms" novalidate>
    <div class="row" style="align-items:flex-start"><div class="pdfic" style="background:#E3F7EA;color:#128C4B">${I.wa}</div><div style="flex:1"><h2 style="font-size:17px">Pengingat lewat WhatsApp</h2>
      <p class="small muted">Panitia bisa mengingatkan jadwal, lokasi, dan barang bawaan SSO langsung ke WhatsApp-mu.</p></div></div>
    <div><label class="lbl" for="wa">Nomor WhatsApp</label><input id="wa" name="wa" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="081234567890" value="${d.no_wa ? '0' + esc(d.no_wa.slice(2)) : ''}"></div>
    <label class="row small" style="align-items:flex-start;background:var(--soft);border-radius:12px;padding:12px;cursor:pointer"><input type="checkbox" name="setuju" ${d.no_wa ? 'checked' : ''}>
      <span>Saya bersedia menerima pengingat kegiatan SSO lewat WhatsApp dari panitia. Bisa dihapus kapan saja di sini.</span></label>
    <div id="err" class="err" role="alert" hidden></div>
    <div class="row wrapx" style="gap:8px"><button class="btn" type="submit">${d.no_wa ? 'Simpan perubahan' : 'Simpan nomor'}</button>${d.no_wa ? '<button type="button" class="btn ghost" data-act="hapus-wa">Hapus nomor</button>' : ''}</div>
  </form>`;
}

/* ---------- Ekstensi Chrome "SSO WA Pengirim" (kirim otomatis lewat WhatsApp Web) ---------- */
let EXT = document.documentElement.dataset.ssoWa || null;
S.ext = null; // { total, i, hasil[], berjalan, pesan, sukses }
const URL_EKSTENSI = new URL('unduh/sso-wa-pengirim.zip', location.href.split('#')[0]).href;
const URL_APK = 'https://github.com/wira564/sso-health360/releases/download/agen-latest/sso-wa-agen.apk';
const AGEN_HP = () => String(EXT || '').startsWith('android');
window.addEventListener('message', (e) => {
  if (e.source !== window || e.origin !== location.origin || !e.data || !e.data.dariEkstensi) return;
  const d = e.data;
  if (d.type === 'SSO_WA_SIAP') { EXT = d.versi || '1'; if (S.wa && !S.wa.antre && !S.ext) gambarWa(); }
  else if (d.type === 'SSO_WA_TERIMA') { if (!d.ok) { S.ext = null; toast(d.pesan || 'Ekstensi menolak permintaan.'); gambarWa(); } }
  else if (d.type === 'SSO_WA_PROGRES' && S.ext) {
    Object.assign(S.ext, { i: d.i, total: d.total, berjalan: d.berjalan });
    if (d.hasil && !S.ext.hasil.some((h) => h.no === d.hasil.no && S.ext.hasil.length >= d.i)) S.ext.hasil.push(d.hasil);
    if (d.sedang) S.ext.sedang = d.sedang;
    if (d.selesai) { S.ext.berjalan = false; S.ext.sukses = d.sukses; getar(20); if (d.sukses) { api.catatWa(S.ext.pid, d.sukses, 'ekstensi'); konfeti(); } }
    gambarWa();
  }
});
function htmlExt() {
  const x = S.ext, pct = x.total ? Math.round((x.i / x.total) * 100) : 0, gagal = x.hasil.filter((h) => !h.ok);
  const sisaMenit = x.berjalan ? Math.max(1, Math.ceil(((x.total - x.i) * 30) / 60)) : 0;
  return `<div class="row between"><h2>${AGEN_HP() ? '🤖 Kirim otomatis dari HP' : '🧩 Kirim otomatis via WhatsApp Web'}</h2>${x.berjalan ? '' : '<button class="iconbtn" data-act="tutup" aria-label="Tutup">✕</button>'}</div>
    <div class="prog"><i style="width:${pct}%"></i></div>
    <p class="small">${x.berjalan ? `<b>Mengirim ${x.i}/${x.total}</b>${x.sedang ? ' · sedang: ' + esc(x.sedang) : ''} · perkiraan ±${sisaMenit} menit lagi` : `<b>${x.sukses || 0} dari ${x.total} pesan terkirim</b>${gagal.length ? ' · ' + gagal.length + ' gagal' : ' 🎉'}`}</p>
    <div class="walist">${x.hasil.slice().reverse().map((h) => `<div class="warow"><span>${esc(h.nama)}</span><span class="tiny" style="color:${h.ok ? 'var(--ok)' : 'var(--bad)'}">${h.ok ? '✓ terkirim' : '✕ ' + esc(h.alasan)}</span></div>`).join('') || '<p class="small muted" style="padding:10px">Menyiapkan tab WhatsApp Web…</p>'}</div>
    ${x.berjalan ? '<p class="tiny muted">' + (AGEN_HP() ? 'WhatsApp akan terbuka & tertutup sendiri. Biarkan layar menyala dan jangan sentuh HP; progres juga terlihat di tab 🤖 Agen WA.' : 'Jangan tutup tab WhatsApp Web. Kamu boleh menutup jendela ini atau membuka tab lain; progres juga terlihat di ikon ekstensi.') + '</p><button class="btn danger" data-act="wa-ext-stop">Hentikan pengiriman</button>' : `<div class="row wrapx" style="gap:8px">${gagal.length ? '<button class="btn sm ghost" data-act="wa-ext-ulang">Kirim ulang yang gagal</button>' : ''}<button class="btn sm" data-act="tutup">Selesai</button></div>`}`;
}
function htmlPasangExt() {
  return `<div class="row between"><h2>🧩 Pasang “SSO WA Pengirim”</h2><button class="iconbtn" data-act="tutup" aria-label="Tutup">✕</button></div>
    <p class="small">Ekstensi gratis untuk Chrome/Edge di laptop. Pesan dikirim dari <b>WhatsApp Web milikmu</b> satu per satu dengan nama masing-masing dan jeda acak 10–25 detik.</p>
    <ol class="small" style="padding-left:18px;display:flex;flex-direction:column;gap:6px;margin:0">
      <li><a class="btn sm" href="${esc(URL_EKSTENSI)}" download>⬇ Unduh ekstensi (.zip)</a> lalu <b>ekstrak</b> (klik kanan › Extract All).</li>
      <li>Buka <b>chrome://extensions</b> di tab baru (ketik di kolom alamat).</li>
      <li>Nyalakan <b>Developer mode</b> (kanan atas).</li>
      <li>Klik <b>Load unpacked</b> › pilih folder hasil ekstrak <b>sso-wa-pengirim</b>.</li>
      <li>Buka <b>web.whatsapp.com</b> dan login (scan QR dari HP-mu).</li>
      <li>Muat ulang halaman petugas ini. Tombol “Otomatis via WhatsApp Web” akan muncul.</li>
    </ol>
    <p class="tiny muted">Tips aman: kirim hanya ke anggota sendiri, maksimal ±250 pesan per hari (ekstensi membatasi otomatis), dan sebaiknya anggota sudah menyimpan nomormu. Ini cara tidak resmi; nomor yang dipakai berlebihan bisa dibatasi WhatsApp.</p>
    <div style="border-top:1px solid var(--line);padding-top:10px;display:flex;flex-direction:column;gap:6px"><b>📱 Atau tanpa laptop: aplikasi Android “SSO WA Agen”</b>
      <p class="small">Satu aplikasi berisi web SSO, <b>kirim massal</b> dari WhatsApp di HP-mu, dan <b>bot balas otomatis</b> 24 jam.</p>
      <ol class="small" style="padding-left:18px;margin:0;display:flex;flex-direction:column;gap:4px"><li><a class="btn sm" href="${esc(URL_APK)}">⬇ Unduh aplikasi (.apk)</a></li><li>Buka file-nya, izinkan “pasang dari sumber ini”, lalu Pasang.</li><li>Buka aplikasi › tab <b>🤖 Agen WA</b> › ikuti 3 izin yang diminta.</li><li>Masuk sebagai petugas di tab <b>🛠 Petugas</b>, lalu kirim seperti biasa.</li></ol></div>
    <button class="btn ghost" data-act="wa-kembali-edit">← Kembali ke pesan</button>`;
}
function mulaiExt(list, pid) {
  const w = S.wa;
  const antrean = list.map((p) => ({ no: p.no_wa, nama: p.nama_lengkap, teks: isiPribadi(isiUmum(w.pesan, w.info), p) }));
  S.ext = { total: antrean.length, i: 0, hasil: [], berjalan: true, pid, sukses: 0, daftar: list };
  window.postMessage({ type: 'SSO_WA_KIRIM', antrean, jeda: [10, 25], label: w.info ? w.info.judul : 'Pesan WA' }, location.origin);
  gambarWa();
}
Object.assign(AKSI, {
  'wa-ekstensi': () => {
    const L = penerimaWa().filter((p) => p.no_wa); if (!L.length) return toast('Belum ada penerima dengan nomor WhatsApp.');
    if ((S.wa.pesan || '').trim().length < 5 || S.wa.pesan.includes('…tulis pesanmu di sini…')) return toast('Isi pesannya dulu (ganti tulisan “…tulis pesanmu di sini…”).');
    if (!confirm('Kirim ke ' + L.length + ' orang lewat WhatsApp Web-mu? Pastikan WhatsApp Web sudah login di Chrome ini. Perkiraan waktu ±' + Math.ceil((L.length * 30) / 60) + ' menit.')) return;
    mulaiExt(L, S.wa.info ? S.wa.info.id : null);
  },
  'wa-ext-stop': () => { window.postMessage({ type: 'SSO_WA_BERHENTI' }, location.origin); toast('Menghentikan setelah pesan yang sedang diproses…'); },
  'wa-ext-ulang': () => { const x = S.ext; const gagalNo = new Set(x.hasil.filter((h) => !h.ok).map((h) => h.no)); const L = (x.daftar || []).filter((p) => gagalNo.has(p.no_wa)); if (!L.length) return; mulaiExt(L, x.pid); },
  'wa-pasang': () => { S.wa.pasang = true; gambarWa(); }
});

/* =====================================================================
   BOT BALAS OTOMATIS WHATSAPP — panel petugas
   ===================================================================== */
S.bot = null; // { tab, data, ilmu, edit, uji, ext }
const TEMPLAT_ILMU = [
  ['Iuran & biaya', 'Iuran SSO: Rp… per kegiatan, dibayar ke bendahara (nama/nomor) saat registrasi di lokasi. Bisa transfer ke …'],
  ['Kontak panitia', 'Narahubung SSO: … (Mikat) 08…; untuk izin tidak hadir hubungi … paling lambat H-1.'],
  ['Izin tidak hadir', 'Kalau berhalangan, kabari narahubung paling lambat H-1 dengan alasan singkat. Status akan dicatat Sakit/Izin, bukan Alpa.'],
  ['Cara login website', 'Buka https://wira564.github.io/sso-health360/ lalu masuk dengan kode peserta (contoh SSO-ABC12) dan PIN 6 angka. Lupa PIN? Minta petugas mengatur ulang.'],
  ['Pakaian & perlengkapan', 'Pakai baju olahraga yang nyaman, sepatu olahraga, bawa botol minum sendiri dan handuk kecil.'],
];
function kataKunciBot() {
  const w = new Set();
  (S.bot && S.bot.ilmu || []).filter((x) => x.aktif).forEach((x) => norm2(x.topik).split(' ').forEach((k) => { if (k.length >= 4) w.add(k); }));
  (S.infoAdm || []).filter((x) => x.aktif).forEach((x) => norm2(x.judul + ' ' + (x.lokasi || '')).split(' ').forEach((k) => { if (k.length >= 4) w.add(k); }));
  return Array.from(w).slice(0, 300);
}
function norm2(t) { return String(t || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim(); }
function htmlBot() {
  const b = S.bot, d = b.data || {}, st = d.setelan || {}, tab = b.tab;
  const tabs = [['ilmu', '📚 Pengetahuan'], ['uji', '💬 Uji bot'], ['log', '🧾 Riwayat' + ((d.log || []).filter((x) => x.status === 'diteruskan').length ? ' (' + (d.log || []).filter((x) => x.status === 'diteruskan').length + ')' : '')], ['setel', '⚙️ Setelan & sambung']];
  let isi = '';
  if (tab === 'ilmu') {
    const e = b.edit;
    isi = `<p class="small muted">Bot menjawab dari <b>pengumuman aktif</b> dan <b>jadwal kegiatan</b> (otomatis), ditambah topik di bawah. Tambahkan topik apa saja: iuran, retret, kontak, aturan, FAQ, sehingga bot bisa dipakai terus untuk kegiatan apa pun.</p>
    ${e ? `<form data-form="bot-ilmu" novalidate style="display:flex;flex-direction:column;gap:8px;background:var(--soft);border-radius:14px;padding:12px">
      <div><label class="lbl" for="bkT">Topik</label><input id="bkT" name="topik" maxlength="120" value="${esc(e.topik || '')}" placeholder="mis. Iuran & biaya"></div>
      <div><label class="lbl" for="bkI">Isi / jawaban yang benar</label><textarea id="bkI" name="isi" rows="5" maxlength="6000" placeholder="Tulis fakta selengkapnya. Bot hanya menjawab berdasarkan tulisan ini.">${esc(e.isi || '')}</textarea></div>
      <label class="row small"><input type="checkbox" name="aktif" ${e.aktif !== false ? 'checked' : ''}> Aktif (dipakai bot)</label>
      <div id="err" class="err" role="alert" hidden></div>
      <div class="row wrapx" style="gap:8px"><button class="btn sm" type="submit">Simpan topik</button><button type="button" class="btn sm ghost" data-act="bot-batal">Batal</button></div></form>`
      : `<div class="row wrapx" style="gap:6px"><button class="btn sm" data-act="bot-tambah">+ Topik baru</button>${TEMPLAT_ILMU.filter(([t]) => !(b.ilmu || []).some((x) => x.topik === t)).map(([t], i) => `<button class="chip mini" data-act="bot-templat" data-id="${i}">+ ${esc(t)}</button>`).join('')}</div>`}
    <div class="walist" style="max-height:300px">${(b.ilmu || []).map((x) => `<div class="warow" style="align-items:flex-start;cursor:default"><span><b>${esc(x.topik)}</b>${x.aktif ? '' : ' <span class="pill t-muted">nonaktif</span>'}<br><span class="tiny muted">${esc(x.isi.slice(0, 140))}${x.isi.length > 140 ? '…' : ''}</span></span><span class="row" style="gap:4px"><button class="btn sm ghost" data-act="bot-ubah" data-id="${esc(x.id)}">Ubah</button><button class="btn sm danger" data-act="bot-hapus" data-id="${esc(x.id)}">Hapus</button></span></div>`).join('') || '<p class="small muted" style="padding:10px">Belum ada topik. Bot tetap bisa menjawab dari pengumuman & jadwal.</p>'}</div>`;
  } else if (tab === 'uji') {
    const u = b.uji;
    isi = `<p class="small muted">Coba tanyakan seperti anggota bertanya di WhatsApp. Uji tidak mengirim apa pun ke WhatsApp.</p>
    <div class="row" style="gap:8px"><input id="bujiT" maxlength="500" placeholder="mis. kak besok kumpul jam berapa? bawa apa aja?" style="flex:1"><button class="btn sm" data-act="bot-uji">Tanya</button></div>
    ${u ? `<div class="wabubble" style="background:var(--soft)">${esc(u.tanya)}</div>${u.memuat ? '<p class="small muted">Bot sedang berpikir…</p>' : `<div class="small"><span class="pill ${u.tindakan === 'jawab' ? 't-ok' : u.tindakan === 'teruskan' ? 't-warn' : 't-muted'}">${u.tindakan === 'jawab' ? '✓ Bot menjawab' : u.tindakan === 'teruskan' ? '↪ Diteruskan ke panitia' : '⏸ Diabaikan (bukan urusan SSO)'}</span> <span class="tiny muted">${u.mode === 'ai' ? 'AI' : 'mode dasar (tanpa AI)'}</span></div>${u.teks ? `<div class="wabubble">${waHtml(u.teks)}</div>` : ''}${u.mode !== 'ai' ? '<p class="tiny muted">Mode dasar hanya mencocokkan kata kunci. Isi GEMINI_API_KEY (gratis) di Supabase agar bot memahami pertanyaan seperti manusia.</p>' : ''}`}` : ''}`;
  } else if (tab === 'log') {
    const L = d.log || [];
    isi = `<p class="small muted">Pertanyaan yang <b>diteruskan</b> perlu kamu balas manual. Riwayat disimpan 60 hari.</p>
    <div class="walist" style="max-height:380px">${L.map((x) => `<div class="warow" style="align-items:flex-start;cursor:default;flex-wrap:wrap"><span style="flex:1;min-width:200px"><span class="pill ${x.status === 'dijawab' ? 't-ok' : x.status === 'diteruskan' ? 't-warn' : 't-muted'}">${esc(x.status)}</span> <b>${esc(x.nama || x.no_wa || '?')}</b> <span class="tiny muted">${esc(new Date(x.waktu).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</span><br><span class="small">❓ ${esc((x.pertanyaan || '').slice(0, 200))}</span>${x.status === 'dijawab' ? `<br><span class="tiny muted">🤖 ${esc((x.jawaban || '').slice(0, 200))}</span>` : ''}</span>
      ${x.status === 'diteruskan' ? `<span class="row" style="gap:4px">${x.no_wa ? `<a class="btn sm" href="https://wa.me/${esc(x.no_wa)}" target="_blank" rel="noopener">Balas di WA</a>` : ''}<button class="btn sm ghost" data-act="bot-selesai" data-id="${esc(x.id)}">Selesai</button></span>` : ''}</div>`).join('') || '<p class="small muted" style="padding:10px">Belum ada pesan yang diproses bot.</p>'}</div>`;
  } else {
    isi = `<form data-form="bot-setel" novalidate style="display:flex;flex-direction:column;gap:8px">
      <div class="grid2"><div><label class="lbl" for="bsN">Nama bot</label><input id="bsN" name="nama_bot" maxlength="40" value="${esc(st.nama_bot || 'Asisten SSO')}"></div>
        <div><label class="lbl" for="bsT">Tanda tangan di akhir balasan</label><input id="bsT" name="tanda_tangan" maxlength="80" value="${esc(st.tanda_tangan ?? '— 🤖 Asisten SSO (balasan otomatis)')}"></div></div>
      <div class="grid2"><div><label class="lbl" for="bsM">Aktif mulai</label><input id="bsM" name="jam_mulai" type="time" value="${esc((st.jam_mulai || '06:00').slice(0, 5))}"></div><div><label class="lbl" for="bsS">Sampai</label><input id="bsS" name="jam_selesai" type="time" value="${esc((st.jam_selesai || '22:00').slice(0, 5))}"></div></div>
      <div><label class="lbl" for="bsP">Balasan saat diteruskan ke panitia</label><input id="bsP" name="pesan_teruskan" maxlength="300" value="${esc(st.pesan_teruskan || 'Pertanyaanmu sudah kuteruskan ke panitia ya, nanti dibalas langsung 🙏')}"></div>
      <label class="row small"><input type="checkbox" name="hanya_anggota" ${st.hanya_anggota !== false ? 'checked' : ''}> Hanya membalas anggota terdaftar (disarankan, agar teman/keluarga tidak dibalas bot)</label>
      <div id="err" class="err" role="alert" hidden></div><button class="btn sm" type="submit" style="align-self:flex-start">Simpan setelan</button></form>
    <div style="border-top:1px solid var(--line);padding-top:10px;display:flex;flex-direction:column;gap:8px">
      <b>Sambungkan ke ekstensi</b>
      <p class="small">${d.kunci_aktif ? '🟢 Kunci bot aktif' + (d.kunci_dipakai ? ' · terakhir dipakai ' + esc(new Date(d.kunci_dipakai).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) : ' · belum pernah dipakai') : '⚪ Belum ada kunci bot.'} · ${AGEN_HP() ? 'Aplikasi Android: 🟢 terpasang' : 'Ekstensi: ' + (EXT ? '🟢 terpasang (v' + esc(EXT) + ')' : '🔴 belum terpasang di Chrome ini')}${b.ext ? ' · Bot ' + (b.ext.aktif ? '<b>AKTIF</b>' : 'nonaktif') + ' (' + esc(b.ext.anggota || 0) + ' anggota dikenali)' : ''}</p>
      ${EXT ? `<div class="row wrapx" style="gap:8px"><button class="btn sm" data-act="bot-sambung">🔌 ${d.kunci_aktif ? 'Sambungkan ulang & aktifkan' : 'Sambungkan & aktifkan bot'}</button>${b.ext && b.ext.tersambung ? `<button class="btn sm ghost" data-act="bot-perbarui">🔄 Perbarui data anggota</button><button class="btn sm ghost" data-act="bot-onoff">${b.ext.aktif ? '⏸ Matikan bot' : '▶ Nyalakan bot'}</button>` : ''}${d.kunci_aktif ? '<button class="btn sm danger" data-act="bot-cabut">Cabut kunci</button>' : ''}</div>`
        : `<p class="small muted">Pakai salah satu: <b>aplikasi Android “SSO WA Agen”</b> (tanpa laptop, bot jalan 24 jam dari HP) <a class="btn sm" href="${esc(URL_APK)}">⬇ Unduh .apk</a>, atau ekstensi Chrome “SSO WA Pengirim” di laptop yang membuka WhatsApp Web. Lalu buka halaman ini dari aplikasi/Chrome tersebut.</p>`}
      <p class="tiny muted">${AGEN_HP() ? 'Cara kerja (HP): bot membaca notifikasi WhatsApp yang masuk dan membalas lewat tombol Balas di notifikasi, hanya untuk chat pribadi anggota tentang urusan SSO. Chat yang sedang kamu buka atau dibisukan tidak memicu bot. ' : ''}Ekstensi laptop: biarkan Chrome & tab WhatsApp Web terbuka di laptop. Bot memeriksa chat belum dibaca tiap 10 detik, hanya membuka chat pribadi anggota yang pratinjaunya berhubungan dengan SSO, lalu menjawab dari data di atas. Bot berhenti sementara bila kamu sedang memakai WhatsApp Web atau baru membalas chat itu (≤30 menit). Isi pertanyaan dikirim ke server SSO & penyedia AI untuk diproses; riwayat disimpan 60 hari.</p>
    </div>`;
  }
  return `<div class="row between"><div><h2>🤖 Bot balas otomatis WhatsApp</h2><p class="small muted">Menjawab pertanyaan anggota dari data SSO · pertanyaan di luar data diteruskan ke kamu</p></div><button class="iconbtn" data-act="tutup" aria-label="Tutup">✕</button></div>
    <div class="row wrapx" style="gap:6px">${tabs.map(([k, t]) => `<button class="chip" data-act="bot-tab" data-id="${k}" aria-selected="${tab === k}">${t}</button>`).join('')}</div>${isi}`;
}
function gambarBot() { const m = $('#modal'); if (!m || m.hidden || !S.bot) return; const d = m.querySelector('[role=dialog]'); if (d && d.querySelector('[data-act=bot-tab]')) d.innerHTML = htmlBot(); }
async function muatBot() { const [d, i] = await Promise.all([api.botSetelan(), api.botPengetahuan()]); S.bot.data = d; S.bot.ilmu = i; }
function cekExtBot() { if (EXT) window.postMessage({ type: 'SSO_WA_BOT_CEK' }, location.origin); }
window.addEventListener('message', (e) => {
  if (e.source !== window || e.origin !== location.origin || !e.data || !e.data.dariEkstensi || e.data.type !== 'SSO_WA_BOT_HASIL' || !S.bot) return;
  if (e.data.ok) S.bot.ext = { aktif: !!e.data.aktif, tersambung: e.data.tersambung !== false, anggota: e.data.anggota || 0 };
  gambarBot();
});
function kirimKeExt(data) { window.postMessage({ type: 'SSO_WA_BOT_SETEL', data }, location.origin); setTimeout(cekExtBot, 600); }
const direktoriBot = () => S.list.map((p) => ({ nama: p.nama_lengkap, no: p.no_wa || '' }));
Object.assign(AKSI, {
  'bot-buka': async () => {
    S.bot = { tab: 'ilmu', data: null, ilmu: [], edit: null, uji: null, ext: null };
    modal('<p class="small muted">Memuat bot…</p><span data-act="bot-tab" hidden></span>'); $('#modal').classList.add('lebar');
    try { await muatBot(); } catch (e) { toast(e.message); }
    gambarBot(); cekExtBot();
  },
  'bot-tab': (el) => { S.bot.tab = el.dataset.id; S.bot.edit = null; gambarBot(); if (el.dataset.id === 'setel') cekExtBot(); },
  'bot-tambah': () => { S.bot.edit = { aktif: true }; gambarBot(); $('#bkT').focus(); },
  'bot-templat': (el) => { const [t, i] = TEMPLAT_ILMU[Number(el.dataset.id)]; S.bot.edit = { topik: t, isi: i, aktif: true }; gambarBot(); $('#bkI').focus(); },
  'bot-ubah': (el) => { S.bot.edit = Object.assign({}, S.bot.ilmu.find((x) => String(x.id) === el.dataset.id)); gambarBot(); },
  'bot-batal': () => { S.bot.edit = null; gambarBot(); },
  'bot-hapus': async (el) => { const x = S.bot.ilmu.find((y) => String(y.id) === el.dataset.id); if (!x || !confirm('Hapus topik “' + x.topik + '”?')) return; try { await api.botHapusPengetahuan(x.id); await muatBot(); gambarBot(); toast('Topik dihapus.'); } catch (e) { toast(e.message); } },
  'bot-uji': async () => {
    const t = ($('#bujiT') || {}).value || ''; if (t.trim().length < 2) return toast('Tulis pertanyaannya dulu.');
    S.bot.uji = { tanya: t, memuat: true }; gambarBot();
    try { const r = await api.botUji(t); S.bot.uji = { tanya: t, tindakan: r.tindakan || 'teruskan', teks: r.teks || (r.pesan || ''), mode: r.mode }; }
    catch (e) { S.bot.uji = { tanya: t, tindakan: 'teruskan', teks: e.message }; }
    gambarBot(); const i = $('#bujiT'); if (i) i.value = '';
  },
  'bot-selesai': async (el) => { try { await api.botTandai(Number(el.dataset.id)); const x = (S.bot.data.log || []).find((y) => String(y.id) === el.dataset.id); if (x) x.status = 'selesai'; gambarBot(); } catch (e) { toast(e.message); } },
  'bot-sambung': async (el) => {
    if (S.bot.data && S.bot.data.kunci_aktif && !confirm('Membuat kunci baru akan memutus ekstensi lain yang memakai kunci lama. Lanjutkan?')) return;
    sibuk(el, true, 'Menyambungkan…');
    try { const k = await api.botBuatKunci(); const cfg = api.botKonfig();
      kirimKeExt({ kunci: k.kunci, url: cfg.url, anon: cfg.anon, direktori: direktoriBot(), kataKunci: kataKunciBot(), setelan: S.bot.data && S.bot.data.setelan, aktif: true });
      await muatBot(); toast('Bot tersambung & aktif. Biarkan tab WhatsApp Web terbuka.'); konfeti(); }
    catch (e) { toast(e.message); }
    gambarBot();
  },
  'bot-perbarui': () => { kirimKeExt({ direktori: direktoriBot(), kataKunci: kataKunciBot(), setelan: S.bot.data && S.bot.data.setelan }); toast('Data anggota & kata kunci di ekstensi diperbarui.'); },
  'bot-onoff': () => { kirimKeExt({ aktif: !(S.bot.ext && S.bot.ext.aktif) }); },
  'bot-cabut': async () => { if (!confirm('Cabut kunci? Semua ekstensi yang tersambung berhenti membalas.')) return; try { await api.botCabutKunci(); kirimKeExt({ aktif: false }); await muatBot(); gambarBot(); toast('Kunci dicabut.'); } catch (e) { toast(e.message); } }
});
Object.assign(FORM, {
  async 'bot-ilmu'(f, btn) {
    const t = f.elements.topik.value.trim(), i = f.elements.isi.value.trim();
    if (t.length < 2) return salah(f, 'Isi topik.'); if (i.length < 2) return salah(f, 'Isi jawabannya.');
    if (/…/.test(i)) return salah(f, 'Masih ada titik-titik (…) di templat. Lengkapi dulu datanya.');
    sibuk(btn, true, 'Menyimpan…'); await api.botSimpanPengetahuan(S.bot.edit.id || null, t, i, f.elements.aktif.checked);
    S.bot.edit = null; await muatBot(); gambarBot(); toast('Topik tersimpan. Bot langsung memakainya.');
    if (S.bot.ext && S.bot.ext.tersambung) kirimKeExt({ kataKunci: kataKunciBot() });
  },
  async 'bot-setel'(f, btn) {
    const v = (n) => f.elements[n].value.trim();
    const d = { nama_bot: v('nama_bot'), tanda_tangan: v('tanda_tangan'), jam_mulai: v('jam_mulai'), jam_selesai: v('jam_selesai'), pesan_teruskan: v('pesan_teruskan'), hanya_anggota: f.elements.hanya_anggota.checked };
    sibuk(btn, true, 'Menyimpan…'); await api.botSimpanSetelan(d); await muatBot(); gambarBot(); toast('Setelan bot tersimpan.');
    if (S.bot.ext && S.bot.ext.tersambung) kirimKeExt({ setelan: S.bot.data.setelan });
  }
});

/* =====================================================================
   MULAI
   ===================================================================== */
(async () => {
  if (api.demo) $('#demo').hidden = false;
  try { S.ayat = await api.ayat(); } catch (e) { S.ayat = []; }
  try { const a = await api.adminSesi(); if (a) S.admin = a; } catch (e) { /* belum login */ }
  render();
})();
}
