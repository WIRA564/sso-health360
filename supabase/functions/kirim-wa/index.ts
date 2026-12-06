// =====================================================================
// SSO Health360 — Edge Function "kirim-wa"
// Kirim pengingat WhatsApp otomatis dari nomor WA panitia lewat gateway
// Fonnte (fonnte.com: nomor WA sendiri ditautkan dengan scan QR).
//   Rahasia: FONNTE_TOKEN (Supabase → Edge Functions → Secrets)
//   aksi "status" → cek perangkat WA tersambung atau tidak
//   aksi "kirim"  → { peserta_ids[], pesan, pengumuman_id? }
// Hanya petugas/admin. Pesan dipersonalisasi: {nama} {kode} {bidang}.
// Fonnte mengirim bertahap dengan jeda acak (mengurangi risiko diblokir).
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const ASAL_DIIZINKAN = ['https://wira564.github.io', 'http://localhost:8765'];
const MAKS_PENERIMA = 300;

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
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Fonnte memakai "|" dan "," sebagai pemisah target, jadi buang dari nilai variabel.
const bersihVar = (v: unknown) => String(v ?? '').replace(/[|,\n\r]/g, ' ').trim().slice(0, 60);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return json(req, { status: 'error' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
    const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u } = await sb.auth.getUser(jwt);
    if (!u || !u.user) return json(req, { status: 'akses', pesan: 'Silakan masuk sebagai petugas.' }, 401);
    const { data: pt } = await sb.from('petugas').select('peran').eq('user_id', u.user.id).maybeSingle();
    if (!pt || !['admin', 'petugas'].includes(pt.peran)) return json(req, { status: 'akses', pesan: 'Akses ditolak untuk akun ini.' }, 403);

    const token = Deno.env.get('FONNTE_TOKEN');
    if (!token) return json(req, { status: 'belum_aktif', pesan: 'Kirim otomatis belum diaktifkan (FONNTE_TOKEN belum diisi).' });

    if (body.aksi === 'status') {
      const r = await fetch('https://api.fonnte.com/device', { method: 'POST', headers: { Authorization: token } });
      const j = await r.json().catch(() => ({}));
      return json(req, { status: 'ok', tersambung: j.device_status === 'connect', nomor: j.device || null, kuota: j.quota ?? null, paket: j.package || null, pesan: j.reason || null });
    }

    if (body.aksi !== 'kirim') return json(req, { status: 'error', pesan: 'Permintaan tidak dikenal.' }, 400);
    const pesan = String(body.pesan || '').trim();
    if (pesan.length < 5 || pesan.length > 3000) return json(req, { status: 'error', pesan: 'Pesan harus 5–3000 karakter.' }, 400);
    const ids = (Array.isArray(body.peserta_ids) ? body.peserta_ids : []).filter((x: unknown) => typeof x === 'string' && UUID.test(x));
    if (!ids.length) return json(req, { status: 'error', pesan: 'Pilih penerima dulu.' }, 400);
    if (ids.length > MAKS_PENERIMA) return json(req, { status: 'error', pesan: 'Maksimal ' + MAKS_PENERIMA + ' penerima sekali kirim.' }, 400);

    const { data: ps } = await sb.from('peserta').select('id, nama_lengkap, kode, bidang, no_wa').in('id', ids);
    const tujuan = (ps || []).filter((p) => p.no_wa);
    if (!tujuan.length) return json(req, { status: 'error', pesan: 'Penerima terpilih belum punya nomor WhatsApp.' }, 400);
    // target: nomor|nama|var1(kode)|var2(bidang)
    const target = tujuan.map((p) => [p.no_wa, bersihVar(p.nama_lengkap.split(/\s+/)[0]), bersihVar(p.kode), bersihVar(p.bidang || '')].join('|')).join(',');
    const pesanFonnte = pesan.replace(/\{nama\}/g, '{name}').replace(/\{kode\}/g, '{var1}').replace(/\{bidang\}/g, '{var2}');
    const fd = new FormData();
    fd.append('target', target); fd.append('message', pesanFonnte); fd.append('delay', '8-20'); fd.append('countryCode', '62');
    const r = await fetch('https://api.fonnte.com/send', { method: 'POST', headers: { Authorization: token }, body: fd });
    const j = await r.json().catch(() => ({}));
    const ok = r.ok && j.status === true;
    const pid = Number(body.pengumuman_id) || null;
    await sb.from('log_wa').insert({ petugas: u.user.id, pengumuman_id: pid, jumlah: tujuan.length, mode: 'otomatis', status: ok ? 'antre' : 'gagal', keterangan: ok ? null : JSON.stringify(j).slice(0, 300) });
    if (!ok) return json(req, { status: 'gagal', pesan: 'Gateway WA menolak: ' + (j.reason || j.detail || 'periksa perangkat di fonnte.com') }, 502);
    return json(req, { status: 'antre', jumlah: tujuan.length, tanpa_nomor: ids.length - tujuan.length, pesan: 'Pesan masuk antrean dan dikirim bertahap (jeda 8–20 detik per orang).' });
  } catch (e) {
    console.error(e);
    return json(req, { status: 'error', pesan: 'Terjadi kendala di server. Coba lagi.' }, 500);
  }
});
