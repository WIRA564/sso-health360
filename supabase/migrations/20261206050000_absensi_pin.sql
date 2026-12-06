-- =====================================================================
-- SSO Health360 — Absensi kegiatan + bidang anggota + PIN terlihat petugas
--  * PIN tetap di-hash bcrypt untuk login. Salinannya disimpan TERENKRIPSI
--    (pgp_sym_encrypt) dengan kunci di Supabase Vault, hanya bisa dibuka
--    lewat admin_daftar_pin() oleh admin/petugas, dan setiap pembukaan
--    tercatat di log_audit.
--  * Kegiatan (satu per tanggal). Status kehadiran: H hadir, S sakit,
--    I izin (ada keterangan), A alpa. Anggota tanpa catatan otomatis Alpa.
--  * Hadir otomatis: setiap skrining yang tanggalnya sama dengan tanggal
--    kegiatan langsung mencatat peserta itu "Hadir".
--  * Transparan: peserta yang login bisa melihat daftar hadir/tidak hadir
--    beserta keterangan (bukan hasil kesehatan siapa pun).
-- =====================================================================

alter table public.peserta
  add column if not exists bidang  text,
  add column if not exists pin_enc bytea;
alter table public.peserta drop constraint if exists peserta_bidang_cek;
alter table public.peserta add constraint peserta_bidang_cek check (bidang is null or char_length(bidang) between 2 and 40);

-- ---------- kunci enkripsi PIN di Vault ----------
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'sso_pin_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'sso_pin_key', 'Kunci enkripsi salinan PIN peserta SSO Health360');
  end if;
end $$;

create or replace function public._kunci_pin()
returns text language sql stable security definer set search_path = public, extensions as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'sso_pin_key' limit 1
$$;
create or replace function public._enkripsi_pin(p_pin text)
returns bytea language sql security definer set search_path = public, extensions as $$
  select pgp_sym_encrypt(p_pin, public._kunci_pin())
$$;
create or replace function public._dekripsi_pin(p_enc bytea)
returns text language sql stable security definer set search_path = public, extensions as $$
  select case when p_enc is null then null else pgp_sym_decrypt(p_enc, public._kunci_pin()) end
$$;
create or replace function public._hari_ini()
returns date language sql stable as $$ select (now() at time zone 'Asia/Jakarta')::date $$;

-- ---------- tabel kegiatan & kehadiran ----------
create table if not exists public.kegiatan (
  id          bigint generated always as identity primary key,
  tanggal     date not null unique,
  nama        text not null check (char_length(trim(nama)) between 2 and 80),
  dibuat      timestamptz not null default now(),
  dibuat_oleh uuid references auth.users(id) on delete set null
);
create table if not exists public.kehadiran (
  kegiatan_id bigint not null references public.kegiatan(id) on delete cascade,
  peserta_id  uuid   not null references public.peserta(id) on delete cascade,
  status      text   not null check (status in ('H','S','I','A')),
  keterangan  text   check (char_length(keterangan) <= 200),
  sumber      text   not null default 'petugas' check (sumber in ('petugas','skrining')),
  diubah      timestamptz not null default now(),
  diubah_oleh uuid references auth.users(id) on delete set null,
  primary key (kegiatan_id, peserta_id)
);
create index if not exists kehadiran_peserta on public.kehadiran (peserta_id);
alter table public.kegiatan  enable row level security;
alter table public.kehadiran enable row level security;
revoke all on public.kegiatan, public.kehadiran from anon, authenticated;

-- ---------- hadir otomatis dari skrining ----------
create or replace function public._hadir_dari_skrining()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  insert into public.kehadiran(kegiatan_id, peserta_id, status, keterangan, sumber, diubah_oleh)
  select k.id, new.peserta_id, 'H', null, 'skrining', auth.uid()
  from public.kegiatan k where k.tanggal = new.tanggal
  on conflict (kegiatan_id, peserta_id) do update
    set status = 'H', keterangan = null, sumber = 'skrining', diubah = now(), diubah_oleh = excluded.diubah_oleh;
  return new;
end $$;
drop trigger if exists skrining_hadir on public.skrining;
create trigger skrining_hadir after insert on public.skrining
  for each row execute function public._hadir_dari_skrining();

-- =====================================================================
-- PESERTA / ANGGOTA
-- =====================================================================
create or replace function public._bidang_bersih(p text)
returns text language sql immutable as $$
  select nullif(regexp_replace(trim(coalesce(p, '')), '\s+', ' ', 'g'), '')
$$;

create or replace function public.admin_tambah_peserta(p_nama text, p_jk text, p_setuju boolean, p_bidang text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_kode text; v_pin text; v_id uuid; v_nama text := regexp_replace(trim(coalesce(p_nama, '')), '\s+', ' ', 'g');
begin
  perform public._wajib_peran('admin', 'petugas');
  if p_setuju is not true then raise exception 'Persetujuan peserta wajib dicentang.'; end if;
  if p_jk not in ('L', 'P') then raise exception 'Jenis kelamin belum dipilih.'; end if;
  if char_length(v_nama) < 2 or char_length(v_nama) > 100 then raise exception 'Nama lengkap harus 2–100 huruf.'; end if;
  loop
    v_kode := public._acak_kode();
    exit when not exists (select 1 from public.peserta where kode = v_kode);
  end loop;
  v_pin := public._acak_pin();
  insert into public.peserta(kode, nama_lengkap, jenis_kelamin, bidang, pin_hash, pin_enc, persetujuan_at, dibuat_oleh)
  values (v_kode, v_nama, p_jk, public._bidang_bersih(p_bidang), crypt(v_pin, gen_salt('bf', 8)), public._enkripsi_pin(v_pin), now(), auth.uid())
  returning id into v_id;
  perform public._audit('tambah_peserta', v_id::text);
  return json_build_object('id', v_id, 'kode', v_kode, 'pin', v_pin);
end $$;

-- versi lama (3 isian) tetap bisa dipanggil
create or replace function public.admin_tambah_peserta(p_nama text, p_jk text, p_setuju boolean)
returns json language sql security definer set search_path = public, extensions as $$
  select public.admin_tambah_peserta(p_nama, p_jk, p_setuju, null::text)
$$;

create or replace function public.admin_tambah_massal(p_daftar jsonb, p_setuju boolean)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare r jsonb; i int := 0; v json; hasil jsonb := '[]'::jsonb; v_jk text;
begin
  perform public._wajib_peran('admin', 'petugas');
  if p_setuju is not true then raise exception 'Centang konfirmasi persetujuan anggota terlebih dahulu.'; end if;
  if jsonb_typeof(p_daftar) <> 'array' or jsonb_array_length(p_daftar) = 0 then raise exception 'Daftar anggota masih kosong.'; end if;
  if jsonb_array_length(p_daftar) > 300 then raise exception 'Maksimal 300 anggota sekali tambah.'; end if;
  for r in select * from jsonb_array_elements(p_daftar) loop
    i := i + 1;
    v_jk := upper(trim(coalesce(r->>'jk', '')));
    if v_jk not in ('L', 'P') then raise exception 'Baris %: jenis kelamin harus L atau P.', i; end if;
    if char_length(trim(coalesce(r->>'nama', ''))) < 2 then raise exception 'Baris %: nama lengkap belum diisi.', i; end if;
    if char_length(trim(coalesce(r->>'bidang', ''))) > 40 then raise exception 'Baris %: nama bidang terlalu panjang.', i; end if;
    v := public.admin_tambah_peserta(r->>'nama', v_jk, true, r->>'bidang');
    hasil := hasil || jsonb_build_object('nama', regexp_replace(trim(r->>'nama'), '\s+', ' ', 'g'), 'bidang', public._bidang_bersih(r->>'bidang'), 'kode', v->>'kode', 'pin', v->>'pin');
  end loop;
  return hasil::json;
end $$;

create or replace function public.admin_ubah_peserta(p_peserta uuid, p_nama text, p_jk text, p_bidang text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_nama text := regexp_replace(trim(coalesce(p_nama, '')), '\s+', ' ', 'g');
begin
  perform public._wajib_peran('admin', 'petugas');
  if p_jk not in ('L', 'P') then raise exception 'Jenis kelamin belum dipilih.'; end if;
  if char_length(v_nama) < 2 or char_length(v_nama) > 100 then raise exception 'Nama lengkap harus 2–100 huruf.'; end if;
  update public.peserta set nama_lengkap = v_nama, jenis_kelamin = p_jk, bidang = public._bidang_bersih(p_bidang) where id = p_peserta;
  if not found then raise exception 'Peserta tidak ditemukan.'; end if;
  perform public._audit('ubah_peserta', p_peserta::text);
end $$;

create or replace function public.admin_reset_pin(p_peserta uuid)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_pin text;
begin
  perform public._wajib_peran('admin', 'petugas');
  v_pin := public._acak_pin();
  update public.peserta
     set pin_hash = crypt(v_pin, gen_salt('bf', 8)), pin_enc = public._enkripsi_pin(v_pin), gagal_login = 0, kunci_sampai = null
   where id = p_peserta;
  if not found then raise exception 'Peserta tidak ditemukan.'; end if;
  delete from public.sesi_peserta where peserta_id = p_peserta;
  perform public._audit('reset_pin', p_peserta::text);
  return json_build_object('pin', v_pin);
end $$;

create or replace function public.admin_daftar_pin()
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas');
  perform public._audit('lihat_pin', null);
  select coalesce(json_object_agg(id, public._dekripsi_pin(pin_enc)), '{}'::json) into v
  from public.peserta where pin_enc is not null;
  return v;
end $$;

create or replace function public.admin_daftar_peserta(p_cari text default '')
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas');
  select coalesce(json_agg(x order by x.nama_lengkap), '[]'::json) into v from (
    select p.id, p.kode, p.nama_lengkap, p.jenis_kelamin, p.bidang,
           (select count(*) from public.skrining s where s.peserta_id = p.id) as jumlah_cek,
           (select max(tanggal) from public.skrining s where s.peserta_id = p.id) as terakhir,
           (p.kunci_sampai is not null and p.kunci_sampai > now()) as terkunci,
           (p.email is not null) as ada_email,
           (p.pin_enc is not null) as pin_tersimpan
    from public.peserta p
    where coalesce(p_cari, '') = ''
       or p.nama_lengkap ilike '%' || p_cari || '%'
       or p.kode ilike '%' || p_cari || '%'
       or coalesce(p.bidang, '') ilike '%' || p_cari || '%'
    order by p.nama_lengkap
    limit 500) x;
  return v;
end $$;

-- =====================================================================
-- KEGIATAN & ABSENSI (petugas)
-- =====================================================================
create or replace function public.admin_simpan_kegiatan(p_id bigint, p_tanggal date, p_nama text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint;
begin
  perform public._wajib_peran('admin', 'petugas');
  if p_tanggal is null then raise exception 'Tanggal kegiatan wajib diisi.'; end if;
  if char_length(trim(coalesce(p_nama, ''))) < 2 then raise exception 'Nama kegiatan wajib diisi.'; end if;
  if exists (select 1 from public.kegiatan where tanggal = p_tanggal and id is distinct from p_id) then
    raise exception 'Sudah ada kegiatan pada tanggal itu.';
  end if;
  if p_id is null then
    insert into public.kegiatan(tanggal, nama, dibuat_oleh) values (p_tanggal, trim(p_nama), auth.uid()) returning id into v_id;
    perform public._audit('tambah_kegiatan', v_id::text);
  else
    update public.kegiatan set tanggal = p_tanggal, nama = trim(p_nama) where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Kegiatan tidak ditemukan.'; end if;
    perform public._audit('ubah_kegiatan', v_id::text);
  end if;
  -- peserta yang sudah diskrining pada tanggal itu otomatis hadir
  insert into public.kehadiran(kegiatan_id, peserta_id, status, sumber, diubah_oleh)
  select distinct v_id, s.peserta_id, 'H', 'skrining', auth.uid() from public.skrining s where s.tanggal = p_tanggal
  on conflict (kegiatan_id, peserta_id) do nothing;
  return json_build_object('id', v_id);
end $$;

create or replace function public.admin_hapus_kegiatan(p_id bigint)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._wajib_peran('admin');
  delete from public.kegiatan where id = p_id;
  perform public._audit('hapus_kegiatan', p_id::text);
end $$;

create or replace function public.admin_daftar_kegiatan()
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json; v_total int;
begin
  perform public._wajib_peran('admin', 'petugas', 'pengurus');
  select count(*) into v_total from public.peserta;
  select coalesce(json_agg(x order by x.tanggal desc), '[]'::json) into v from (
    select k.id, k.tanggal, k.nama, v_total as total,
           count(*) filter (where h.status = 'H') as hadir,
           count(*) filter (where h.status = 'S') as sakit,
           count(*) filter (where h.status = 'I') as izin,
           v_total - count(*) filter (where h.status in ('H','S','I')) as alpa,
           (k.tanggal > public._hari_ini()) as akan_datang
    from public.kegiatan k left join public.kehadiran h on h.kegiatan_id = k.id
    group by k.id) x;
  return v;
end $$;

create or replace function public.admin_absensi(p_kegiatan bigint)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas');
  select coalesce(json_agg(x order by x.nama_lengkap), '[]'::json) into v from (
    select p.id, p.kode, p.nama_lengkap, p.bidang,
           coalesce(h.status, 'A') as status, h.keterangan, h.sumber,
           (h.status is null) as otomatis
    from public.peserta p
    left join public.kehadiran h on h.peserta_id = p.id and h.kegiatan_id = p_kegiatan) x;
  return v;
end $$;

create or replace function public.admin_set_kehadiran(p_kegiatan bigint, p_peserta uuid, p_status text, p_keterangan text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_ket text := nullif(trim(coalesce(p_keterangan, '')), '');
begin
  perform public._wajib_peran('admin', 'petugas');
  if p_status not in ('H','S','I','A') then raise exception 'Status tidak dikenal.'; end if;
  if char_length(v_ket) > 200 then raise exception 'Keterangan maksimal 200 huruf.'; end if;
  if not exists (select 1 from public.kegiatan where id = p_kegiatan) then raise exception 'Kegiatan tidak ditemukan.'; end if;
  if p_status = 'A' and v_ket is null then
    delete from public.kehadiran where kegiatan_id = p_kegiatan and peserta_id = p_peserta;  -- kembali ke Alpa otomatis
  else
    insert into public.kehadiran(kegiatan_id, peserta_id, status, keterangan, sumber, diubah_oleh)
    values (p_kegiatan, p_peserta, p_status, v_ket, 'petugas', auth.uid())
    on conflict (kegiatan_id, peserta_id) do update
      set status = excluded.status, keterangan = excluded.keterangan, sumber = 'petugas', diubah = now(), diubah_oleh = excluded.diubah_oleh;
  end if;
  perform public._audit('absensi_' || p_status, p_kegiatan || ':' || p_peserta);
end $$;

create or replace function public.admin_rekap_kehadiran()
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json; v_n int;
begin
  perform public._wajib_peran('admin', 'petugas', 'pengurus');
  select count(*) into v_n from public.kegiatan where tanggal <= public._hari_ini();
  select coalesce(json_agg(x order by x.alpa desc, x.hadir asc, x.nama_lengkap), '[]'::json) into v from (
    select p.id, p.nama_lengkap, p.bidang, v_n as total,
           count(*) filter (where h.status = 'H') as hadir,
           count(*) filter (where h.status = 'S') as sakit,
           count(*) filter (where h.status = 'I') as izin,
           v_n - count(*) filter (where h.status in ('H','S','I')) as alpa
    from public.peserta p
    left join public.kehadiran h on h.peserta_id = p.id
      and h.kegiatan_id in (select id from public.kegiatan where tanggal <= public._hari_ini())
    group by p.id) x;
  return v;
end $$;

-- =====================================================================
-- PESERTA: data diri (+bidang) & daftar hadir transparan
-- =====================================================================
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
  select json_build_object(
    'ok', true,
    'saya', (select json_build_object(
        'total', count(k.id),
        'hadir', count(*) filter (where h.status = 'H'),
        'sakit', count(*) filter (where h.status = 'S'),
        'izin',  count(*) filter (where h.status = 'I'),
        'alpa',  count(k.id) - count(*) filter (where h.status in ('H','S','I')))
      from public.kegiatan k left join public.kehadiran h on h.kegiatan_id = k.id and h.peserta_id = v_id
      where k.tanggal <= v_hari),
    'berikutnya', (select json_build_object('tanggal', tanggal, 'nama', nama) from public.kegiatan where tanggal > v_hari order by tanggal limit 1),
    'kegiatan', coalesce((select json_agg(kg order by kg.tanggal desc) from (
        select k.id, k.tanggal, k.nama,
               (select json_agg(json_build_object(
                    'nama', p.nama_lengkap, 'bidang', p.bidang,
                    'status', coalesce(h.status, 'A'), 'keterangan', h.keterangan,
                    'otomatis', h.status is null, 'saya', p.id = v_id) order by p.nama_lengkap)
                  from public.peserta p left join public.kehadiran h on h.peserta_id = p.id and h.kegiatan_id = k.id) as daftar
        from public.kegiatan k where k.tanggal <= v_hari order by k.tanggal desc limit 6) kg), '[]'::json)
  ) into v;
  return v;
end $$;

-- =====================================================================
-- HAK PANGGIL
-- =====================================================================
revoke execute on function public._kunci_pin(), public._enkripsi_pin(text), public._dekripsi_pin(bytea),
  public._hadir_dari_skrining(), public._bidang_bersih(text), public._hari_ini() from public, anon, authenticated;
revoke execute on function
  public.admin_tambah_peserta(text, text, boolean, text), public.admin_tambah_peserta(text, text, boolean),
  public.admin_tambah_massal(jsonb, boolean), public.admin_ubah_peserta(uuid, text, text, text),
  public.admin_reset_pin(uuid), public.admin_daftar_pin(), public.admin_daftar_peserta(text),
  public.admin_simpan_kegiatan(bigint, date, text), public.admin_hapus_kegiatan(bigint),
  public.admin_daftar_kegiatan(), public.admin_absensi(bigint), public.admin_set_kehadiran(bigint, uuid, text, text),
  public.admin_rekap_kehadiran(), public.peserta_data(text), public.peserta_absensi(text)
from public;
grant execute on function public.peserta_data(text), public.peserta_absensi(text) to anon, authenticated;
grant execute on function
  public.admin_tambah_peserta(text, text, boolean, text), public.admin_tambah_peserta(text, text, boolean),
  public.admin_tambah_massal(jsonb, boolean), public.admin_ubah_peserta(uuid, text, text, text),
  public.admin_reset_pin(uuid), public.admin_daftar_pin(), public.admin_daftar_peserta(text),
  public.admin_simpan_kegiatan(bigint, date, text), public.admin_hapus_kegiatan(bigint),
  public.admin_daftar_kegiatan(), public.admin_absensi(bigint), public.admin_set_kehadiran(bigint, uuid, text, text),
  public.admin_rekap_kehadiran()
to authenticated;
