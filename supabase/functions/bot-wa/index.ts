// =====================================================================
// SSO Health360 — Edge Function "bot-wa" (otak bot balas otomatis WhatsApp)
// Dipanggil oleh ekstensi "SSO WA Pengirim" (dengan kunci bot) atau oleh
// web petugas untuk uji coba (dengan JWT petugas).
// Menjawab HANYA dari data SSO: pengumuman aktif, jadwal kegiatan, vote
// yang dibuka, dan basis pengetahuan (topik apa pun yang diisi petugas).
// Tidak pernah memakai data kesehatan/PIN/nomor anggota lain.
// Keluaran: { tindakan: "jawab" | "teruskan" | "abaikan", teks }
// AI: GEMINI_API_KEY / OPENAI_API_KEY / ANTHROPIC_API_KEY (lihat "asisten").
// Tanpa kunci AI: pencocokan kata kunci sederhana ke basis pengetahuan.
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const BATAS_PER_NOMOR = 30; // balasan otomatis per nomor per hari
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
async function sha256hex(t: string) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, '0')).join(''); }
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const tgl = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return HARI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] + ', ' + d + ' ' + BULAN[m - 1] + ' ' + y; };
const sekarangWIB = () => new Date(Date.now() + 7 * 3600e3);
const jam = (t?: string | null) => (t ? t.slice(0, 5).replace(':', '.') : '');

type Pesan = { dari: 'mereka' | 'kita'; teks: string };

async function panggilAI(sistem: string, pengguna: string): Promise<string | null> {
  const g = Deno.env.get('GEMINI_API_KEY'), o = Deno.env.get('OPENAI_API_KEY'), a = Deno.env.get('ANTHROPIC_API_KEY');
  const pl = (Deno.env.get('AI_PROVIDER') || '').toLowerCase(), mdl = Deno.env.get('AI_MODEL') || '';
  const pv = pl === 'openai' && o ? 'openai' : pl === 'anthropic' && a ? 'anthropic' : pl === 'gemini' && g ? 'gemini' : g ? 'gemini' : o ? 'openai' : a ? 'anthropic' : null;
  if (!pv) return null;
  if (pv === 'gemini') {
    for (const m of [mdl, 'gemini-flash-latest', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-2.5-flash'].filter((x, i, arr) => x && arr.indexOf(x) === i)) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': g! },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: sistem }] }, contents: [{ role: 'user', parts: [{ text: pengguna }] }], generationConfig: { maxOutputTokens: 800, temperature: 0.4, responseMimeType: 'application/json' } }),
      });
      if (r.status === 404) continue;
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error('Gemini ' + r.status + ': ' + JSON.stringify(j).slice(0, 200));
      return (j.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || '').join('');
    }
    throw new Error('model Gemini tidak tersedia');
  }
  if (pv === 'openai') {
    for (const m of [mdl, 'gpt-5-mini', 'gpt-4.1-mini', 'gpt-4o-mini'].filter((x, i, arr) => x && arr.indexOf(x) === i)) {
      const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + o },
        body: JSON.stringify({ model: m, max_completion_tokens: 1000, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: sistem }, { role: 'user', content: pengguna }] }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 404 || j?.error?.code === 'model_not_found') continue;
      if (!r.ok) throw new Error('OpenAI ' + r.status + ': ' + JSON.stringify(j).slice(0, 200));
      return j.choices?.[0]?.message?.content || '';
    }
    throw new Error('model OpenAI tidak tersedia');
  }
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': a!, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: mdl || 'claude-haiku-5-5', max_tokens: 800, system: sistem, messages: [{ role: 'user', content: pengguna }] }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Anthropic ' + r.status);
  return (j.content || []).map((c: { text?: string }) => c.text || '').join('');
}
function bacaJson(t: string): { tindakan?: string; teks?: string } | null {
  const m = t.match(/\{[\s\S]*\}/); if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}
// Tanpa AI: cocokkan kata kunci ke topik pengetahuan / pengumuman.
const STOP = new Set('yang dan di ke dari ini itu apa apakah ya kak bang kok sih dong aja ada untuk dengan atau juga nya mau bisa tidak gak ga nggak sudah udah lagi saya aku kamu kita kami min admin halo hai'.split(' '));
const kata = (t: string) => t.toLowerCase().replace(/[^a-z0-9à-ÿ\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
function cocokLokal(tanya: string, dok: { judul: string; isi: string }[]) {
  const q = new Set(kata(tanya)); if (!q.size) return null;
  let best: { judul: string; isi: string; skor: number } | null = null;
  for (const d of dok) { const k = new Set(kata(d.judul + ' ' + d.judul + ' ' + d.isi)); let s = 0; q.forEach((w) => { if (k.has(w)) s += kata(d.judul).includes(w) ? 2 : 1; }); if (!best || s > best.skor) best = { ...d, skor: s }; }
  return best && best.skor >= 2 ? best : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json({ status: 'error' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });

    // --- otorisasi: kunci bot (ekstensi) atau JWT petugas (uji coba) ---
    let uji = false;
    if (typeof body.kunci === 'string' && body.kunci.startsWith('ssobot_')) {
      const { data: k } = await sb.from('bot_kunci').select('id').eq('hash', await sha256hex(body.kunci)).eq('aktif', true).maybeSingle();
      if (!k) return json({ status: 'kunci', pesan: 'Kunci bot tidak berlaku. Sambungkan ulang dari web petugas.' }, 401);
      await sb.from('bot_kunci').update({ dipakai: new Date().toISOString() }).eq('id', k.id);
    } else {
      const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const { data: u } = await sb.auth.getUser(jwt);
      if (!u || !u.user) return json({ status: 'akses' }, 401);
      const { data: pt } = await sb.from('petugas').select('peran').eq('user_id', u.user.id).maybeSingle();
      if (!pt || !['admin', 'petugas'].includes(pt.peran)) return json({ status: 'akses' }, 403);
      uji = true;
    }

    const { data: set } = await sb.from('bot_setelan').select('*').eq('id', 1).maybeSingle();
    const st = set || { nama_bot: 'Asisten SSO', tanda_tangan: '— 🤖 Asisten SSO (balasan otomatis)', jam_mulai: '06:00', jam_selesai: '22:00', hanya_anggota: true, pesan_teruskan: 'Pertanyaanmu sudah kuteruskan ke panitia ya 🙏' };
    if (body.aksi === 'setelan') return json({ status: 'ok', setelan: st });

    const riwayat: Pesan[] = (Array.isArray(body.riwayat) ? body.riwayat : []).slice(-12)
      .filter((x: Pesan) => x && typeof x.teks === 'string' && x.teks.trim())
      .map((x: Pesan) => ({ dari: x.dari === 'kita' ? 'kita' : 'mereka', teks: x.teks.slice(0, 1500) }));
    if (!riwayat.length || riwayat[riwayat.length - 1].dari !== 'mereka') return json({ status: 'ok', tindakan: 'abaikan', teks: '' });
    const tanya = riwayat.filter((x, i) => x.dari === 'mereka' && i >= riwayat.map((y) => y.dari).lastIndexOf('kita')).map((x) => x.teks).join('\n');

    // --- siapa penanya (hanya nama depan; tanpa data kesehatan) ---
    const no = typeof body.no === 'string' ? body.no.replace(/\D/g, '') : '';
    let nama = '';
    if (no) { const { data: p } = await sb.from('peserta').select('nama_lengkap').eq('no_wa', no).maybeSingle(); if (p) nama = p.nama_lengkap.split(/\s+/)[0]; }
    if (!uji && st.hanya_anggota && !nama && !body.anggota) return json({ status: 'ok', tindakan: 'abaikan', teks: '', alasan: 'bukan anggota terdaftar' });
    if (!uji && no) {
      const { count } = await sb.from('bot_log').select('id', { count: 'exact', head: true }).eq('no_wa', no).eq('status', 'dijawab').gt('waktu', new Date(Date.now() - 864e5).toISOString());
      if ((count || 0) >= BATAS_PER_NOMOR) return json({ status: 'ok', tindakan: 'abaikan', teks: '', alasan: 'batas harian' });
    }

    // --- pengetahuan dari database ---
    const hari = sekarangWIB().toISOString().slice(0, 10);
    const [{ data: info }, { data: keg }, { data: ilmu }, { data: pol }] = await Promise.all([
      sb.from('pengumuman').select('judul, jenis, tanggal, jam_mulai, jam_selesai, lokasi, maps_url, bawa, isi, peringatan, kontak').eq('aktif', true).or('tanggal.is.null,tanggal.gte.' + new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)).order('tanggal', { ascending: true, nullsFirst: false }).limit(10),
      sb.from('kegiatan').select('tanggal, nama').order('tanggal').limit(60),
      sb.from('pengetahuan').select('topik, isi').eq('aktif', true).order('diubah', { ascending: false }).limit(60),
      sb.from('polling').select('bulan, buka').eq('buka', true).limit(1),
    ]);
    const dok: { judul: string; isi: string }[] = [];
    (info || []).forEach((x) => dok.push({ judul: 'PENGUMUMAN: ' + x.judul, isi: [x.tanggal ? 'Tanggal: ' + tgl(x.tanggal) : '', x.jam_mulai ? 'Jam: ' + jam(x.jam_mulai) + (x.jam_selesai ? '–' + jam(x.jam_selesai) : '') + ' WIB' : '', x.lokasi ? 'Lokasi: ' + x.lokasi : '', x.maps_url ? 'Link Maps: ' + x.maps_url : '', x.bawa && x.bawa.length ? 'Yang perlu dibawa: ' + x.bawa.join(', ') : '', x.peringatan ? 'Peringatan: ' + x.peringatan : '', x.isi ? 'Info: ' + x.isi : '', x.kontak ? 'Narahubung: ' + x.kontak : ''].filter(Boolean).join('\n') }));
    (ilmu || []).forEach((x) => dok.push({ judul: x.topik, isi: x.isi }));
    const lalu = (keg || []).filter((k) => k.tanggal < hari), datang = (keg || []).filter((k) => k.tanggal >= hari);
    dok.push({ judul: 'JADWAL KEGIATAN SSO', isi: 'Sudah berlangsung: ' + (lalu.length ? lalu.map((k, i) => 'SSO ' + (i + 1) + ' ' + k.nama + ' (' + tgl(k.tanggal) + ')').join('; ') : '-') + '\nAkan datang: ' + (datang.length ? datang.map((k) => k.nama + ' (' + tgl(k.tanggal) + ')').join('; ') : 'belum dijadwalkan') + (pol && pol.length ? '\nVote jadwal sedang dibuka di website (tombol oranye "Vote jadwal" di Beranda).' : '') });
    dok.push({ judul: 'WEBSITE SSO HEALTH360', isi: 'Website: https://wira564.github.io/sso-health360/ . Login pakai kode peserta + PIN 6 angka (lupa PIN → minta petugas atur ulang). Menu: Beranda (hasil cek, dokumentasi, pemberitahuan/lonceng), Perjalanan (grafik), Kehadiran, Edukasi, Profil (ganti PIN, email PDF hasil, nomor WA, tanggal lahir, foto).' });

    const tandaTangan = st.tanda_tangan ? '\n\n' + st.tanda_tangan : '';
    const sistem = `Kamu "${st.nama_bot}", bot balasan otomatis WhatsApp milik panitia SSO (Sukacita Olahraga) PMKP UNDIP, persekutuan mahasiswa Kristen. Tugasmu menjawab pertanyaan anggota HANYA berdasarkan DATA di bawah. Hari ini ${tgl(hari)}, jam ${sekarangWIB().toISOString().slice(11, 16)} WIB.
Aturan:
- Pilih tindakan:
  "jawab"    → pertanyaan/permintaan info yang jawabannya ADA di DATA, atau ucapan terima kasih/salam singkat terkait topik yang sedang dibahas.
  "teruskan" → pertanyaan tentang SSO/PMKP/kegiatan tetapi jawabannya TIDAK ada di DATA, keluhan, izin tidak hadir, hal pribadi yang butuh panitia, atau kamu ragu.
  "abaikan"  → obrolan pribadi/di luar urusan SSO-PMKP (mis. ngajak main, tugas kuliah, curhat umum), stiker/emoji saja, atau pesan yang tidak perlu dibalas.
- Jangan mengarang. Jangan menyebut data yang tidak ada. Jangan memberi diagnosis/obat. Bila ada tanda darurat medis, sarankan hubungi 119/IGD dan teruskan.
- Gaya: bahasa Indonesia santai-sopan, hangat, ringkas (maks ±80 kata), format WhatsApp (*tebal* satu bintang, • untuk daftar), emoji secukupnya. ${nama ? 'Panggil penanya "' + nama + '".' : ''} Jangan menulis tanda tangan.
- Balas HANYA JSON: {"tindakan":"jawab|teruskan|abaikan","teks":"isi balasan (kosong bila abaikan/teruskan)"}

DATA:
${dok.map((d) => '### ' + d.judul + '\n' + d.isi).join('\n\n').slice(0, 14000)}`;
    const percakapan = riwayat.map((x) => (x.dari === 'kita' ? 'PANITIA/BOT: ' : 'ANGGOTA: ') + x.teks).join('\n');

    let hasil: { tindakan: string; teks: string; mode: string };
    let keluaran: string | null = null;
    try { keluaran = await panggilAI(sistem, 'Percakapan WhatsApp (terbaru di bawah):\n' + percakapan + '\n\nTentukan tindakan untuk pesan ANGGOTA terakhir.'); } catch (e) { console.error(e); }
    if (keluaran) {
      const j = bacaJson(keluaran) || {};
      const t = ['jawab', 'teruskan', 'abaikan'].includes(String(j.tindakan)) ? String(j.tindakan) : 'teruskan';
      hasil = { tindakan: t, teks: t === 'jawab' ? String(j.teks || '').trim().slice(0, 1500) : '', mode: 'ai' };
      if (t === 'jawab' && !hasil.teks) hasil.tindakan = 'teruskan';
    } else {
      // mode dasar tanpa AI
      const c = cocokLokal(tanya, dok);
      const relevan = /\b(sso|pmkp|kapan|dimana|di mana|jam|bawa|lokasi|tempat|jadwal|kumpul|biaya|iuran|daftar|link|maps|pin|website|login|vote)\b/i.test(tanya) || !!c;
      if (c) hasil = { tindakan: 'jawab', teks: (nama ? 'Halo ' + nama + '! ' : 'Halo! ') + 'Ini info yang kutemukan soal *' + c.judul.replace(/^PENGUMUMAN: /, '') + '*:\n' + c.isi.slice(0, 900), mode: 'dasar' };
      else hasil = { tindakan: relevan ? 'teruskan' : 'abaikan', teks: '', mode: 'dasar' };
    }
    if (hasil.tindakan === 'jawab') hasil.teks += tandaTangan;
    if (hasil.tindakan === 'teruskan') hasil.teks = st.pesan_teruskan + tandaTangan;

    if (hasil.tindakan !== 'abaikan' || uji) {
      await sb.from('bot_log').insert({ no_wa: no || null, nama: nama || (typeof body.nama === 'string' ? body.nama.slice(0, 80) : null), pertanyaan: tanya.slice(0, 1500), jawaban: hasil.teks.slice(0, 1600), status: uji ? 'uji' : hasil.tindakan === 'jawab' ? 'dijawab' : 'diteruskan' });
    }
    // bersihkan log lama (> 60 hari)
    if (Math.random() < 0.05) await sb.from('bot_log').delete().lt('waktu', new Date(Date.now() - 60 * 864e5).toISOString());
    return json({ status: 'ok', ...hasil, setelan: { jam_mulai: st.jam_mulai, jam_selesai: st.jam_selesai, hanya_anggota: st.hanya_anggota, tanda_tangan: st.tanda_tangan } });
  } catch (e) {
    console.error(e);
    return json({ status: 'error', pesan: 'Bot sedang bermasalah.' }, 500);
  }
});
