// =====================================================================
// SSO Health360 — Edge Function "kirim-hasil"
// Membuat PDF ringkasan hasil skrining (hasil, interpretasi singkat,
// saran pribadi, edukasi, ayat) lalu:
//   • mode "peserta" + aksi "unduh"  → mengembalikan file PDF
//   • mode "peserta" + aksi "email"  → mengirim PDF ke email peserta
//   • mode "petugas"                 → dipanggil otomatis setelah petugas
//                                      menyimpan skrining; kirim ke email
// Email dikirim lewat Brevo (gratis 300 email/hari). Rahasia yang dipakai:
//   BREVO_API_KEY   — API key Brevo (Supabase → Edge Functions → Secrets)
//   EMAIL_PENGIRIM  — email pengirim yang sudah diverifikasi di Brevo
// Tanpa kedua rahasia itu, unduh PDF tetap jalan; email berstatus "belum_aktif".
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'npm:pdf-lib@1.17.1';

const ASAL_DIIZINKAN = ['https://wira564.github.io', 'http://localhost:8765'];
const PEDOMAN_IMT = (Deno.env.get('PEDOMAN_IMT') || 'asia').toLowerCase(); // "asia" | "kemenkes"
const NAMA_PENGIRIM = 'SSO Health360 · PMKP UNDIP';

function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': ASAL_DIIZINKAN.includes(o) ? o : ASAL_DIIZINKAN[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Expose-Headers': 'content-disposition',
    'Vary': 'Origin',
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });

// ---------------------------------------------------------------------
// Interpretasi (sama dengan di website; skrining, bukan diagnosis)
// ---------------------------------------------------------------------
type Kat = [string, string, string, string]; // [tingkat, label, ringkas, penjelasan]
type Sk = { id: string; tanggal: string; sistolik: number; diastolik: number; nadi: number | null; berat_kg: number | null; tinggi_cm: number | null; lingkar_pinggang_cm: number | null; lingkar_lengan_cm?: number | null; status_olahraga: string; catatan_untuk_peserta: string | null; dibuat: string };
type Kues = { tidur_jam: number | null; olahraga_hari: number | null; minuman_manis: number | null; merokok_vape: boolean | null; duduk_jam: number | null } | null;

const KEMENKES = PEDOMAN_IMT === 'kemenkes';
const RENTANG_IMT = KEMENKES ? '18,5-25,0 (pedoman Kemenkes)' : '18,5-22,9 (pedoman Asia-Pasifik)';
const BATAS_IMT_LEBIH = KEMENKES ? 25.1 : 23;
const angka = (v: unknown, d = 0) => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? '-' : Number(v).toFixed(d).replace('.', ',');
const imtDari = (s: Sk) => (s.berat_kg && s.tinggi_cm) ? Number(s.berat_kg) / Math.pow(Number(s.tinggi_cm) / 100, 2) : null;

function katTD(sys: number, dia: number): Kat {
  if (sys >= 180 || dia >= 110) return ['bad', 'Sangat tinggi', 'Jangan olahraga dulu, temui petugas.', 'Tekanan darahmu sangat tinggi saat diukur. Istirahat, ukur ulang, dan ikuti arahan petugas atau dokter hari ini juga.'];
  if (sys >= 140 || dia >= 90) return ['bad', 'Tinggi', 'Perlu cek ulang dan konsultasi.', 'Hasilmu 140/90 mmHg atau lebih. Sekali ukur belum berarti hipertensi, tetapi perlu diukur ulang di hari lain dan dikonsultasikan ke klinik atau dokter.'];
  if (sys >= 120 || dia >= 80) return ['warn', 'Sedikit tinggi', 'Pantau dan cek ulang di SSO berikutnya.', 'Normal di bawah 120/80 mmHg. Hasilmu sedikit di atasnya. Kurangi garam, cukupkan tidur, dan tetap aktif bergerak.'];
  if (sys < 90 || dia < 60) return ['warn', 'Agak rendah', 'Beri tahu petugas bila pusing atau lemas.', 'Tekanan darah rendah sering normal pada anak muda, tetapi beri tahu petugas jika kamu pusing, lemas, atau hampir pingsan. Cukupkan minum air.'];
  return ['ok', 'Normal', 'Pertahankan!', 'Normal di bawah 120/80 mmHg. Pertahankan pola hidup sehatmu.'];
}
function katNadi(n: number): Kat {
  if (n > 120) return ['bad', 'Sangat cepat', 'Istirahat dan beri tahu petugas.', 'Denyut istirahatmu sangat cepat. Duduk tenang, lalu minta petugas mengukur ulang.'];
  if (n > 100) return ['warn', 'Cepat', 'Istirahat lalu ukur ulang.', 'Nadi istirahat dewasa umumnya 60-100 kali/menit. Kopi, kurang tidur, cemas, atau habis bergerak bisa membuatnya cepat.'];
  if (n < 60) return ['warn', 'Agak lambat', 'Sering normal pada orang terlatih.', 'Nadi di bawah 60 bisa normal pada orang yang rutin berolahraga. Beri tahu petugas bila kamu pusing atau lemas.'];
  return ['ok', 'Normal', 'Jantung istirahatmu tenang.', 'Nadi istirahat dewasa umumnya 60-100 kali/menit. Olahraga teratur biasanya membuatnya makin efisien.'];
}
function umurPada(lahir: string | null, pada: string): number | null {
  if (!lahir) return null; const [y1, m1, d1] = lahir.slice(0, 10).split('-').map(Number), [y2, m2, d2] = pada.slice(0, 10).split('-').map(Number);
  return y2 - y1 - ((m2 < m1 || (m2 === m1 && d2 < d1)) ? 1 : 0);
}
function katIMT(v: number, umur: number | null = null): Kat {
  if (umur !== null && umur < 18) return ['info', 'Pakai IMT/U', 'Usia di bawah 18: baca dengan grafik IMT menurut umur.', 'Untuk usia di bawah 18 tahun, IMT dinilai dengan grafik IMT menurut umur dan jenis kelamin (IMT/U, standar WHO yang dipakai Kemenkes), bukan batas dewasa. Minta petugas atau tenaga kesehatan membacakannya.'];
  const det = 'IMT = berat (kg) dibagi tinggi kuadrat (m). Rentang sehat ' + RENTANG_IMT + '. IMT tidak membedakan otot dan lemak, jadi baca bersama lingkar pinggang.';
  if (KEMENKES) {
    if (v < 17) return ['warn', 'Sangat kurus', 'Konsultasikan pola makanmu.', det];
    if (v < 18.5) return ['warn', 'Kurus', 'Perbaiki asupan gizi.', det];
    if (v <= 25) return ['ok', 'Normal', 'Berat badanmu ideal.', det];
    if (v <= 27) return ['warn', 'Gemuk', 'Atur makan & tambah gerak.', det];
    return ['warn', 'Obesitas', 'Atur makan & tambah gerak bertahap.', det];
  }
  if (v < 18.5) return ['warn', 'Kurang', 'Perbaiki asupan gizi.', det];
  if (v < 23) return ['ok', 'Normal', 'Berat badanmu ideal.', det];
  if (v < 25) return ['warn', 'Berlebih', 'Atur makan & tambah gerak.', det];
  return ['warn', 'Obesitas', 'Atur makan & tambah gerak bertahap.', det];
}
function katLP(v: number, jk: string, umur: number | null = null): Kat {
  if (umur !== null && umur < 16) return ['info', 'Pakai persentil', 'Usia di bawah 16: baca dengan tabel persentil.', 'Untuk usia di bawah 16 tahun, lingkar pinggang dibandingkan dengan tabel persentil menurut umur, bukan batas dewasa.'];
  const batas = jk === 'P' ? 80 : 90;
  const det = 'Lingkar pinggang menggambarkan lemak perut. Batas sehat orang Asia: pria < 90 cm, wanita < 80 cm.';
  return v >= batas ? ['warn', 'Di atas batas', 'Kurangi gula & tambah gerak.', det] : ['ok', 'Normal', 'Batas sehat ' + (jk === 'P' ? 'wanita' : 'pria') + ' < ' + batas + ' cm.', det];
}
function manset(v: number) {
  if (v < 22) return 'manset anak / dewasa sangat kecil'; if (v < 27) return 'manset dewasa kecil (12x22 cm)';
  if (v < 35) return 'manset dewasa standar (16x30 cm)'; if (v < 45) return 'manset dewasa besar (16x36 cm)'; return 'manset paha dewasa (16x42 cm)';
}
function katLL(v: number, jk: string, umur: number | null = null): Kat {
  const mt = ' Manset tensi yang pas untukmu: ' + manset(v) + '.';
  if (umur !== null && umur < 15) return ['info', 'Pakai tabel usia', 'Usia di bawah 15: baca dengan tabel usia.', 'Untuk usia di bawah 15 tahun, LiLA dibandingkan dengan tabel menurut umur.' + mt];
  const batas = jk === 'P' ? 23.5 : 23;
  const det = 'LiLA menggambarkan cadangan energi dan otot. ' + (jk === 'P' ? 'Pada perempuan, LiLA di bawah 23,5 cm menandakan risiko Kurang Energi Kronis (KEK).' : 'Pada laki-laki, LiLA di bawah sekitar 23 cm dapat menandakan cadangan energi dan otot yang rendah.') + mt;
  return v < batas ? ['warn', jk === 'P' ? 'Risiko KEK' : 'Rendah', 'Cukupi energi & protein; pantau berat badan.', det] : ['ok', 'Normal', 'Batas ' + (jk === 'P' ? '23,5' : '23') + ' cm.', det];
}
function hasil(s: Sk, jk: string, umur: number | null = null) {
  const out: { label: string; nilai: string; unit: string; k: Kat }[] = [];
  out.push({ label: 'Tekanan darah', nilai: s.sistolik + '/' + s.diastolik, unit: 'mmHg', k: katTD(s.sistolik, s.diastolik) });
  if (s.nadi) out.push({ label: 'Denyut nadi istirahat', nilai: String(s.nadi), unit: 'kali/menit', k: katNadi(s.nadi) });
  const imt = imtDari(s);
  if (imt) out.push({ label: 'Indeks Massa Tubuh', nilai: angka(imt, 1), unit: 'kg/m² (BB ' + angka(s.berat_kg, 1) + ' kg, TB ' + angka(s.tinggi_cm, 0) + ' cm)', k: katIMT(imt, umur) });
  if (s.lingkar_lengan_cm) out.push({ label: 'Lingkar lengan atas (LiLA)', nilai: angka(s.lingkar_lengan_cm, 1), unit: 'cm', k: katLL(Number(s.lingkar_lengan_cm), jk, umur) });
  if (s.lingkar_pinggang_cm) out.push({ label: 'Lingkar pinggang', nilai: angka(s.lingkar_pinggang_cm, 0), unit: 'cm', k: katLP(Number(s.lingkar_pinggang_cm), jk, umur) });
  return out;
}
function saran(s: Sk, jk: string, q: Kues, umur: number | null = null) {
  const dewasa = umur === null || umur >= 18;
  const t: { id: string; judul: string; isi: string }[] = [];
  if (katTD(s.sistolik, s.diastolik)[0] !== 'ok') t.push({ id: 'garam', judul: 'Kurangi garam & makanan asin', isi: 'Maksimal ±1 sendok teh garam sehari. Kurangi mi instan, gorengan, saus, dan camilan kemasan.' });
  const imt = imtDari(s);
  if (dewasa && imt && imt >= BATAS_IMT_LEBIH) t.push({ id: 'gizi', judul: 'Isi piringku', isi: 'Separuh piring sayur & buah, seperempat lauk, seperempat nasi. Kurangi gorengan dan minuman manis.' });
  if ((umur === null || umur >= 16) && s.lingkar_pinggang_cm && Number(s.lingkar_pinggang_cm) >= (jk === 'P' ? 80 : 90) && !t.some((x) => x.id === 'gizi')) t.push({ id: 'gizi', judul: 'Kurangi lemak perut', isi: 'Kurangi gula dan gorengan, tambah sayur, dan bergerak rutin minimal 30 menit sehari.' });
  if ((umur === null || umur >= 15) && s.lingkar_lengan_cm && Number(s.lingkar_lengan_cm) < (jk === 'P' ? 23.5 : 23)) t.push({ id: 'energi', judul: 'Cukupi energi & protein', isi: 'Makan 3 kali sehari plus 1-2 camilan bergizi (telur, tempe, kacang, susu, pisang), jangan lewatkan sarapan, dan tambah latihan kekuatan ringan.' });
  if (q) {
    if (q.tidur_jam !== null && Number(q.tidur_jam) < 7) t.push({ id: 'tidur', judul: 'Tidur 7-9 jam', isi: 'Rata-rata tidurmu ' + angka(q.tidur_jam, 1).replace(',0', '') + ' jam. Coba tidur 30 menit lebih awal dan jauhkan HP sebelum tidur.' });
    if (q.olahraga_hari !== null && Number(q.olahraga_hari) < 3) t.push({ id: 'gerak', judul: 'Bergerak 150 menit per minggu', isi: 'Misalnya jalan cepat 30 menit, 5 hari seminggu. Naik tangga juga dihitung!' });
    if (Number(q.minuman_manis) >= 2) t.push({ id: 'manis', judul: 'Ganti minuman manis dengan air putih', isi: 'Kamu minum ' + q.minuman_manis + ' minuman manis sehari. Mulai ganti satu per hari dengan air putih.' });
    if (q.merokok_vape) t.push({ id: 'rokok', judul: 'Berhenti merokok/vape', isi: 'Nikotin menaikkan denyut jantung dan tekanan darah. Minta pendampingan berhenti di klinik kampus atau puskesmas.' });
    if (Number(q.duduk_jam) >= 8) t.push({ id: 'duduk', judul: 'Berdiri tiap 1 jam', isi: 'Kamu duduk ' + q.duduk_jam + ' jam sehari. Berdiri dan regangkan badan 2-3 menit setiap jam.' });
  }
  const urutan = ['garam', 'rokok', 'energi', 'tidur', 'gerak', 'gizi', 'manis', 'duduk'];
  t.sort((a, b) => urutan.indexOf(a.id) - urutan.indexOf(b.id));
  if (!t.length) t.push({ id: 'jaga', judul: 'Pertahankan kebiasaan baikmu', isi: 'Hasilmu baik. Tetap bergerak, tidur cukup, dan ajak teman ikut SSO bulan depan.' });
  return t.slice(0, 5);
}
const STATUS: Record<string, [string, string]> = {
  boleh: ['ok', 'Boleh ikut olahraga (intensitas sesuai kemampuan)'],
  ringan: ['warn', 'Boleh ikut olahraga intensitas ringan-sedang'],
  tunda: ['bad', 'Tunda olahraga hari ini, ikuti arahan petugas'],
};
const EDUKASI = [
  'Aktivitas fisik: 150-300 menit per minggu intensitas sedang (mis. jalan cepat) + latihan penguatan otot 2 hari/minggu (WHO).',
  'Garam: kurang dari 5 gram sehari, kira-kira 1 sendok teh. Sumber terbesar: mi instan, kecap, saus, makanan kemasan.',
  'Tidur 7-9 jam per malam. Jam tidur tetap dan jauhkan layar 30 menit sebelum tidur.',
  'Tekanan darah diukur ulang di hari lain bila tinggi; satu kali ukur belum cukup untuk menyebut hipertensi.',
  'Berhenti olahraga dan beri tahu petugas bila nyeri dada, sesak berat, pusing, pandangan gelap, atau jantung berdebar tidak wajar.',
];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const tgl = (iso: string, pendek = false) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return d + ' ' + (pendek ? BULAN[m - 1].slice(0, 3) : BULAN[m - 1]) + ' ' + y; };
const hariIniWIB = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

// ---------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------
const C = {
  teal: rgb(0.059, 0.361, 0.302), tealSoft: rgb(0.863, 0.922, 0.898), orange: rgb(0.941, 0.541, 0.294), orangeInk: rgb(0.643, 0.278, 0.059),
  warm: rgb(1, 0.957, 0.918), ink: rgb(0.09, 0.129, 0.118), muted: rgb(0.29, 0.341, 0.325), line: rgb(0.882, 0.906, 0.894), soft: rgb(0.953, 0.965, 0.957),
  ok: rgb(0.114, 0.42, 0.247), okBg: rgb(0.89, 0.957, 0.918), warn: rgb(0.478, 0.29, 0), warnBg: rgb(0.992, 0.941, 0.835), bad: rgb(0.639, 0.153, 0.11), badBg: rgb(0.984, 0.894, 0.882), white: rgb(1, 1, 1), info: rgb(0.184, 0.373, 0.702), infoBg: rgb(0.918, 0.941, 0.984),
};
const tingkat = (t: string) => t === 'ok' ? [C.ok, C.okBg] : t === 'bad' ? [C.bad, C.badBg] : t === 'info' ? [C.info, C.infoBg] : [C.warn, C.warnBg];

export async function buatPdf(p: { nama: string; kode: string; jk: string; lahir?: string | null }, s: Sk, riwayat: Sk[], q: Kues, ayat: { teks: string; referensi: string } | null) {
  const umur = umurPada(p.lahir || null, s.tanggal);
  const doc = await PDFDocument.create();
  doc.setTitle('Ringkasan Hasil Skrining SSO Health360 - ' + p.nama);
  doc.setAuthor('SSO Health360 · PMKP UNDIP'); doc.setSubject('Hasil skrining kesehatan (bukan diagnosis)'); doc.setCreator('SSO Health360');
  const F = await doc.embedFont(StandardFonts.Helvetica), B = await doc.embedFont(StandardFonts.HelveticaBold), It = await doc.embedFont(StandardFonts.HelveticaOblique);
  const W = 595.28, H = 841.89, M = 44, LEBAR = W - 2 * M;
  const ganti: Record<string, string> = { '≥': '>=', '≤': '<=', '✓': '', '✕': '', '→': '->', '÷': '/', ' ': ' ' };
  const cache = new Map<string, boolean>();
  const aman = (t: string) => Array.from(String(t ?? '')).map((ch) => {
    if (ganti[ch] !== undefined) return ganti[ch];
    if (!cache.has(ch)) { try { F.encodeText(ch); cache.set(ch, true); } catch { cache.set(ch, false); } }
    return cache.get(ch) ? ch : '?';
  }).join('');
  const bungkus = (t: string, f: PDFFont, sz: number, lebar: number) => {
    const out: string[] = []; let baris = '';
    for (const kata of aman(t).split(/\s+/)) {
      const coba = baris ? baris + ' ' + kata : kata;
      if (f.widthOfTextAtSize(coba, sz) <= lebar) baris = coba; else { if (baris) out.push(baris); baris = kata; }
    }
    if (baris) out.push(baris); return out;
  };
  let page: PDFPage = doc.addPage([W, H]); let y = H;
  const tulis = (t: string, x: number, yy: number, o: { f?: PDFFont; sz?: number; c?: ReturnType<typeof rgb> } = {}) => page.drawText(aman(t), { x, y: yy, font: o.f || F, size: o.sz || 10, color: o.c || C.ink });
  const halamanBaru = () => { page = doc.addPage([W, H]); y = H - M; };
  const cukup = (h: number) => { if (y - h < 64) halamanBaru(); };
  const judul = (t: string) => { cukup(40); y -= 22; page.drawRectangle({ x: M, y: y - 2, width: 4, height: 14, color: C.orange }); tulis(t, M + 12, y, { f: B, sz: 13, c: C.teal }); y -= 12; };
  const paragraf = (t: string, o: { f?: PDFFont; sz?: number; c?: ReturnType<typeof rgb>; x?: number; lebar?: number; jarak?: number } = {}) => {
    const sz = o.sz || 10, f = o.f || F, x = o.x ?? M, lb = o.lebar ?? LEBAR, jr = o.jarak ?? sz * 1.4;
    for (const b of bungkus(t, f, sz, lb)) { cukup(jr); y -= jr; tulis(b, x, y, { f, sz, c: o.c }); }
  };
  const pill = (t: string, x: number, yy: number, tk: string) => {
    const [fg, bg] = tingkat(tk); const w = B.widthOfTextAtSize(aman(t), 8.5) + 14;
    page.drawRectangle({ x, y: yy - 4, width: w, height: 15, color: bg }); tulis(t, x + 7, yy, { f: B, sz: 8.5, c: fg }); return w;
  };

  // --- kepala ---
  page.drawRectangle({ x: 0, y: H - 104, width: W, height: 104, color: C.teal });
  page.drawRectangle({ x: M, y: H - 82, width: 52, height: 52, color: rgb(0.039, 0.263, 0.224) });
  page.drawSvgPath('M14 40c0 10 8 16 18 16s18-6 18-16', { x: M + 4, y: H - 26, scale: 0.68, borderColor: C.orange, borderWidth: 3.4 });
  page.drawSvgPath('M32 22v26M19 29h26', { x: M + 4, y: H - 26, scale: 0.68, borderColor: C.white, borderWidth: 4.1 });
  page.drawCircle({ x: M + 4 + 32 * 0.68, y: H - 26 - 11.5 * 0.68, size: 4.4, color: C.orange });
  tulis('Ringkasan Hasil Skrining', M + 66, H - 50, { f: B, sz: 21, c: C.white });
  tulis('SSO Health360  ·  Sukacita Olahraga  ·  Bidang Minat & Bakat PMKP UNDIP', M + 66, H - 70, { sz: 9.5, c: rgb(0.749, 0.89, 0.839) });
  y = H - 104 - 18;

  // --- identitas ---
  const st = STATUS[s.status_olahraga] || STATUS.ringan;
  page.drawRectangle({ x: M, y: y - 74, width: LEBAR, height: 74, color: C.soft });
  const kol = [['Nama', p.nama], [umur !== null ? 'Kode peserta · Usia' : 'Kode peserta', p.kode + (umur !== null ? '  ·  ' + umur + ' th' : '')], ['Tanggal pemeriksaan', tgl(s.tanggal)]];
  kol.forEach(([l, v], i) => { const x = M + 14 + i * (LEBAR / 3); tulis(l, x, y - 20, { sz: 8.5, c: C.muted }); tulis(bungkus(v, B, 11, LEBAR / 3 - 22)[0] || '', x, y - 35, { f: B, sz: 11 }); });
  tulis('Status olahraga (keputusan petugas):', M + 14, y - 60, { sz: 9, c: C.muted });
  pill(st[1], M + 14 + F.widthOfTextAtSize('Status olahraga (keputusan petugas):', 9) + 8, y - 60, st[0]);
  y -= 74;

  // --- hasil ---
  judul('Hasil pemeriksaan');
  const kolX = [M, M + 150, M + 268];
  y -= 6; tulis('PEMERIKSAAN', kolX[0] + 8, y - 4, { f: B, sz: 8, c: C.muted }); tulis('HASIL', kolX[1], y - 4, { f: B, sz: 8, c: C.muted }); tulis('KATEGORI & PENJELASAN SINGKAT', kolX[2], y - 4, { f: B, sz: 8, c: C.muted });
  y -= 12;
  for (const h of hasil(s, p.jk, umur)) {
    const det = bungkus(h.k[2] + ' ' + h.k[3], F, 9, W - M - kolX[2] - 4);
    const unit = bungkus(h.unit, F, 8.5, 110);
    const tinggi = Math.max(28 + det.length * 12, 30 + unit.length * 11) + 6;
    cukup(tinggi);
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: C.line });
    const [fg] = tingkat(h.k[0]); page.drawRectangle({ x: M, y: y - tinggi + 4, width: 3, height: tinggi - 8, color: fg });
    tulis(h.label, kolX[0] + 8, y - 16, { f: B, sz: 10 });
    tulis(h.nilai, kolX[1], y - 18, { f: B, sz: 15 });
    unit.forEach((u, i) => tulis(u, kolX[1], y - 31 - i * 11, { sz: 8.5, c: C.muted }));
    pill(h.k[1], kolX[2], y - 16, h.k[0]);
    det.forEach((d, i) => tulis(d, kolX[2], y - 34 - i * 12, { sz: 9, c: C.muted }));
    y -= tinggi;
  }
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: C.line });
  y -= 4; paragraf('Hijau = baik · Kuning = pantau & cek ulang · Merah = temui petugas atau tenaga kesehatan · Biru = dibaca dengan grafik menurut umur.' + (umur === null ? ' Tanggal lahir belum diisi di Profil, sehingga interpretasi memakai batas dewasa.' : ''), { sz: 8.5, c: C.muted });

  if (s.catatan_untuk_peserta) {
    const baris = bungkus(s.catatan_untuk_peserta, F, 10, LEBAR - 28); const h = 30 + baris.length * 14;
    cukup(h + 14); y -= 14; page.drawRectangle({ x: M, y: y - h, width: LEBAR, height: h, color: C.warm });
    tulis('PESAN PETUGAS', M + 14, y - 16, { f: B, sz: 8.5, c: C.orangeInk });
    baris.forEach((b, i) => tulis(b, M + 14, y - 32 - i * 14, { sz: 10 })); y -= h;
  }

  // --- perkembangan ---
  if (riwayat.length >= 2) {
    judul('Perkembanganmu di SSO');
    const kx = [M + 8, M + 120, M + 220, M + 310, M + 400];
    y -= 6; ['TANGGAL', 'TENSI (mmHg)', 'NADI', 'IMT', 'PINGGANG (cm)'].forEach((t, i) => tulis(t, kx[i], y - 4, { f: B, sz: 8, c: C.muted })); y -= 10;
    for (const r of riwayat.slice(0, 6)) {
      cukup(18); y -= 16; const ini = r.id === s.id; const f = ini ? B : F;
      if (ini) page.drawRectangle({ x: M, y: y - 5, width: LEBAR, height: 17, color: C.tealSoft });
      [tgl(r.tanggal, true), r.sistolik + '/' + r.diastolik, r.nadi ? String(r.nadi) : '-', angka(imtDari(r), 1), angka(r.lingkar_pinggang_cm, 0)].forEach((t, i) => tulis(t, kx[i], y, { f, sz: 9.5 }));
    }
    const lama = riwayat[riwayat.length > 6 ? 5 : riwayat.length - 1];
    const selisih = s.sistolik - lama.sistolik;
    y -= 4; paragraf(selisih < 0 ? 'Tekanan darah atasmu turun ' + Math.abs(selisih) + ' mmHg dibanding ' + tgl(lama.tanggal, true) + '. Lanjutkan kebiasaan baikmu!' : selisih > 0 ? 'Tekanan darah atasmu naik ' + selisih + ' mmHg dibanding ' + tgl(lama.tanggal, true) + '. Perhatikan garam, tidur, dan gerak.' : 'Tekanan darah atasmu stabil dibanding ' + tgl(lama.tanggal, true) + '.', { sz: 9, c: C.muted });
  }

  // --- saran ---
  judul('Langkah kecil untukmu');
  for (const t of saran(s, p.jk, q, umur)) {
    cukup(34); y -= 16; page.drawCircle({ x: M + 4, y: y + 3.5, size: 2.6, color: C.orange });
    tulis(t.judul, M + 14, y, { f: B, sz: 10 }); paragraf(t.isi, { x: M + 14, lebar: LEBAR - 14, sz: 9.5, c: C.muted, jarak: 13 });
  }
  if (!q) { y -= 4; paragraf('Isi kuesioner kebiasaan sehat di website agar saran berikutnya lebih pas untukmu.', { sz: 9, f: It, c: C.muted }); }

  // --- edukasi ---
  judul('Edukasi singkat');
  for (const e of EDUKASI) { cukup(18); y -= 4; const awal = y; paragraf(e, { x: M + 14, lebar: LEBAR - 14, sz: 9.5, jarak: 13 }); page.drawCircle({ x: M + 4, y: awal - 13 + 3.5, size: 2.2, color: C.teal }); }

  // --- ayat ---
  if (ayat) {
    const baris = bungkus('"' + ayat.teks + '"', It, 11, LEBAR - 32);
    const ren = bungkus('Tubuh ini titipan Tuhan. Merawatnya lewat tidur cukup, makan bijak, dan bergerak adalah cara kita bersyukur dan siap melayani.', F, 9, LEBAR - 32);
    const h = 40 + baris.length * 15 + 16 + ren.length * 12;
    cukup(h + 18); y -= 18; page.drawRectangle({ x: M, y: y - h, width: LEBAR, height: h, color: C.warm });
    tulis('FIRMAN UNTUKMU', M + 16, y - 18, { f: B, sz: 8.5, c: C.orangeInk });
    baris.forEach((b, i) => tulis(b, M + 16, y - 36 - i * 15, { f: It, sz: 11 }));
    const yr = y - 36 - baris.length * 15 - 2; tulis(ayat.referensi, M + 16, yr, { f: B, sz: 9.5, c: C.orangeInk });
    ren.forEach((b, i) => tulis(b, M + 16, yr - 16 - i * 12, { sz: 9, c: C.muted }));
    y -= h;
  }

  // --- kaki halaman ---
  const semua = doc.getPages();
  semua.forEach((pg, i) => {
    pg.drawLine({ start: { x: M, y: 50 }, end: { x: W - M, y: 50 }, thickness: 0.6, color: C.line });
    pg.drawText(aman('Hasil skrining, bukan diagnosis medis. Hasil kuning/merah perlu diukur ulang dan dikonsultasikan ke klinik kampus, puskesmas, atau dokter.'), { x: M, y: 38, size: 7.5, font: F, color: C.muted });
    pg.drawText(aman('Dibuat otomatis ' + tgl(hariIniWIB()) + ' · SSO Health360 · Dokumen pribadi, jangan disebarkan · Hal. ' + (i + 1) + '/' + semua.length), { x: M, y: 27, size: 7.5, font: F, color: C.muted });
  });
  return await doc.save();
}

// ---------------------------------------------------------------------
// Email (Brevo)
// ---------------------------------------------------------------------
const escHtml = (v: string) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const samarkan = (e: string) => { const [u, d] = e.split('@'); return (u.length <= 2 ? u[0] : u.slice(0, 2)) + '***@' + d; };
function b64(bytes: Uint8Array) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }

async function kirimEmail(ke: string, nama: string, s: Sk, jk: string, pdf: Uint8Array, namaFile: string, umur: number | null = null) {
  const key = Deno.env.get('BREVO_API_KEY'), dari = Deno.env.get('EMAIL_PENGIRIM');
  if (!key || !dari) return { status: 'belum_aktif' };
  const td = katTD(s.sistolik, s.diastolik); const st = STATUS[s.status_olahraga] || STATUS.ringan;
  const depan = nama.trim().split(/\s+/)[0];
  const baris = hasil(s, jk, umur).map((h) => `<tr><td style="padding:6px 0;color:#4A5753">${escHtml(h.label)}</td><td style="padding:6px 0;font-weight:700">${escHtml(h.nilai)} <span style="font-weight:400;color:#4A5753;font-size:12px">${escHtml(h.unit.split(' (')[0])}</span></td><td style="padding:6px 0;font-weight:700;color:${h.k[0] === 'ok' ? '#1D6B3F' : h.k[0] === 'bad' ? '#A3271C' : h.k[0] === 'info' ? '#2F5FB3' : '#7A4A00'}">${escHtml(h.k[1])}</td></tr>`).join('');
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;color:#17211E">
  <div style="background:#0F5C4D;color:#fff;padding:20px 22px;border-radius:14px 14px 0 0"><div style="font-size:18px;font-weight:700">SSO Health360</div><div style="font-size:12px;color:#BFE3D6">Sukacita Olahraga · PMKP UNDIP</div></div>
  <div style="border:1px solid #E1E7E4;border-top:0;padding:22px;border-radius:0 0 14px 14px">
  <p>Hai ${escHtml(depan)},</p>
  <p>Terima kasih sudah ikut SSO pada <b>${escHtml(tgl(s.tanggal))}</b>. Ringkasan hasil skriningmu terlampir dalam PDF. Isinya meliputi hasil, penjelasan singkat, saran pribadi, dan edukasi.</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">${baris}</table>
  <p style="background:#F3F6F4;border-radius:10px;padding:10px 12px;font-size:14px">Status olahraga dari petugas: <b>${escHtml(st[1])}</b></p>
  ${td[0] === 'bad' ? '<p style="background:#FBE4E1;color:#5C1A13;border-radius:10px;padding:10px 12px;font-size:14px">Tekanan darahmu perlu <b>diukur ulang</b> di hari lain dan dikonsultasikan ke klinik kampus, puskesmas, atau dokter.</p>' : ''}
  <p style="font-style:italic;color:#4A5753;font-size:14px">"Hati yang gembira adalah obat yang manjur." (Amsal 17:22)</p>
  <p style="font-size:12px;color:#55625E">Ini hasil skrining, bukan diagnosis medis. Email ini dikirim karena kamu mengisi alamat email dan menyetujuinya di halaman Profil SSO Health360. Untuk berhenti menerima, hapus email di menu Profil.</p>
  </div></div>`;
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { email: dari, name: NAMA_PENGIRIM }, to: [{ email: ke, name: nama }],
      subject: 'Hasil skrining SSO ' + tgl(s.tanggal) + ' - ' + depan,
      htmlContent: html, attachment: [{ name: namaFile, content: b64(pdf) }],
    }),
  });
  if (!r.ok) return { status: 'gagal', keterangan: 'Brevo ' + r.status + ': ' + (await r.text()).slice(0, 200) };
  return { status: 'terkirim' };
}

// ---------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function sha256hex(t: string) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, '0')).join(''); }

if (import.meta.main) Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return json(req, { status: 'error', pesan: 'Metode tidak didukung.' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });

    let pesertaId = '', pemicu: 'peserta' | 'petugas', aksi: 'email' | 'unduh' = 'email';
    if (body.mode === 'peserta') {
      if (typeof body.token !== 'string' || !/^[0-9a-f]{64}$/.test(body.token)) return json(req, { status: 'sesi', pesan: 'Sesi berakhir. Silakan masuk lagi.' }, 401);
      const { data: ses } = await sb.from('sesi_peserta').select('peserta_id').eq('token_hash', await sha256hex(body.token)).gt('kedaluwarsa', new Date().toISOString()).maybeSingle();
      if (!ses) return json(req, { status: 'sesi', pesan: 'Sesi berakhir. Silakan masuk lagi.' }, 401);
      pesertaId = ses.peserta_id; pemicu = 'peserta'; aksi = body.aksi === 'unduh' ? 'unduh' : 'email';
    } else if (body.mode === 'petugas') {
      const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const { data: u } = await sb.auth.getUser(jwt);
      if (!u || !u.user) return json(req, { status: 'akses', pesan: 'Silakan masuk sebagai petugas.' }, 401);
      const { data: pt } = await sb.from('petugas').select('peran').eq('user_id', u.user.id).maybeSingle();
      if (!pt || !['admin', 'petugas'].includes(pt.peran)) return json(req, { status: 'akses', pesan: 'Akses ditolak untuk akun ini.' }, 403);
      if (typeof body.peserta_id !== 'string' || !UUID.test(body.peserta_id)) return json(req, { status: 'error', pesan: 'Peserta tidak valid.' }, 400);
      pesertaId = body.peserta_id; pemicu = 'petugas';
    } else return json(req, { status: 'error', pesan: 'Permintaan tidak dikenal.' }, 400);

    const { data: p } = await sb.from('peserta').select('id, nama_lengkap, jenis_kelamin, kode, email, email_setuju_at, tanggal_lahir').eq('id', pesertaId).maybeSingle();
    if (!p) return json(req, { status: 'error', pesan: 'Peserta tidak ditemukan.' }, 404);
    const { data: rw } = await sb.from('skrining').select('id, tanggal, sistolik, diastolik, nadi, berat_kg, tinggi_cm, lingkar_pinggang_cm, lingkar_lengan_cm, status_olahraga, catatan_untuk_peserta, dibuat').eq('peserta_id', pesertaId).order('tanggal', { ascending: false }).order('dibuat', { ascending: false }).limit(12);
    const riwayat = (rw || []) as Sk[];
    if (!riwayat.length) return json(req, { status: 'belum_ada_hasil', pesan: 'Belum ada hasil skrining.' });
    const s = (typeof body.skrining_id === 'string' && riwayat.find((x) => x.id === body.skrining_id)) || riwayat[0];
    const { data: q } = await sb.from('kuesioner').select('tidur_jam, olahraga_hari, minuman_manis, merokok_vape, duduk_jam').eq('peserta_id', pesertaId).maybeSingle();
    const { data: ay } = await sb.from('ayat').select('teks, referensi').eq('aktif', true).order('id');
    const daftar = ay || []; const d = new Date(Date.now() + 7 * 3600e3);
    const doy = Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86400000);
    const ayat = daftar.length ? daftar[doy % daftar.length] : null;

    const pdf = await buatPdf({ nama: p.nama_lengkap, kode: p.kode, jk: p.jenis_kelamin, lahir: p.tanggal_lahir }, s, riwayat, q as Kues, ayat);
    const namaFile = 'Hasil-SSO-' + p.kode + '-' + s.tanggal + '.pdf';
    if (aksi === 'unduh') return new Response(pdf as unknown as BodyInit, { headers: { ...cors(req), 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${namaFile}"`, 'Cache-Control': 'no-store' } });

    if (!p.email || !p.email_setuju_at) return json(req, { status: 'tanpa_email', pesan: 'Peserta belum mengisi email.' });
    if (pemicu === 'peserta') {
      const { count: c10 } = await sb.from('log_email').select('id', { count: 'exact', head: true }).eq('peserta_id', pesertaId).eq('pemicu', 'peserta').eq('status', 'terkirim').gt('waktu', new Date(Date.now() - 10 * 60e3).toISOString());
      const { count: c24 } = await sb.from('log_email').select('id', { count: 'exact', head: true }).eq('peserta_id', pesertaId).eq('pemicu', 'peserta').eq('status', 'terkirim').gt('waktu', new Date(Date.now() - 24 * 3600e3).toISOString());
      if ((c10 || 0) >= 1 || (c24 || 0) >= 5) return json(req, { status: 'tunggu', pesan: 'PDF baru saja dikirim. Cek kotak masuk/spam, atau coba lagi 10 menit lagi.' }, 429);
    }
    const r = await kirimEmail(p.email, p.nama_lengkap, s, p.jenis_kelamin, pdf, namaFile, umurPada(p.tanggal_lahir, s.tanggal));
    await sb.from('log_email').insert({ peserta_id: pesertaId, skrining_id: s.id, pemicu, status: r.status, keterangan: (r as { keterangan?: string }).keterangan || null });
    if (r.status === 'terkirim') return json(req, { status: 'terkirim', ke: samarkan(p.email) });
    if (r.status === 'belum_aktif') return json(req, { status: 'belum_aktif', pesan: 'Pengiriman email belum diaktifkan panitia. Kamu tetap bisa mengunduh PDF.' });
    return json(req, { status: 'gagal', pesan: 'Email gagal dikirim. Coba lagi nanti atau unduh PDF.' }, 502);
  } catch (e) {
    console.error(e);
    return json(req, { status: 'error', pesan: 'Terjadi kendala di server. Coba lagi.' }, 500);
  }
});
