// Service worker: menjalankan antrean kirim di tab WhatsApp Web.
// Alur per orang: buka web.whatsapp.com/send?phone=..&text=.. → tunggu termuat →
// minta wa.js menekan Kirim → catat hasil → jeda acak → orang berikutnya.
const WA = 'https://web.whatsapp.com/';
const MAKS_ANTREAN = 300;
const BATAS_HARIAN = 250;
let S = { berjalan: false, berhenti: false, i: 0, total: 0, hasil: [], label: '', tabAsal: null, waTab: null, mulai: null, selesai: null, pesan: '' };

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const acak = (a, b) => a + Math.random() * (b - a);
const hariIni = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
async function simpan() { try { await chrome.storage.local.set({ keadaan: { ...S, hasil: S.hasil.slice(-300) } }); } catch (e) { /* abaikan */ } }
function lencana() {
  chrome.action.setBadgeBackgroundColor({ color: S.berjalan ? '#F08A4B' : '#0F5C4D' });
  chrome.action.setBadgeText({ text: S.berjalan ? String(S.i) + '/' + S.total : '' });
}
function lapor(ekstra = {}) {
  const m = { jenis: 'progres', berjalan: S.berjalan, i: S.i, total: S.total, hasil: S.hasil.slice(-1)[0] || null, label: S.label, ...ekstra };
  if (S.tabAsal != null) chrome.tabs.sendMessage(S.tabAsal, m).catch(() => {});
  chrome.runtime.sendMessage(m).catch(() => {}); // ke popup bila terbuka
  lencana(); simpan();
}
// Service worker MV3 bisa "tidur" bila diam >30 detik; panggilan API berkala menjaganya tetap aktif selama mengirim.
let jaga = null;
function jagaHidup(on) { clearInterval(jaga); if (on) jaga = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000); }

function tungguTermuat(tabId, batas = 60000) {
  return new Promise((res) => {
    let beres = false;
    const t = setTimeout(() => { if (!beres) { beres = true; chrome.tabs.onUpdated.removeListener(f); res(false); } }, batas);
    function f(id, info) { if (id === tabId && info.status === 'complete' && !beres) { beres = true; clearTimeout(t); chrome.tabs.onUpdated.removeListener(f); res(true); } }
    chrome.tabs.onUpdated.addListener(f);
  });
}
async function tabWa() {
  if (S.waTab != null) { try { const t = await chrome.tabs.get(S.waTab); if (t && t.url && t.url.startsWith(WA)) return t.id; } catch (e) { /* tab ditutup */ } }
  const ada = await chrome.tabs.query({ url: WA + '*' });
  if (ada.length) { S.waTab = ada[0].id; return S.waTab; }
  const t = await chrome.tabs.create({ url: WA, active: false }); S.waTab = t.id; await tungguTermuat(t.id); return t.id;
}
async function mintaKirim(tabId) {
  // wa.js mungkin belum siap tepat setelah halaman termuat → coba beberapa kali
  for (let k = 0; k < 15; k++) {
    try { const r = await chrome.tabs.sendMessage(tabId, { jenis: 'kirim' }); if (r) return r; } catch (e) { /* belum siap */ }
    await tidur(1000);
  }
  return { ok: false, alasan: 'WhatsApp Web tidak merespons' };
}
async function jalankan(antrean, jeda) {
  S.berjalan = true; S.berhenti = false; S.i = 0; S.total = antrean.length; S.hasil = []; S.mulai = Date.now(); S.selesai = null; S.pesan = '';
  jagaHidup(true); lapor();
  try {
    const tab = await tabWa();
    for (const it of antrean) {
      if (S.berhenti) break;
      S.pesan = 'Membuka chat ' + it.nama + '…'; lapor({ sedang: it.nama });
      await chrome.tabs.update(tab, { url: WA + 'send?phone=' + it.no + '&text=' + encodeURIComponent(it.teks) });
      await tungguTermuat(tab);
      const r = await mintaKirim(tab);
      S.i++; S.hasil.push({ nama: it.nama, no: it.no, ok: !!r.ok, alasan: r.ok ? '' : (r.alasan || 'gagal') });
      if (r.ok) { const k = await chrome.storage.local.get('harian'); const h = k.harian && k.harian.tgl === hariIni() ? k.harian : { tgl: hariIni(), n: 0 }; h.n++; await chrome.storage.local.set({ harian: h }); }
      lapor();
      if (!r.ok && r.alasan === 'belum_login') { S.pesan = 'WhatsApp Web belum login. Scan QR dulu, lalu kirim ulang.'; break; }
      if (S.i < S.total && !S.berhenti) { const ms = acak(jeda[0], jeda[1]) * 1000; S.pesan = 'Jeda ' + Math.round(ms / 1000) + ' detik (supaya aman)…'; lapor(); const akhir = Date.now() + ms; while (Date.now() < akhir && !S.berhenti) await tidur(500); }
    }
  } catch (e) { S.pesan = 'Terhenti: ' + (e && e.message ? e.message : e); }
  S.berjalan = false; S.selesai = Date.now(); jagaHidup(false);
  const ok = S.hasil.filter((h) => h.ok).length;
  if (!S.pesan.startsWith('WhatsApp Web belum') && !S.pesan.startsWith('Terhenti')) S.pesan = (S.berhenti ? 'Dihentikan. ' : 'Selesai! ') + ok + ' dari ' + S.total + ' pesan terkirim.';
  lapor({ selesai: true, sukses: ok });
}

chrome.runtime.onMessage.addListener((m, pengirim, balas) => {
  if (!m || typeof m !== 'object') return;
  if (m.jenis === 'status') { balas({ ok: true, ...S, hasil: S.hasil.slice(-50) }); return; }
  if (m.jenis === 'berhenti') { S.berhenti = true; S.pesan = 'Menghentikan…'; lapor(); balas({ ok: true }); return; }
  if (m.jenis === 'mulai') {
    (async () => {
      if (S.berjalan) return balas({ ok: false, pesan: 'Masih ada pengiriman yang berjalan. Tunggu selesai atau hentikan dulu.' });
      const a = Array.isArray(m.antrean) ? m.antrean : [];
      const bersih = a.filter((x) => x && /^62\d{8,13}$/.test(String(x.no)) && typeof x.teks === 'string' && x.teks.trim().length >= 2 && x.teks.length <= 3000)
        .map((x) => ({ no: String(x.no), teks: x.teks, nama: String(x.nama || x.no).slice(0, 100) }));
      if (!bersih.length) return balas({ ok: false, pesan: 'Tidak ada penerima yang valid.' });
      if (bersih.length > MAKS_ANTREAN) return balas({ ok: false, pesan: 'Maksimal ' + MAKS_ANTREAN + ' penerima sekali kirim.' });
      const k = await chrome.storage.local.get('harian'); const sudah = k.harian && k.harian.tgl === hariIni() ? k.harian.n : 0;
      if (sudah + bersih.length > BATAS_HARIAN) return balas({ ok: false, pesan: 'Batas aman harian ' + BATAS_HARIAN + ' pesan (hari ini sudah ' + sudah + '). Lanjutkan besok supaya nomormu tidak diblokir.' });
      const j = Array.isArray(m.jeda) ? m.jeda.map(Number) : [10, 25];
      const jeda = [Math.max(8, Math.min(j[0] || 10, 120)), Math.max(10, Math.min(j[1] || 25, 180))]; if (jeda[1] < jeda[0]) jeda[1] = jeda[0] + 5;
      S.tabAsal = pengirim && pengirim.tab ? pengirim.tab.id : null; S.label = String(m.label || '').slice(0, 120);
      balas({ ok: true, total: bersih.length });
      jalankan(bersih, jeda);
    })();
    return true;
  }
});
chrome.runtime.onInstalled.addListener(() => { chrome.action.setBadgeText({ text: '' }); });
