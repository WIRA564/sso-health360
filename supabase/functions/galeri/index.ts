// =====================================================================
// SSO Health360 — Edge Function "galeri"
// Mengembalikan daftar dokumentasi kegiatan beserta URL bertanda tangan
// (berlaku 1 jam) untuk gambar pratinjau dan file ASLI.
//   • mode "peserta"  : body { token } — token sesi peserta
//   • mode "petugas"  : header Authorization = JWT akun petugas
// Bucket "dokumentasi" privat; tanpa fungsi ini file tidak bisa dibuka.
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const ASAL_DIIZINKAN = ['https://wira564.github.io', 'http://localhost:8765'];
const BERLAKU = 3600;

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return json(req, { ok: false, pesan: 'Metode tidak didukung.' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });

    if (body.mode === 'peserta') {
      if (typeof body.token !== 'string' || !/^[0-9a-f]{64}$/.test(body.token)) return json(req, { ok: false, sesi: true, pesan: 'Sesi berakhir. Silakan masuk lagi.' }, 401);
      const { data: ses } = await sb.from('sesi_peserta').select('peserta_id').eq('token_hash', await sha256hex(body.token)).gt('kedaluwarsa', new Date().toISOString()).maybeSingle();
      if (!ses) return json(req, { ok: false, sesi: true, pesan: 'Sesi berakhir. Silakan masuk lagi.' }, 401);
    } else if (body.mode === 'petugas') {
      const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const { data: u } = await sb.auth.getUser(jwt);
      if (!u || !u.user) return json(req, { ok: false, pesan: 'Silakan masuk sebagai petugas.' }, 401);
      const { data: pt } = await sb.from('petugas').select('peran').eq('user_id', u.user.id).maybeSingle();
      if (!pt) return json(req, { ok: false, pesan: 'Akses ditolak.' }, 403);
    } else return json(req, { ok: false, pesan: 'Permintaan tidak dikenal.' }, 400);

    const { data: keg } = await sb.from('kegiatan').select('id, tanggal, nama').order('tanggal');
    const nomor = new Map<number, { no: number; tanggal: string; nama: string }>();
    (keg || []).forEach((k, i) => nomor.set(k.id, { no: i + 1, tanggal: k.tanggal, nama: k.nama }));

    const { data: dok, error } = await sb.from('dokumentasi')
      .select('id, kegiatan_id, path_asli, path_pratinjau, path_jpg, jenis, nama_file, mime, ukuran, ukuran_jpg, lebar, tinggi, keterangan, dibuat')
      .order('dibuat', { ascending: true }).limit(400);
    if (error) throw error;
    const daftar = dok || [];
    if (!daftar.length) return json(req, { ok: true, berlaku: BERLAKU, item: [] });

    const st = sb.storage.from('dokumentasi');
    const jpgPaths = daftar.map((d) => d.path_jpg).filter(Boolean) as string[];
    const [pv, asli, jpg] = await Promise.all([
      st.createSignedUrls(daftar.map((d) => d.path_pratinjau), BERLAKU),
      st.createSignedUrls(daftar.map((d) => d.path_asli), BERLAKU),
      jpgPaths.length ? st.createSignedUrls(jpgPaths, BERLAKU) : Promise.resolve({ data: [], error: null }),
    ]);
    const url = (r: { data: { path: string | null; signedUrl: string }[] | null }, p: string) => (r.data || []).find((x) => x.path === p)?.signedUrl || null;

    const item = daftar.map((d) => {
      const k = nomor.get(d.kegiatan_id);
      return {
        id: d.id, jenis: d.jenis, nama_file: d.nama_file, mime: d.mime, ukuran: d.ukuran, lebar: d.lebar, tinggi: d.tinggi,
        keterangan: d.keterangan, dibuat: d.dibuat,
        kegiatan: k ? { id: d.kegiatan_id, no: k.no, tanggal: k.tanggal, nama: k.nama } : { id: d.kegiatan_id, no: null, tanggal: null, nama: 'Kegiatan' },
        pratinjau: url(pv, d.path_pratinjau), asli: url(asli, d.path_asli),
        jpg: d.path_jpg ? url(jpg as typeof pv, d.path_jpg) : null, ukuran_jpg: d.ukuran_jpg,
      };
    }).filter((x) => x.pratinjau && x.asli)
      .sort((a, b) => (b.kegiatan.no || 0) - (a.kegiatan.no || 0) || String(a.dibuat).localeCompare(String(b.dibuat)));
    return json(req, { ok: true, berlaku: BERLAKU, item });
  } catch (e) {
    console.error(e);
    return json(req, { ok: false, pesan: 'Galeri belum bisa dimuat. Coba lagi.' }, 500);
  }
});
