-- =====================================================================
-- SSO Health360 — Skema database & keamanan (Supabase / PostgreSQL)
-- Jalankan SEKALI di Supabase: SQL Editor → New query → tempel → Run.
--
-- Prinsip keamanan:
--  1. Row Level Security (RLS) aktif di SEMUA tabel, tanpa policy untuk
--     publik → tabel tidak bisa dibaca/ditulis langsung dari browser.
--  2. Semua akses lewat fungsi (RPC) yang memeriksa hak akses sendiri.
--  3. PIN peserta disimpan sebagai hash bcrypt, tidak pernah teks asli.
--  4. Login peserta dikunci 15 menit setelah 5 kali PIN salah.
--  5. Sesi peserta memakai token acak 256-bit, disimpan sebagai hash
--     SHA-256, berlaku 2 jam.
--  6. Setiap tambah/ubah/hapus data oleh petugas tercatat di log_audit.
--  7. Pengurus hanya melihat statistik agregat, bukan data pribadi.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 1. TABEL
-- ---------------------------------------------------------------------
create table if not exists public.petugas (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  nama      text not null check (char_length(nama) between 2 and 100),
  peran     text not null default 'petugas' check (peran in ('admin','petugas','pengurus')),
  dibuat    timestamptz not null default now()
);

create table if not exists public.peserta (
  id             uuid primary key default gen_random_uuid(),
  kode           text not null unique,
  nama_lengkap   text not null check (char_length(trim(nama_lengkap)) between 2 and 100),
  jenis_kelamin  text not null check (jenis_kelamin in ('L','P')),
  pin_hash       text not null,
  persetujuan_at timestamptz not null,
  gagal_login    int not null default 0,
  kunci_sampai   timestamptz,
  dibuat_oleh    uuid references auth.users(id) on delete set null,
  dibuat         timestamptz not null default now()
);

create table if not exists public.skrining (
  id                    uuid primary key default gen_random_uuid(),
  peserta_id            uuid not null references public.peserta(id) on delete cascade,
  tanggal               date not null default current_date,
  sistolik              int  not null check (sistolik between 60 and 260),
  diastolik             int  not null check (diastolik between 30 and 160),
  nadi                  int  check (nadi between 30 and 220),
  berat_kg              numeric(5,1) check (berat_kg between 20 and 300),
  tinggi_cm             numeric(5,1) check (tinggi_cm between 100 and 230),
  lingkar_pinggang_cm   numeric(5,1) check (lingkar_pinggang_cm between 40 and 200),
  parq_ada_ya           boolean not null default false,
  status_olahraga       text not null check (status_olahraga in ('boleh','ringan','tunda')),
  catatan_untuk_peserta text check (char_length(catatan_untuk_peserta) <= 300),
  diinput_oleh          uuid references auth.users(id) on delete set null,
  dibuat                timestamptz not null default now()
);
create index if not exists skrining_peserta_tanggal on public.skrining (peserta_id, tanggal desc);

create table if not exists public.kuesioner (
  peserta_id     uuid primary key references public.peserta(id) on delete cascade,
  tidur_jam      numeric(3,1) check (tidur_jam between 0 and 16),
  olahraga_hari  int check (olahraga_hari between 0 and 7),
  minuman_manis  int check (minuman_manis between 0 and 20),
  merokok_vape   boolean,
  duduk_jam      int check (duduk_jam between 0 and 24),
  diperbarui     timestamptz not null default now()
);

create table if not exists public.sesi_peserta (
  token_hash  text primary key,
  peserta_id  uuid not null references public.peserta(id) on delete cascade,
  kedaluwarsa timestamptz not null
);

create table if not exists public.ayat (
  id        bigint generated always as identity primary key,
  teks      text not null check (char_length(teks) between 5 and 500),
  referensi text not null check (char_length(referensi) between 3 and 60),
  aktif     boolean not null default true,
  dibuat    timestamptz not null default now()
);

create table if not exists public.log_audit (
  id     bigint generated always as identity primary key,
  waktu  timestamptz not null default now(),
  pelaku uuid,
  aksi   text not null,
  target text
);

-- ---------------------------------------------------------------------
-- 2. KUNCI SEMUA TABEL (RLS aktif, tanpa policy, tanpa hak langsung)
-- ---------------------------------------------------------------------
alter table public.petugas      enable row level security;
alter table public.peserta      enable row level security;
alter table public.skrining     enable row level security;
alter table public.kuesioner    enable row level security;
alter table public.sesi_peserta enable row level security;
alter table public.ayat         enable row level security;
alter table public.log_audit    enable row level security;

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. FUNGSI BANTU (internal, tidak bisa dipanggil dari browser)
-- ---------------------------------------------------------------------
create or replace function public._wajib_peran(variadic p_peran text[])
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.petugas where user_id = auth.uid() and peran = any(p_peran)
  ) then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
end $$;

create or replace function public._acak_kode()
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  abjad text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';  -- tanpa 0/O/1/I/L agar tidak tertukar
  b bytea := gen_random_bytes(5);
  hasil text := 'SSO-';
begin
  for i in 0..4 loop
    hasil := hasil || substr(abjad, (get_byte(b, i) % length(abjad)) + 1, 1);
  end loop;
  return hasil;
end $$;

create or replace function public._acak_pin()
returns text language sql security definer set search_path = public, extensions as $$
  select lpad(((('x' || encode(gen_random_bytes(3), 'hex'))::bit(24)::int) % 1000000)::text, 6, '0')
$$;

create or replace function public._peserta_dari_token(p_token text)
returns uuid language sql stable security definer set search_path = public, extensions as $$
  select peserta_id from public.sesi_peserta
  where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
    and kedaluwarsa > now()
$$;

create or replace function public._audit(p_aksi text, p_target text)
returns void language sql security definer set search_path = public, extensions as $$
  insert into public.log_audit(pelaku, aksi, target) values (auth.uid(), p_aksi, p_target)
$$;

-- ---------------------------------------------------------------------
-- 4. FUNGSI UNTUK PESERTA (boleh dipanggil tanpa akun)
-- ---------------------------------------------------------------------
create or replace function public.peserta_login(p_kode text, p_pin text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare
  p public.peserta%rowtype;
  v_token text;
begin
  delete from public.sesi_peserta where kedaluwarsa < now();

  select * into p from public.peserta where kode = upper(trim(coalesce(p_kode, '')));
  if not found or coalesce(p_pin, '') !~ '^[0-9]{6}$' then
    perform pg_sleep(0.6);
    return json_build_object('ok', false, 'pesan', 'Kode atau PIN salah.');
  end if;

  if p.kunci_sampai is not null and p.kunci_sampai > now() then
    return json_build_object('ok', false, 'pesan',
      'Terlalu banyak percobaan. Coba lagi 15 menit lagi atau minta petugas membuka kunci.');
  end if;

  if crypt(p_pin, p.pin_hash) is distinct from p.pin_hash then
    update public.peserta
       set kunci_sampai = case when gagal_login + 1 >= 5 then now() + interval '15 minutes' else kunci_sampai end,
           gagal_login  = case when gagal_login + 1 >= 5 then 0 else gagal_login + 1 end
     where id = p.id;
    perform pg_sleep(0.6);
    return json_build_object('ok', false, 'pesan', 'Kode atau PIN salah.');
  end if;

  update public.peserta set gagal_login = 0, kunci_sampai = null where id = p.id;
  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.sesi_peserta(token_hash, peserta_id, kedaluwarsa)
  values (encode(digest(v_token, 'sha256'), 'hex'), p.id, now() + interval '2 hours');

  return json_build_object('ok', true, 'token', v_token, 'nama', p.nama_lengkap);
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

create or replace function public.peserta_simpan_kuesioner(p_token text, p_data jsonb)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then
    return json_build_object('ok', false, 'pesan', 'Sesi berakhir. Silakan masuk lagi.');
  end if;
  insert into public.kuesioner(peserta_id, tidur_jam, olahraga_hari, minuman_manis, merokok_vape, duduk_jam, diperbarui)
  values (v_id,
          nullif(p_data->>'tidur_jam', '')::numeric,
          nullif(p_data->>'olahraga_hari', '')::int,
          nullif(p_data->>'minuman_manis', '')::int,
          (p_data->>'merokok_vape')::boolean,
          nullif(p_data->>'duduk_jam', '')::int,
          now())
  on conflict (peserta_id) do update set
    tidur_jam = excluded.tidur_jam, olahraga_hari = excluded.olahraga_hari,
    minuman_manis = excluded.minuman_manis, merokok_vape = excluded.merokok_vape,
    duduk_jam = excluded.duduk_jam, diperbarui = now();
  return json_build_object('ok', true);
end $$;

create or replace function public.peserta_logout(p_token text)
returns void language sql security definer set search_path = public, extensions as $$
  delete from public.sesi_peserta where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

create or replace function public.ayat_aktif()
returns json language sql stable security definer set search_path = public, extensions as $$
  select coalesce(json_agg(json_build_object('teks', teks, 'referensi', referensi) order by id), '[]'::json)
  from public.ayat where aktif
$$;

-- ---------------------------------------------------------------------
-- 5. FUNGSI UNTUK PETUGAS (wajib login akun petugas)
-- ---------------------------------------------------------------------
create or replace function public.admin_profil()
returns json language sql stable security definer set search_path = public, extensions as $$
  select json_build_object('nama', nama, 'peran', peran) from public.petugas where user_id = auth.uid()
$$;

create or replace function public.admin_daftar_peserta(p_cari text default '')
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas');
  select coalesce(json_agg(x order by x.nama_lengkap), '[]'::json) into v from (
    select p.id, p.kode, p.nama_lengkap, p.jenis_kelamin,
           (select count(*) from public.skrining s where s.peserta_id = p.id) as jumlah_cek,
           (select max(tanggal) from public.skrining s where s.peserta_id = p.id) as terakhir,
           (p.kunci_sampai is not null and p.kunci_sampai > now()) as terkunci
    from public.peserta p
    where coalesce(p_cari, '') = ''
       or p.nama_lengkap ilike '%' || p_cari || '%'
       or p.kode ilike '%' || p_cari || '%'
    order by p.nama_lengkap
    limit 500) x;
  return v;
end $$;

create or replace function public.admin_tambah_peserta(p_nama text, p_jk text, p_setuju boolean)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_kode text; v_pin text; v_id uuid;
begin
  perform public._wajib_peran('admin', 'petugas');
  if p_setuju is not true then
    raise exception 'Persetujuan peserta wajib dicentang.';
  end if;
  if p_jk not in ('L', 'P') then
    raise exception 'Jenis kelamin belum dipilih.';
  end if;
  loop
    v_kode := public._acak_kode();
    exit when not exists (select 1 from public.peserta where kode = v_kode);
  end loop;
  v_pin := public._acak_pin();
  insert into public.peserta(kode, nama_lengkap, jenis_kelamin, pin_hash, persetujuan_at, dibuat_oleh)
  values (v_kode, trim(p_nama), p_jk, crypt(v_pin, gen_salt('bf', 8)), now(), auth.uid())
  returning id into v_id;
  perform public._audit('tambah_peserta', v_id::text);
  return json_build_object('id', v_id, 'kode', v_kode, 'pin', v_pin);
end $$;

create or replace function public.admin_reset_pin(p_peserta uuid)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_pin text;
begin
  perform public._wajib_peran('admin', 'petugas');
  v_pin := public._acak_pin();
  update public.peserta
     set pin_hash = crypt(v_pin, gen_salt('bf', 8)), gagal_login = 0, kunci_sampai = null
   where id = p_peserta;
  if not found then raise exception 'Peserta tidak ditemukan.'; end if;
  delete from public.sesi_peserta where peserta_id = p_peserta;
  perform public._audit('reset_pin', p_peserta::text);
  return json_build_object('pin', v_pin);
end $$;

create or replace function public.admin_hapus_peserta(p_peserta uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._wajib_peran('admin');
  delete from public.peserta where id = p_peserta;  -- skrining, kuesioner, sesi ikut terhapus
  perform public._audit('hapus_peserta', p_peserta::text);
end $$;

create or replace function public.admin_simpan_skrining(p_peserta uuid, p_data jsonb)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  perform public._wajib_peran('admin', 'petugas');
  insert into public.skrining(peserta_id, tanggal, sistolik, diastolik, nadi, berat_kg, tinggi_cm,
                              lingkar_pinggang_cm, parq_ada_ya, status_olahraga, catatan_untuk_peserta, diinput_oleh)
  values (p_peserta,
          coalesce(nullif(p_data->>'tanggal', '')::date, current_date),
          (p_data->>'sistolik')::int,
          (p_data->>'diastolik')::int,
          nullif(p_data->>'nadi', '')::int,
          nullif(p_data->>'berat_kg', '')::numeric,
          nullif(p_data->>'tinggi_cm', '')::numeric,
          nullif(p_data->>'lingkar_pinggang_cm', '')::numeric,
          coalesce((p_data->>'parq_ada_ya')::boolean, false),
          p_data->>'status_olahraga',
          nullif(trim(p_data->>'catatan'), ''),
          auth.uid())
  returning id into v_id;
  perform public._audit('input_skrining', p_peserta::text);
  return json_build_object('id', v_id);
end $$;

create or replace function public.admin_riwayat(p_peserta uuid)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas');
  select coalesce(json_agg(x order by x.tanggal desc, x.dibuat desc), '[]'::json) into v from (
    select id, tanggal, sistolik, diastolik, nadi, berat_kg, tinggi_cm, lingkar_pinggang_cm,
           parq_ada_ya, status_olahraga, catatan_untuk_peserta, dibuat
    from public.skrining where peserta_id = p_peserta) x;
  return v;
end $$;

create or replace function public.admin_statistik(p_batas_imt numeric default 23)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas', 'pengurus');
  with t as (
    select distinct on (peserta_id) *
    from public.skrining
    where tanggal >= date_trunc('month', current_date)
    order by peserta_id, tanggal desc, dibuat desc
  )
  select json_build_object(
    'total_peserta',        (select count(*) from public.peserta),
    'diskrining_bulan_ini', (select count(*) from t),
    'td_normal',            (select count(*) from t where sistolik < 120 and diastolik < 80),
    'td_sedikit_tinggi',    (select count(*) from t where sistolik < 140 and diastolik < 90 and (sistolik >= 120 or diastolik >= 80)),
    'td_tinggi',            (select count(*) from t where sistolik >= 140 or diastolik >= 90),
    'imt_lebih',            (select count(*) from t where berat_kg is not null and tinggi_cm is not null
                                                  and berat_kg / ((tinggi_cm / 100) ^ 2) >= p_batas_imt),
    'parq_ya',              (select count(*) from t where parq_ada_ya),
    'tunda',                (select count(*) from t where status_olahraga = 'tunda'),
    'per_bulan', (select coalesce(json_agg(m order by m.bulan), '[]'::json) from (
        select to_char(date_trunc('month', tanggal), 'YYYY-MM') as bulan, count(distinct peserta_id) as peserta
        from public.skrining where tanggal >= (current_date - interval '11 months')
        group by 1) m)
  ) into v;
  return v;
end $$;

create or replace function public.admin_daftar_ayat()
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas');
  select coalesce(json_agg(json_build_object('id', id, 'teks', teks, 'referensi', referensi, 'aktif', aktif) order by id), '[]'::json)
    into v from public.ayat;
  return v;
end $$;

create or replace function public.admin_tambah_ayat(p_teks text, p_referensi text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint;
begin
  perform public._wajib_peran('admin', 'petugas');
  insert into public.ayat(teks, referensi) values (trim(p_teks), trim(p_referensi)) returning id into v_id;
  perform public._audit('tambah_ayat', v_id::text);
  return json_build_object('id', v_id);
end $$;

create or replace function public.admin_hapus_ayat(p_id bigint)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._wajib_peran('admin', 'petugas');
  delete from public.ayat where id = p_id;
  perform public._audit('hapus_ayat', p_id::text);
end $$;

-- ---------------------------------------------------------------------
-- 6. HAK PANGGIL FUNGSI
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.peserta_login(text, text),
  public.peserta_data(text),
  public.peserta_simpan_kuesioner(text, jsonb),
  public.peserta_logout(text),
  public.ayat_aktif()
to anon, authenticated;

grant execute on function
  public.admin_profil(),
  public.admin_daftar_peserta(text),
  public.admin_tambah_peserta(text, text, boolean),
  public.admin_reset_pin(uuid),
  public.admin_hapus_peserta(uuid),
  public.admin_simpan_skrining(uuid, jsonb),
  public.admin_riwayat(uuid),
  public.admin_statistik(numeric),
  public.admin_daftar_ayat(),
  public.admin_tambah_ayat(text, text),
  public.admin_hapus_ayat(bigint)
to authenticated;

-- ---------------------------------------------------------------------
-- 7. AYAT AWAL (Alkitab Terjemahan Baru © Lembaga Alkitab Indonesia)
--    Tambah/hapus berikutnya lewat halaman petugas → tab Ayat.
-- ---------------------------------------------------------------------
insert into public.ayat(teks, referensi)
select v.teks, v.referensi from (values
  ('Hati yang gembira adalah obat yang manjur, tetapi semangat yang patah mengeringkan tulang.', 'Amsal 17:22'),
  ('Saudaraku yang kekasih, aku berdoa, semoga engkau baik-baik dan sehat-sehat saja dalam segala sesuatu, sama seperti jiwamu baik-baik saja.', '3 Yohanes 1:2'),
  ('Apa pun juga yang kamu perbuat, perbuatlah dengan segenap hatimu seperti untuk Tuhan dan bukan untuk manusia.', 'Kolose 3:23'),
  ('Aku bersyukur kepada-Mu oleh karena kejadianku dahsyat dan ajaib.', 'Mazmur 139:14a'),
  ('Mereka berlari dan tidak menjadi lesu, mereka berjalan dan tidak menjadi lelah.', 'Yesaya 40:31b')
) as v(teks, referensi)
where not exists (select 1 from public.ayat);

