-- =====================================================================
-- Pemberitahuan (pengumuman kegiatan) + nomor WhatsApp peserta + log WA
-- =====================================================================

-- ---------- nomor WhatsApp ----------
alter table public.peserta add column if not exists no_wa text check (no_wa ~ '^62[0-9]{8,13}$');
alter table public.peserta add column if not exists wa_setuju_at timestamptz;

create or replace function public._wa_bersih(p text)
returns text language sql immutable set search_path = public, extensions as $$
  select case
    when d = '' then null
    when d like '62%' then d
    when d like '0%' then '62' || substr(d, 2)
    when d like '8%' then '62' || d
    else d end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x
$$;

-- ---------- tabel ----------
create table if not exists public.pengumuman (
  id           bigint generated always as identity primary key,
  judul        text not null check (char_length(judul) between 3 and 120),
  jenis        text not null default 'kegiatan' check (jenis in ('kegiatan', 'info', 'peringatan')),
  tanggal      date,
  jam_mulai    time,
  jam_selesai  time,
  lokasi       text check (char_length(lokasi) <= 200),
  maps_url     text check (maps_url is null or (maps_url ~* '^https://' and char_length(maps_url) <= 600)),
  bawa         text[] not null default '{}',
  isi          text check (char_length(isi) <= 4000),
  peringatan   text check (char_length(peringatan) <= 1000),
  kontak       text check (char_length(kontak) <= 160),
  foto         text[] not null default '{}',
  tampil_popup boolean not null default true,
  aktif        boolean not null default true,
  dibuat       timestamptz not null default now(),
  diubah       timestamptz not null default now(),
  dibuat_oleh  uuid
);
create table if not exists public.pengumuman_baca (
  peserta_id    uuid not null references public.peserta(id) on delete cascade,
  pengumuman_id bigint not null references public.pengumuman(id) on delete cascade,
  waktu         timestamptz not null default now(),
  primary key (peserta_id, pengumuman_id)
);
create table if not exists public.log_wa (
  id            bigint generated always as identity primary key,
  waktu         timestamptz not null default now(),
  petugas       uuid,
  pengumuman_id bigint,
  jumlah        int not null default 0,
  mode          text,
  status        text,
  keterangan    text
);
alter table public.pengumuman enable row level security;
alter table public.pengumuman_baca enable row level security;
alter table public.log_wa enable row level security;
revoke all on public.pengumuman, public.pengumuman_baca, public.log_wa from anon, authenticated;

-- ---------- bucket foto tempat (publik: hanya foto lokasi kegiatan) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pengumuman', 'pengumuman', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create policy "info petugas unggah" on storage.objects for insert to authenticated
  with check (bucket_id = 'pengumuman' and public._petugas_aktif());
create policy "info petugas lihat" on storage.objects for select to authenticated
  using (bucket_id = 'pengumuman' and public._petugas_aktif());
create policy "info petugas hapus" on storage.objects for delete to authenticated
  using (bucket_id = 'pengumuman' and public._petugas_aktif());

-- ---------- fungsi petugas ----------
create or replace function public.admin_simpan_pengumuman(p_id bigint, p_data jsonb)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint; v_foto text[]; v_bawa text[]; v_maps text;
begin
  perform public._wajib_peran('admin', 'petugas');
  select coalesce(array_agg(left(trim(x), 120)) filter (where trim(x) <> ''), '{}') into v_bawa
    from jsonb_array_elements_text(coalesce(p_data->'bawa', '[]'::jsonb)) x;
  if array_length(v_bawa, 1) > 30 then raise exception 'Daftar barang bawaan maksimal 30.'; end if;
  select coalesce(array_agg(x), '{}') into v_foto from jsonb_array_elements_text(coalesce(p_data->'foto', '[]'::jsonb)) x;
  if array_length(v_foto, 1) > 8 then raise exception 'Foto maksimal 8.'; end if;
  v_maps := nullif(trim(coalesce(p_data->>'maps_url', '')), '');
  if v_maps is not null and v_maps !~* '^https://' then raise exception 'Link Maps harus diawali https://'; end if;
  if p_id is null then
    insert into public.pengumuman(judul, jenis, tanggal, jam_mulai, jam_selesai, lokasi, maps_url, bawa, isi, peringatan, kontak, tampil_popup, aktif, dibuat_oleh)
    values (trim(p_data->>'judul'), coalesce(nullif(p_data->>'jenis', ''), 'kegiatan'),
            nullif(p_data->>'tanggal', '')::date, nullif(p_data->>'jam_mulai', '')::time, nullif(p_data->>'jam_selesai', '')::time,
            nullif(trim(coalesce(p_data->>'lokasi', '')), ''), v_maps, v_bawa,
            nullif(trim(coalesce(p_data->>'isi', '')), ''), nullif(trim(coalesce(p_data->>'peringatan', '')), ''), nullif(trim(coalesce(p_data->>'kontak', '')), ''),
            coalesce((p_data->>'tampil_popup')::boolean, true), coalesce((p_data->>'aktif')::boolean, true), auth.uid())
    returning id into v_id;
  else
    v_id := p_id;
    if exists (select 1 from unnest(v_foto) f where f not like v_id || '/%' or f like '%..%') then raise exception 'Lokasi foto tidak valid.'; end if;
    update public.pengumuman set judul = trim(p_data->>'judul'), jenis = coalesce(nullif(p_data->>'jenis', ''), 'kegiatan'),
      tanggal = nullif(p_data->>'tanggal', '')::date, jam_mulai = nullif(p_data->>'jam_mulai', '')::time, jam_selesai = nullif(p_data->>'jam_selesai', '')::time,
      lokasi = nullif(trim(coalesce(p_data->>'lokasi', '')), ''), maps_url = v_maps, bawa = v_bawa,
      isi = nullif(trim(coalesce(p_data->>'isi', '')), ''), peringatan = nullif(trim(coalesce(p_data->>'peringatan', '')), ''), kontak = nullif(trim(coalesce(p_data->>'kontak', '')), ''),
      foto = v_foto, tampil_popup = coalesce((p_data->>'tampil_popup')::boolean, true), aktif = coalesce((p_data->>'aktif')::boolean, true), diubah = now()
    where id = v_id;
    if not found then raise exception 'Pengumuman tidak ditemukan.'; end if;
    -- isi berubah besar → tampilkan lagi sebagai pemberitahuan baru
    if coalesce((p_data->>'umumkan_ulang')::boolean, false) then delete from public.pengumuman_baca where pengumuman_id = v_id; end if;
  end if;
  perform public._audit('simpan_pengumuman', v_id::text);
  return json_build_object('id', v_id);
end $$;

create or replace function public.admin_daftar_pengumuman()
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas', 'pengurus');
  select coalesce(json_agg(x order by x.aktif desc, x.tanggal desc nulls last, x.id desc), '[]'::json) into v from (
    select g.*, (select count(*) from public.pengumuman_baca b where b.pengumuman_id = g.id) as dibaca,
           coalesce((select json_agg(b.peserta_id) from public.pengumuman_baca b where b.pengumuman_id = g.id), '[]'::json) as dibaca_oleh
    from public.pengumuman g) x;
  return v;
end $$;

create or replace function public.admin_hapus_pengumuman(p_id bigint)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_foto text[];
begin
  perform public._wajib_peran('admin', 'petugas');
  delete from public.pengumuman where id = p_id returning foto into v_foto;
  if not found then raise exception 'Pengumuman tidak ditemukan.'; end if;
  perform public._audit('hapus_pengumuman', p_id::text);
  return json_build_object('foto', to_json(coalesce(v_foto, '{}')));
end $$;

create or replace function public.admin_ubah_wa(p_peserta uuid, p_wa text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v text := public._wa_bersih(p_wa);
begin
  perform public._wajib_peran('admin', 'petugas');
  if v is not null and v !~ '^62[0-9]{8,13}$' then raise exception 'Nomor WhatsApp tidak valid. Contoh: 081234567890'; end if;
  update public.peserta set no_wa = v where id = p_peserta;
  if not found then raise exception 'Peserta tidak ditemukan.'; end if;
  perform public._audit('ubah_wa', p_peserta::text);
  return json_build_object('no_wa', v);
end $$;

-- p_daftar: [{"id": uuid, "wa": "08..."}]
create or replace function public.admin_simpan_wa_massal(p_daftar jsonb)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare r jsonb; v text; n_ok int := 0; n_salah int := 0;
begin
  perform public._wajib_peran('admin', 'petugas');
  if jsonb_array_length(coalesce(p_daftar, '[]'::jsonb)) > 500 then raise exception 'Maksimal 500 baris sekali simpan.'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_daftar, '[]'::jsonb)) loop
    v := public._wa_bersih(r->>'wa');
    if v is null or v !~ '^62[0-9]{8,13}$' then n_salah := n_salah + 1; continue; end if;
    update public.peserta set no_wa = v where id = (r->>'id')::uuid;
    if found then n_ok := n_ok + 1; else n_salah := n_salah + 1; end if;
  end loop;
  perform public._audit('wa_massal', n_ok::text);
  return json_build_object('ok', n_ok, 'salah', n_salah);
end $$;

create or replace function public.admin_catat_wa(p_pengumuman bigint, p_jumlah int, p_mode text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._wajib_peran('admin', 'petugas');
  insert into public.log_wa(petugas, pengumuman_id, jumlah, mode, status) values (auth.uid(), p_pengumuman, greatest(0, least(coalesce(p_jumlah, 0), 1000)), left(p_mode, 20), 'dibuka');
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
           p.pin_oleh, p.pin_diubah, p.no_wa
    from public.peserta p
    where coalesce(p_cari, '') = ''
       or p.nama_lengkap ilike '%' || p_cari || '%'
       or p.kode ilike '%' || p_cari || '%'
       or coalesce(p.bidang, '') ilike '%' || p_cari || '%'
    order by p.nama_lengkap
    limit 500) x;
  return v;
end $$;

-- ---------- fungsi peserta ----------
create or replace function public.peserta_pengumuman(p_token text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v json;
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then return json_build_object('ok', false, 'sesi', true, 'pesan', 'Sesi berakhir. Silakan masuk lagi.'); end if;
  select coalesce(json_agg(x order by x.lewat, x.urut_tgl, x.id desc), '[]'::json) into v from (
    select g.id, g.judul, g.jenis, g.tanggal, g.jam_mulai, g.jam_selesai, g.lokasi, g.maps_url, g.bawa, g.isi, g.peringatan, g.kontak, g.foto,
           g.tampil_popup, g.dibuat, g.diubah,
           exists (select 1 from public.pengumuman_baca b where b.pengumuman_id = g.id and b.peserta_id = v_id) as dibaca,
           (g.tanggal is not null and g.tanggal < public._hari_ini()) as lewat,
           case when g.tanggal is null then 0 else abs(g.tanggal - public._hari_ini()) end as urut_tgl
    from public.pengumuman g
    where g.aktif and (g.tanggal is null or g.tanggal >= public._hari_ini() - 30)
    limit 30) x;
  return json_build_object('ok', true, 'item', v);
end $$;

create or replace function public.peserta_baca_pengumuman(p_token text, p_id bigint)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then return json_build_object('ok', false, 'sesi', true); end if;
  insert into public.pengumuman_baca(peserta_id, pengumuman_id) select v_id, id from public.pengumuman where id = p_id
  on conflict do nothing;
  return json_build_object('ok', true);
end $$;

create or replace function public.peserta_simpan_wa(p_token text, p_wa text, p_setuju boolean)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v text := public._wa_bersih(p_wa);
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then return json_build_object('ok', false, 'pesan', 'Sesi berakhir. Silakan masuk lagi.'); end if;
  if v is null then update public.peserta set no_wa = null, wa_setuju_at = null where id = v_id; return json_build_object('ok', true, 'no_wa', null); end if;
  if p_setuju is not true then return json_build_object('ok', false, 'pesan', 'Centang persetujuan menerima pengingat lewat WhatsApp.'); end if;
  if v !~ '^62[0-9]{8,13}$' then return json_build_object('ok', false, 'pesan', 'Nomor WhatsApp belum benar. Contoh: 081234567890'); end if;
  update public.peserta set no_wa = v, wa_setuju_at = now() where id = v_id;
  return json_build_object('ok', true, 'no_wa', v);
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
    'no_wa', p.no_wa,
    'foto', p.foto,
    'ada_foto_kecil', p.foto_kecil is not null,
    'tanggal_lahir', p.tanggal_lahir,
    'pin_bawaan', p.pin_oleh <> 'peserta',
    'skrining', coalesce((
      select json_agg(x order by x.tanggal, x.dibuat) from (
        select s.tanggal, s.sistolik, s.diastolik, s.nadi, s.berat_kg, s.tinggi_cm,
               s.lingkar_pinggang_cm, s.lingkar_lengan_cm, s.status_olahraga, s.catatan_untuk_peserta, s.dibuat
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

-- ---------- hak eksekusi ----------
revoke execute on function public._wa_bersih(text) from public;
revoke execute on function public.admin_simpan_pengumuman(bigint, jsonb), public.admin_daftar_pengumuman(), public.admin_hapus_pengumuman(bigint),
  public.admin_ubah_wa(uuid, text), public.admin_simpan_wa_massal(jsonb), public.admin_catat_wa(bigint, int, text) from public, anon;
grant execute on function public.admin_simpan_pengumuman(bigint, jsonb), public.admin_daftar_pengumuman(), public.admin_hapus_pengumuman(bigint),
  public.admin_ubah_wa(uuid, text), public.admin_simpan_wa_massal(jsonb), public.admin_catat_wa(bigint, int, text) to authenticated;
grant execute on function public.peserta_pengumuman(text), public.peserta_baca_pengumuman(text, bigint), public.peserta_simpan_wa(text, text, boolean) to anon, authenticated;
