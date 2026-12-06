-- =====================================================================
-- SSO Health360 — Kehadiran lengkap (SSO 1 s.d. terbaru) dengan foto,
-- dan tanggal lahir peserta untuk interpretasi sesuai usia.
--  * foto_kecil: thumbnail 72px (dibuat di HP) supaya daftar hadir semua
--    anggota tetap ringan. Foto profil terlihat oleh sesama anggota.
--  * tanggal_lahir: diisi peserta di Profil; usia 10–80 tahun.
--  * peserta_absensi kini mengirim SEMUA kegiatan yang sudah berlangsung
--    (bernomor SSO 1, 2, …) dalam bentuk ringkas tanpa ID internal.
-- =====================================================================

alter table public.peserta
  add column if not exists tanggal_lahir date,
  add column if not exists foto_kecil    text;
alter table public.peserta drop constraint if exists peserta_foto_kecil_cek;
alter table public.peserta add constraint peserta_foto_kecil_cek check (
  foto_kecil is null or (char_length(foto_kecil) <= 20000 and foto_kecil ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$')
);
alter table public.peserta drop constraint if exists peserta_tgl_lahir_cek;
alter table public.peserta add constraint peserta_tgl_lahir_cek check (tanggal_lahir is null or tanggal_lahir >= date '1940-01-01');

create or replace function public.peserta_simpan_foto(p_token text, p_foto text, p_foto_kecil text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_re text := '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$';
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then
    return json_build_object('ok', false, 'pesan', 'Sesi berakhir. Silakan masuk lagi.');
  end if;
  if p_foto is not null and (char_length(p_foto) > 150000 or p_foto !~ v_re) then
    return json_build_object('ok', false, 'pesan', 'Foto tidak valid atau terlalu besar. Coba foto lain.');
  end if;
  if p_foto_kecil is not null and (char_length(p_foto_kecil) > 20000 or p_foto_kecil !~ v_re) then
    return json_build_object('ok', false, 'pesan', 'Foto tidak valid. Coba foto lain.');
  end if;
  update public.peserta set foto = p_foto, foto_kecil = case when p_foto is null then null else p_foto_kecil end where id = v_id;
  return json_build_object('ok', true);
end $$;

-- versi lama (2 isian) tetap ada; foto kecil dikosongkan
create or replace function public.peserta_simpan_foto(p_token text, p_foto text)
returns json language sql security definer set search_path = public, extensions as $$
  select public.peserta_simpan_foto(p_token, p_foto, null::text)
$$;

create or replace function public.peserta_simpan_tgl_lahir(p_token text, p_tgl date)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_umur int;
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then
    return json_build_object('ok', false, 'pesan', 'Sesi berakhir. Silakan masuk lagi.');
  end if;
  if p_tgl is not null then
    v_umur := extract(year from age(public._hari_ini(), p_tgl));
    if p_tgl > public._hari_ini() or v_umur < 10 or v_umur > 80 then
      return json_build_object('ok', false, 'pesan', 'Tanggal lahir belum benar. Periksa tahun lahirmu.');
    end if;
  end if;
  update public.peserta set tanggal_lahir = p_tgl where id = v_id;
  return json_build_object('ok', true, 'tanggal_lahir', p_tgl);
end $$;

create or replace function public.peserta_data(p_token text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v json;
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then
    return json_build_object('ok', false, 'pesan', 'Sesi berakhir. Silakan masuk lagi.');
  end if;
  select json_build_object(
    'ok', true,
    'nama', p.nama_lengkap,
    'jk', p.jenis_kelamin,
    'kode', p.kode,
    'bidang', p.bidang,
    'email', p.email,
    'foto', p.foto,
    'ada_foto_kecil', p.foto_kecil is not null,
    'tanggal_lahir', p.tanggal_lahir,
    'pin_bawaan', p.pin_oleh <> 'peserta',
    'skrining', coalesce((
      select json_agg(x order by x.tanggal, x.dibuat) from (
        select s.tanggal, s.sistolik, s.diastolik, s.nadi, s.berat_kg, s.tinggi_cm,
               s.lingkar_pinggang_cm, s.status_olahraga, s.catatan_untuk_peserta, s.dibuat
        from public.skrining s where s.peserta_id = p.id
        order by s.tanggal desc, s.dibuat desc limit 24) x), '[]'::json),
    'kuesioner', (
      select row_to_json(k) from (
        select tidur_jam, olahraga_hari, minuman_manis, merokok_vape, duduk_jam
        from public.kuesioner where peserta_id = p.id) k)
  ) into v
  from public.peserta p where p.id = v_id;
  return v;
end $$;

create or replace function public.peserta_absensi(p_token text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v json; v_hari date := public._hari_ini();
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then
    return json_build_object('ok', false, 'pesan', 'Sesi berakhir. Silakan masuk lagi.');
  end if;
  with ang as (
    select p.id, row_number() over (order by p.nama_lengkap, p.id) as n, p.nama_lengkap, p.bidang, p.foto_kecil
    from public.peserta p
  ), keg as (
    select k.id, row_number() over (order by k.tanggal) as no, k.tanggal, k.nama
    from public.kegiatan k where k.tanggal <= v_hari
  )
  select json_build_object(
    'ok', true,
    'saya', (select json_build_object(
        'total', count(k.id),
        'hadir', count(*) filter (where h.status = 'H'),
        'sakit', count(*) filter (where h.status = 'S'),
        'izin',  count(*) filter (where h.status = 'I'),
        'alpa',  count(k.id) - count(*) filter (where h.status in ('H','S','I')))
      from keg k left join public.kehadiran h on h.kegiatan_id = k.id and h.peserta_id = v_id),
    'berikutnya', (select json_build_object('tanggal', tanggal, 'nama', nama) from public.kegiatan where tanggal > v_hari order by tanggal limit 1),
    'anggota', coalesce((select json_agg(json_build_object('n', a.n, 'nama', a.nama_lengkap, 'bidang', a.bidang, 'foto', a.foto_kecil, 'saya', a.id = v_id) order by a.n) from ang a), '[]'::json),
    'kegiatan', coalesce((select json_agg(json_build_object(
        'no', k.no, 'tanggal', k.tanggal, 'nama', k.nama,
        'catatan', coalesce((select json_agg(json_build_object('n', a.n, 's', h.status, 'k', h.keterangan))
                             from public.kehadiran h join ang a on a.id = h.peserta_id where h.kegiatan_id = k.id), '[]'::json)
      ) order by k.no) from keg k), '[]'::json)
  ) into v;
  return v;
end $$;

create or replace function public.admin_daftar_peserta(p_cari text default '')
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas');
  select coalesce(json_agg(x order by x.nama_lengkap), '[]'::json) into v from (
    select p.id, p.kode, p.nama_lengkap, p.jenis_kelamin, p.bidang, p.tanggal_lahir,
           (select count(*) from public.skrining s where s.peserta_id = p.id) as jumlah_cek,
           (select max(tanggal) from public.skrining s where s.peserta_id = p.id) as terakhir,
           (p.kunci_sampai is not null and p.kunci_sampai > now()) as terkunci,
           (p.email is not null) as ada_email,
           (p.pin_enc is not null) as pin_tersimpan,
           p.pin_oleh, p.pin_diubah
    from public.peserta p
    where coalesce(p_cari, '') = ''
       or p.nama_lengkap ilike '%' || p_cari || '%'
       or p.kode ilike '%' || p_cari || '%'
       or coalesce(p.bidang, '') ilike '%' || p_cari || '%'
    order by p.nama_lengkap
    limit 500) x;
  return v;
end $$;

revoke execute on function public.peserta_simpan_foto(text, text, text), public.peserta_simpan_foto(text, text),
  public.peserta_simpan_tgl_lahir(text, date), public.peserta_data(text), public.peserta_absensi(text),
  public.admin_daftar_peserta(text) from public;
grant execute on function public.peserta_simpan_foto(text, text, text), public.peserta_simpan_foto(text, text),
  public.peserta_simpan_tgl_lahir(text, date), public.peserta_data(text), public.peserta_absensi(text) to anon, authenticated;
grant execute on function public.admin_daftar_peserta(text) to authenticated;
