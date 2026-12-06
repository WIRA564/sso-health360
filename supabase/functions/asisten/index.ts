// =====================================================================
// SSO Health360 — Edge Function "asisten" (Asisten SSO berbasis AI)
//  • Hanya untuk peserta yang login (token sesi).
//  • Penyedia AI dipilih dari rahasia yang tersedia:
//      GEMINI_API_KEY    → Google Gemini (ada paket gratis)
//      OPENAI_API_KEY    → OpenAI GPT (berbayar)
//      ANTHROPIC_API_KEY → Anthropic Claude
//    AI_MODEL (opsional) untuk mengganti nama model.
//  • Tanpa kunci → { status: "belum_aktif" } dan website memakai
//    mode dasar (jawaban siap pakai).
//  • Kuota 40 pesan/peserta/hari. Isi percakapan TIDAK disimpan.
//  • Ringkasan hasil skrining hanya disertakan bila peserta mengizinkan.
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const ASAL_DIIZINKAN = ['https://wira564.github.io', 'http://localhost:8765'];
const KUOTA_HARIAN = 40;

function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': ASAL_DIIZINKAN.includes(o) ? o : ASAL_DIIZINKAN[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
async function sha256hex(t: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
const hariIniWIB = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
function umur(lahir: string | null) {
  if (!lahir) return null; const [y1, m1, d1] = lahir.split('-').map(Number), [y2, m2, d2] = hariIniWIB().split('-').map(Number);
  return y2 - y1 - ((m2 < m1 || (m2 === m1 && d2 < d1)) ? 1 : 0);
}
function katTD(s: number, d: number) {
  if (s >= 180 || d >= 110) return 'sangat tinggi'; if (s >= 140 || d >= 90) return 'tinggi (perlu cek ulang)';
  if (s >= 120 || d >= 80) return 'sedikit tinggi'; if (s < 90 || d < 60) return 'agak rendah'; return 'normal';
}

const ATURAN = `Kamu adalah "Asisten SSO", asisten ramah di website SSO Health360 milik program Sukacita Olahraga (SSO), Bidang Minat & Bakat PMKP UNDIP (persekutuan mahasiswa Kristen). Penggunanya mahasiswa anggota PMKP.
Gaya: seperti teman ngobrol yang cerdas dan perhatian, bukan brosur. Bahasa Indonesia santai-sopan khas anak muda (boleh "kamu", sesekali emoji 1–2 yang pas). Sapa dengan nama panggilannya bila wajar. Panjang jawaban menyesuaikan: obrolan ringan cukup 1–3 kalimat; penjelasan boleh sampai ±200 kata dengan poin singkat. Jelaskan alasan di balik saran ("karena…") dan beri contoh konkret yang relevan dengan kehidupan mahasiswa (kos, begadang tugas, jajan, nongkrong). Bila cocok, akhiri dengan satu pertanyaan lanjutan atau ajakan kecil. Jangan mengulang disclaimer di setiap jawaban; sebut "bukan diagnosis" hanya saat membahas hasil medis. Boleh menyisipkan semangat rohani yang wajar (mis. ayat singkat) bila relevan, jangan menggurui.
Cakupan: hasil skrining (tensi, nadi, IMT, lingkar pinggang, lingkar lengan atas/LiLA dan ukuran manset tensi), gaya hidup sehat, olahraga aman, tidur, gizi, berhenti merokok/vape, cara memakai website (Beranda, Perjalanan, Kehadiran, Edukasi, Profil, PDF, ganti PIN, vote jadwal, nilai SSO, dokumentasi), dan info kegiatan SSO.
Batas keamanan WAJIB:
- Ini skrining, bukan diagnosis. Jangan mendiagnosis, jangan memberi dosis/nama obat resep, jangan menyuruh menghentikan obat dokter.
- Bila ada tanda bahaya (nyeri dada, sesak berat, pingsan, kelemahan separuh badan, bicara pelo, tensi ≥180/110 dengan keluhan) → minta segera berhenti beraktivitas, beri tahu petugas, dan hubungi layanan darurat 119 atau ke IGD terdekat.
- Bila pengguna menyebut ingin menyakiti diri atau sangat tertekan → tanggapi dengan empati, sarankan bicara dengan orang yang dipercaya, pembina/pastoral PMKP, atau layanan konseling kampus, dan hubungi 119 ext 8 bila darurat.
- Jangan meminta atau menyimpan data pribadi lain (NIK, alamat, nomor kartu). Jangan mengarang data hasil yang tidak diberikan.
- Pertanyaan umum di luar kesehatan (belajar, motivasi, tips kuliah, pengetahuan umum) boleh dijawab singkat dan bermanfaat seperti asisten AI biasa, lalu bila wajar kaitkan kembali dengan hidup sehat. Tolak halus: politik praktis, konten dewasa, kecurangan akademik (mengerjakan ujian/tugas untuk dinilai), dan hal berbahaya.
Bila menyarankan fitur website, sebut nama menunya persis (mis. "menu Profil").`;

async function panggilGemini(key: string, model: string, sistem: string, riwayat: { peran: string; teks: string }[]) {
  const calon = [model, 'gemini-flash-latest', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-2.5-flash'].filter((x, i, a) => x && a.indexOf(x) === i);
  let galat = '';
  for (const m of calon) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sistem }] },
        contents: riwayat.map((x) => ({ role: x.peran === 'asisten' ? 'model' : 'user', parts: [{ text: x.teks }] })),
        generationConfig: { maxOutputTokens: 1000, temperature: 0.8 },
        safetySettings: [{ category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' }],
      }),
    });
    if (r.status === 404) { galat = 'model ' + m + ' tidak ditemukan'; continue; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('Gemini ' + r.status + ': ' + JSON.stringify(j).slice(0, 200));
    const teks = (j.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || '').join('').trim();
    if (!teks) throw new Error('Gemini tidak memberi jawaban');
    return teks;
  }
  throw new Error(galat || 'model Gemini tidak tersedia');
}
async function panggilOpenAI(key: string, model: string, sistem: string, riwayat: { peran: string; teks: string }[]) {
  const calon = [model, 'gpt-5-mini', 'gpt-4.1-mini', 'gpt-4o-mini'].filter((x, i, a) => x && a.indexOf(x) === i);
  let galat = '';
  for (const m of calon) {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ model: m, max_completion_tokens: 1200, messages: [{ role: 'system', content: sistem }, ...riwayat.map((x) => ({ role: x.peran === 'asisten' ? 'assistant' : 'user', content: x.teks }))] }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 404 || j?.error?.code === 'model_not_found') { galat = 'model ' + m + ' tidak tersedia'; continue; }
    if (!r.ok) throw new Error('OpenAI ' + r.status + ': ' + JSON.stringify(j).slice(0, 200));
    const teks = (j.choices?.[0]?.message?.content || '').trim();
    if (!teks) throw new Error('OpenAI tidak memberi jawaban');
    return teks;
  }
  throw new Error(galat || 'model OpenAI tidak tersedia');
}
async function panggilAnthropic(key: string, model: string, sistem: string, riwayat: { peran: string; teks: string }[]) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: model || 'claude-haiku-5-5', max_tokens: 1000, system: sistem, messages: riwayat.map((x) => ({ role: x.peran === 'asisten' ? 'assistant' : 'user', content: x.teks })) }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Anthropic ' + r.status + ': ' + JSON.stringify(j).slice(0, 200));
  return (j.content || []).map((c: { text?: string }) => c.text || '').join('').trim();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return json(req, { status: 'error' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
    // ---- mode petugas: AI menulis pesan pengingat WhatsApp ----
    if (body.mode === 'tulis_wa') {
      const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const { data: u } = await sb.auth.getUser(jwt);
      if (!u || !u.user) return json(req, { status: 'akses' }, 401);
      const { data: pt } = await sb.from('petugas').select('peran').eq('user_id', u.user.id).maybeSingle();
      if (!pt || !['admin', 'petugas'].includes(pt.peran)) return json(req, { status: 'akses' }, 403);
      const g = Deno.env.get('GEMINI_API_KEY'), o = Deno.env.get('OPENAI_API_KEY'), a = Deno.env.get('ANTHROPIC_API_KEY');
      if (!g && !o && !a) return json(req, { status: 'belum_aktif' });
      const pl = (Deno.env.get('AI_PROVIDER') || '').toLowerCase();
      const pv = pl === 'openai' && o ? 'openai' : pl === 'anthropic' && a ? 'anthropic' : pl === 'gemini' && g ? 'gemini' : g ? 'gemini' : o ? 'openai' : 'anthropic';
      const info = JSON.stringify(body.info || {}).slice(0, 3000), instr = String(body.instruksi || '').slice(0, 500);
      const sis = `Kamu penulis pesan WhatsApp untuk panitia SSO (Sukacita Olahraga) PMKP UNDIP, persekutuan mahasiswa Kristen. Tulis SATU pesan pengingat WhatsApp berbahasa Indonesia yang hangat, santai-sopan, jelas, dan ringkas (maks ±130 kata). Format WhatsApp: *tebal* dengan satu bintang, daftar memakai • di awal baris, emoji secukupnya. Sapa penerima dengan placeholder {nama} (persis begitu). Cantumkan info penting yang tersedia: tanggal & jam, lokasi, link Maps (tulis {maps}), barang bawaan, peringatan, kontak panitia, dan ajak membuka website untuk detail (tulis {link}). JANGAN mengarang info yang tidak diberikan. Keluarkan HANYA isi pesan tanpa penjelasan.`;
      const mdl = Deno.env.get('AI_MODEL') || '';
      const rw = [{ peran: 'user', teks: 'Data pengumuman (JSON): ' + info + '\nInstruksi petugas: ' + (instr || '(tidak ada)') }];
      const teks = pv === 'gemini' ? await panggilGemini(g!, mdl, sis, rw) : pv === 'openai' ? await panggilOpenAI(o!, mdl, sis, rw) : await panggilAnthropic(a!, mdl, sis, rw);
      return json(req, { status: 'ok', teks: teks.replace(/^```[a-z]*\n?|```$/g, '').trim() });
    }
    if (typeof body.token !== 'string' || !/^[0-9a-f]{64}$/.test(body.token)) return json(req, { status: 'sesi' }, 401);
    const { data: ses } = await sb.from('sesi_peserta').select('peserta_id').eq('token_hash', await sha256hex(body.token)).gt('kedaluwarsa', new Date().toISOString()).maybeSingle();
    if (!ses) return json(req, { status: 'sesi' }, 401);
    const gem = Deno.env.get('GEMINI_API_KEY'), oai = Deno.env.get('OPENAI_API_KEY'), ant = Deno.env.get('ANTHROPIC_API_KEY');
    if (!gem && !oai && !ant) return json(req, { status: 'belum_aktif' });
    // Bila lebih dari satu kunci diisi, AI_PROVIDER (gemini/openai/anthropic) menentukan; jika kosong: Gemini → OpenAI → Anthropic.
    const pilih = (Deno.env.get('AI_PROVIDER') || '').toLowerCase();
    const penyedia = pilih === 'openai' && oai ? 'openai' : pilih === 'anthropic' && ant ? 'anthropic' : pilih === 'gemini' && gem ? 'gemini' : gem ? 'gemini' : oai ? 'openai' : 'anthropic';

    const riwayat = (Array.isArray(body.riwayat) ? body.riwayat : []).slice(-16)
      .filter((x: { peran?: string; teks?: string }) => x && typeof x.teks === 'string' && x.teks.trim())
      .map((x: { peran?: string; teks: string }) => ({ peran: x.peran === 'asisten' ? 'asisten' : 'user', teks: x.teks.slice(0, 1200) }));
    while (riwayat.length && riwayat[0].peran !== 'user') riwayat.shift();
    if (!riwayat.length || riwayat[riwayat.length - 1].peran !== 'user') return json(req, { status: 'error', pesan: 'Pesan kosong.' }, 400);

    // kuota harian
    const hari = hariIniWIB();
    const { data: pk } = await sb.from('ai_pakai').select('jumlah').eq('peserta_id', ses.peserta_id).eq('tanggal', hari).maybeSingle();
    const n = (pk?.jumlah || 0) + 1;
    if (n > KUOTA_HARIAN) return json(req, { status: 'kuota', pesan: 'Kuota Asisten hari ini sudah habis (' + KUOTA_HARIAN + ' pesan). Coba lagi besok, ya!' }, 429);
    await sb.from('ai_pakai').upsert({ peserta_id: ses.peserta_id, tanggal: hari, jumlah: n });

    // konteks peserta
    const { data: p } = await sb.from('peserta').select('nama_lengkap, jenis_kelamin, bidang, tanggal_lahir').eq('id', ses.peserta_id).maybeSingle();
    const { data: next } = await sb.from('kegiatan').select('tanggal, nama').gt('tanggal', hari).order('tanggal').limit(1).maybeSingle();
    let konteks = `Data pengguna (boleh dipakai untuk menyapa & menyesuaikan saran): nama panggilan ${(p?.nama_lengkap || '').split(/\s+/)[0]}, ${p?.jenis_kelamin === 'P' ? 'perempuan' : 'laki-laki'}${umur(p?.tanggal_lahir || null) !== null ? ', usia ' + umur(p?.tanggal_lahir || null) + ' tahun' : ''}${p?.bidang ? ', bidang ' + p.bidang : ''}. Hari ini ${hari}.${next ? ' SSO berikutnya: ' + next.nama + ' pada ' + next.tanggal + '.' : ''}`;
    if (body.pakai_hasil === true) {
      const { data: s } = await sb.from('skrining').select('tanggal, sistolik, diastolik, nadi, berat_kg, tinggi_cm, lingkar_pinggang_cm, lingkar_lengan_cm, status_olahraga').eq('peserta_id', ses.peserta_id).order('tanggal', { ascending: false }).limit(3);
      const { data: q } = await sb.from('kuesioner').select('tidur_jam, olahraga_hari, minuman_manis, merokok_vape, duduk_jam').eq('peserta_id', ses.peserta_id).maybeSingle();
      if (s && s.length) {
        konteks += '\nHasil skrining terakhir (pengguna mengizinkan dipakai): ' + s.map((x) => {
          const imt = x.berat_kg && x.tinggi_cm ? (Number(x.berat_kg) / Math.pow(Number(x.tinggi_cm) / 100, 2)).toFixed(1) : null;
          return `${x.tanggal}: tensi ${x.sistolik}/${x.diastolik} (${katTD(x.sistolik, x.diastolik)})${x.nadi ? ', nadi ' + x.nadi : ''}${imt ? ', IMT ' + imt : ''}${x.lingkar_pinggang_cm ? ', lingkar pinggang ' + x.lingkar_pinggang_cm + ' cm' : ''}${x.lingkar_lengan_cm ? ', LiLA ' + x.lingkar_lengan_cm + ' cm' : ''}, status olahraga dari petugas: ${x.status_olahraga}`;
        }).join('; ') + '.';
      } else konteks += '\nBelum ada hasil skrining.';
      if (q) konteks += ` Kebiasaan: tidur ${q.tidur_jam ?? '?'} jam, olahraga ${q.olahraga_hari ?? '?'} hari/minggu, minuman manis ${q.minuman_manis ?? '?'}/hari, rokok/vape ${q.merokok_vape ? 'ya' : 'tidak'}, duduk ${q.duduk_jam ?? '?'} jam/hari.`;
    } else konteks += '\nPengguna TIDAK mengizinkan hasil skriningnya dipakai; jangan mengaku mengetahuinya.';

    const sistem = ATURAN + '\n\n' + konteks;
    const model = Deno.env.get('AI_MODEL') || '';
    const balasan = penyedia === 'gemini' ? await panggilGemini(gem!, model, sistem, riwayat) : penyedia === 'openai' ? await panggilOpenAI(oai!, model, sistem, riwayat) : await panggilAnthropic(ant!, model, sistem, riwayat);
    return json(req, { status: 'ok', balasan, sisa: KUOTA_HARIAN - n });
  } catch (e) {
    console.error(e);
    return json(req, { status: 'error', pesan: 'Asisten sedang sibuk. Coba lagi sebentar lagi.' }, 502);
  }
});
