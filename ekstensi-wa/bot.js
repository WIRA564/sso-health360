// Mode BOT di web.whatsapp.com: membalas otomatis pertanyaan anggota SSO.
// Pengaman:
//  • hanya chat pribadi dari anggota terdaftar (nama/nomor cocok dengan data SSO), bukan grup;
//  • chat yang pratinjaunya tidak berhubungan dengan SSO tidak dibuka (tetap "belum dibaca");
//  • berhenti sementara bila kamu sedang memakai WhatsApp Web, bila ada draf, atau bila
//    kamu (manusia) membalas di chat itu dalam 30 menit terakhir;
//  • hanya pada jam aktif, dan tidak berjalan saat pengiriman massal.
(() => {
  if (window.top !== window) return;
  const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
  let sibuk = false, interaksi = 0;
  ['keydown', 'mousedown', 'touchstart'].forEach((ev) => document.addEventListener(ev, (e) => { if (e.isTrusted) interaksi = Date.now(); }, true));

  const KATA_UMUM = ['sso', 'pmkp', 'kapan', 'dimana', 'di mana', 'jam', 'bawa', 'lokasi', 'tempat', 'jadwal', 'kumpul', 'biaya', 'iuran', 'bayar', 'daftar', 'link', 'maps', 'pin', 'website', 'web', 'login', 'vote', 'acara', 'kegiatan', 'olahraga', 'info', 'pengumuman', 'berangkat', 'izin', 'telat', 'hadir', 'absen', 'hasil', 'tensi', 'cek kesehatan', 'skrining'];
  const norm = (t) => String(t || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  const angka = (t) => String(t || '').replace(/\D/g, '');

  async function catat(teks, ekstra = {}) {
    const { botLog = [] } = await chrome.storage.local.get('botLog');
    botLog.push({ w: Date.now(), teks, ...ekstra }); await chrome.storage.local.set({ botLog: botLog.slice(-60), botStatus: { w: Date.now(), teks } });
  }
  async function status(teks) { await chrome.storage.local.set({ botStatus: { w: Date.now(), teks } }); }

  function cocokAnggota(judul, dir) {
    const d = angka(judul);
    if (d.length >= 9) { const n = d.startsWith('0') ? '62' + d.slice(1) : d; return dir.find((x) => x.no === n) || null; }
    const j = norm(judul); if (!j) return null;
    const jt = j.split(' ');
    return dir.find((x) => { const n = norm(x.nama); if (n === j) return true; const nt = n.split(' '); const sama = jt.filter((w) => w.length > 2 && nt.includes(w)).length; return sama >= 2 || (jt.length === 1 && nt[0] === jt[0] && dir.filter((y) => norm(y.nama).split(' ')[0] === jt[0]).length === 1); }) || null;
  }
  function relevan(pratinjau, kunci) {
    const p = ' ' + norm(pratinjau) + ' ';
    if (/\?/.test(pratinjau)) return true;
    return KATA_UMUM.concat(kunci || []).some((k) => k && p.includes(' ' + norm(k)));
  }
  function dalamJam(st) {
    if (!st || !st.jam_mulai) return true;
    const n = new Date(), m = n.getHours() * 60 + n.getMinutes();
    const [a1, a2] = st.jam_mulai.split(':').map(Number), [b1, b2] = (st.jam_selesai || '23:59').split(':').map(Number);
    const A = a1 * 60 + a2, B = b1 * 60 + b2; return A <= B ? m >= A && m <= B : m >= A || m <= B;
  }
  const barisChat = () => Array.from(document.querySelectorAll('#pane-side [role="listitem"], #pane-side [role="row"]'));
  function infoBaris(row) {
    const belum = row.querySelector('[aria-label*="unread" i], [aria-label*="belum dibaca" i]');
    const judulEl = row.querySelector('span[title]'); const judul = judulEl ? judulEl.getAttribute('title') : '';
    const sp = Array.from(row.querySelectorAll('span[title]')).map((s) => s.getAttribute('title')).filter((t) => t && t !== judul);
    const grup = !!row.querySelector('[data-icon*="group" i], [data-icon="default-group"]');
    return { belum: !!belum, judul, pratinjau: sp[sp.length - 1] || '', grup };
  }
  function bukaBaris(row) {
    const t = row.querySelector('[role="gridcell"], div[tabindex]') || row;
    ['mousedown', 'mouseup', 'click'].forEach((ty) => t.dispatchEvent(new MouseEvent(ty, { bubbles: true, cancelable: true, view: window })));
  }
  function judulAktif() { const h = document.querySelector('#main header span[title], #main header [title]'); return h ? (h.getAttribute('title') || h.textContent || '') : ''; }
  function bacaPesan() {
    const el = Array.from(document.querySelectorAll('#main [data-id]')).filter((e) => /^(true|false)_/.test(e.getAttribute('data-id') || ''));
    return el.slice(-14).map((e) => {
      const id = e.getAttribute('data-id'); const teksEl = e.querySelector('span.selectable-text') || e.querySelector('.copyable-text');
      const preEl = e.querySelector('[data-pre-plain-text]'); const pre = preEl ? preEl.getAttribute('data-pre-plain-text') : '';
      return { id, dari: id.startsWith('true_') ? 'kita' : 'mereka', teks: teksEl ? (teksEl.innerText || '').trim() : '', pre: pre || '', grup: /@g\.us/.test(id), no: (id.match(/^false_(\d+)@c\.us/) || [])[1] || '' };
    }).filter((m) => m.teks);
  }
  function baruSaja(pre, menit = 30) {
    const m = String(pre).match(/\[(\d{1,2})[.:](\d{2})(?:\s?([AaPp][Mm]))?,\s*([\d/.-]+)\]/); if (!m) return false;
    let h = Number(m[1]); const mi = Number(m[2]); if (m[3]) { const pm = /p/i.test(m[3]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
    const n = new Date(), d = n.getDate(), mo = n.getMonth() + 1, y = n.getFullYear();
    const tg = m[4].split(/[/.-]/).map(Number); const hariIni = (tg[0] === d && tg[1] === mo) || (tg[0] === mo && tg[1] === d);
    if (!hariIni || (tg[2] && tg[2] % 100 !== y % 100)) return false;
    return Math.abs(n.getHours() * 60 + n.getMinutes() - (h * 60 + mi)) <= menit;
  }
  const kotak = () => document.querySelector('#main div[contenteditable="true"][data-tab="10"]') || document.querySelector('#main footer div[contenteditable="true"]');
  function tombolKirim() {
    const ik = document.querySelector('#main footer [data-icon="send"], #main footer [data-icon="wds-ic-send-filled"], #main [data-icon="wds-ic-send-filled"], #main span[data-icon="send"]');
    if (ik) return ik.closest('button, [role="button"]') || ik;
    return document.querySelector('#main footer button[aria-label="Send"], #main footer button[aria-label="Kirim"]');
  }
  async function ketikKirim(teks) {
    const b = kotak(); if (!b) return false;
    b.focus(); const dt = new DataTransfer(); dt.setData('text/plain', teks);
    b.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    await tidur(500);
    if (!(b.innerText || '').trim()) { document.execCommand('insertText', false, teks); await tidur(400); }
    for (let k = 0; k < 6 && !tombolKirim(); k++) await tidur(300);
    const t = tombolKirim(); if (!t) return false;
    await tidur(500 + Math.random() * 700); t.click();
    for (let k = 0; k < 12; k++) { await tidur(400); const bb = kotak(); if (!bb || !(bb.innerText || '').trim()) return true; }
    return false;
  }

  async function siklus() {
    if (sibuk) return; sibuk = true;
    try {
      const { bot, keadaan, botSelesai = [], blastTeks = {} } = await chrome.storage.local.get(['bot', 'keadaan', 'botSelesai', 'blastTeks']);
      if (!bot || !bot.aktif || !bot.kunci) return;
      if (keadaan && keadaan.berjalan) return status('Jeda: pengiriman massal sedang berjalan.');
      if (location.pathname.startsWith('/send')) return;
      if (!document.querySelector('#pane-side')) return status('Menunggu WhatsApp Web login…');
      if (!dalamJam(bot.setelan)) return status('Di luar jam aktif bot (' + (bot.setelan.jam_mulai || '').slice(0, 5) + '–' + (bot.setelan.jam_selesai || '').slice(0, 5) + ').');
      if (Date.now() - interaksi < 120000) return status('Jeda: kamu sedang memakai WhatsApp Web.');
      const dir = bot.direktori || [];
      for (const row of barisChat()) {
        const r = infoBaris(row); if (!r.belum || r.grup || !r.judul) continue;
        const ang = cocokAnggota(r.judul, dir);
        if (!ang && bot.setelan && bot.setelan.hanya_anggota !== false) continue;
        if (!relevan(r.pratinjau, bot.kataKunci)) continue;
        await status('Membaca pesan dari ' + r.judul + '…');
        bukaBaris(row);
        for (let k = 0; k < 20 && judulAktif() !== r.judul; k++) await tidur(250);
        await tidur(900);
        const ps = bacaPesan(); if (!ps.length) continue;
        if (ps.some((p) => p.grup)) { await catat('Lewati grup ' + r.judul); continue; }
        const iKita = ps.map((p) => p.dari).lastIndexOf('kita');
        const baru = ps.slice(iKita + 1).filter((p) => p.dari === 'mereka'); if (!baru.length) continue;
        const idAkhir = baru[baru.length - 1].id; if (botSelesai.includes(idAkhir)) continue;
        const kitaAkhir = iKita >= 0 ? ps[iKita] : null;
        const tt = (bot.setelan && bot.setelan.tanda_tangan) || '🤖';
        const dariBot = kitaAkhir && (kitaAkhir.teks.includes(tt.slice(0, 18)) || kitaAkhir.teks.includes('🤖'));
        const dariBlast = kitaAkhir && Object.values(blastTeks).some((t) => t && kitaAkhir.teks.slice(0, 40) === t.slice(0, 40));
        if (kitaAkhir && !dariBot && !dariBlast && baruSaja(kitaAkhir.pre, 30)) { await catat('Diambil alih manusia: ' + r.judul + ' (kamu membalas <30 menit lalu)'); botSelesai.push(idAkhir); await chrome.storage.local.set({ botSelesai: botSelesai.slice(-500) }); continue; }
        const b = kotak(); if (b && (b.innerText || '').trim()) { await catat('Lewati ' + r.judul + ': ada draf pesan.'); continue; }
        const no = baru[baru.length - 1].no || (ang ? ang.no : '');
        const res = await chrome.runtime.sendMessage({ jenis: 'bot-tanya', no, nama: r.judul, anggota: !!ang, riwayat: ps.map((p) => ({ dari: p.dari, teks: p.teks })) });
        botSelesai.push(idAkhir); await chrome.storage.local.set({ botSelesai: botSelesai.slice(-500) });
        if (!res || res.status !== 'ok') { await catat('Gagal bertanya ke server: ' + ((res && (res.pesan || res.status)) || 'tidak ada jawaban')); if (res && res.status === 'kunci') { bot.aktif = false; await chrome.storage.local.set({ bot }); } continue; }
        if (res.setelan) { bot.setelan = res.setelan; await chrome.storage.local.set({ bot }); }
        if (res.tindakan === 'abaikan' || !res.teks) { await catat('Diabaikan (bukan urusan SSO): ' + r.judul); continue; }
        if (Date.now() - interaksi < 5000) { await catat('Batal membalas ' + r.judul + ': kamu sedang mengetik.'); continue; }
        const ok = await ketikKirim(res.teks);
        await catat((ok ? (res.tindakan === 'jawab' ? '✓ Menjawab ' : '↪ Diteruskan ke panitia: ') : '✕ Gagal membalas ') + r.judul, { tanya: baru.map((p) => p.teks).join(' / ').slice(0, 200), jawab: res.teks.slice(0, 300) });
        await tidur(3000 + Math.random() * 4000);
        break; // satu chat per siklus agar tidak "menyerbu"
      }
      await status('Siaga: memantau pesan masuk dari anggota.');
    } catch (e) { await status('Galat bot: ' + (e && e.message ? e.message : e)); }
    finally { sibuk = false; }
  }
  setInterval(siklus, 10000); setTimeout(siklus, 4000);
})();
