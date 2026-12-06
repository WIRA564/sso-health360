-- =====================================================================
-- SSO Health360 — Peserta mengganti PIN sendiri
--  * Wajib PIN lama yang benar; 5x salah → akun terkunci 15 menit & sesi
--    lain dikeluarkan (sama seperti login).
--  * PIN baru 6 angka, tidak boleh angka sama semua / berurutan / sama
--    dengan PIN lama.
--  * PIN baru tetap disalin terenkripsi agar petugas bisa membantu bila
--    peserta lupa; peserta diberi tahu hal ini di layar.
--  * pin_diubah & pin_oleh dipakai dashboard petugas untuk menandai
--    "PIN diganti peserta" dan memuat ulang otomatis.
-- =====================================================================

alter table public.peserta
  add column if not exists pin_diubah timestamptz,
  add column if not exists pin_oleh   text not null default 'petugas';
alter table public.peserta drop constraint if exists peserta_pin_oleh_cek;
alter table public.peserta add constraint peserta_pin_oleh_cek check (pin_oleh in ('petugas', 'peserta'));

create or replace function public._pin_lemah(p text)
returns boolean language sql immutable as $$
  select p ~ '^(\d)\1{5}$'
      or position(p in '01234567890') > 0
      or position(p in '09876543210') > 0
$$;

create or replace function public.peserta_ganti_pin(p_token text, p_pin_lama text, p_pin_baru text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; p public.peserta%rowtype; v_tok_hash text := encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then
    return json_build_object('ok', false, 'pesan', 'Sesi berakhir. Silakan masuk lagi.');
  end if;
  select * into p from public.peserta where id = v_id;
  if p.kunci_sampai is not null and p.kunci_sampai > now() then
    return json_build_object('ok', false, 'pesan', 'Terlalu banyak percobaan. Coba lagi 15 menit lagi atau minta petugas membantu.');
  end if;
  if coalesce(p_pin_lama, '') !~ '^[0-9]{6}$' or crypt(p_pin_lama, p.pin_hash) is distinct from p.pin_hash then
    update public.peserta
       set kunci_sampai = case when gagal_login + 1 >= 5 then now() + interval '15 minutes' else kunci_sampai end,
           gagal_login  = case when gagal_login + 1 >= 5 then 0 else gagal_login + 1 end
     where id = v_id;
    if (select kunci_sampai from public.peserta where id = v_id) > now() then
      delete from public.sesi_peserta where peserta_id = v_id;
    end if;
    perform pg_sleep(0.6);
    return json_build_object('ok', false, 'pesan', 'PIN lama salah.');
  end if;
  if coalesce(p_pin_baru, '') !~ '^[0-9]{6}$' then
    return json_build_object('ok', false, 'pesan', 'PIN baru harus 6 angka.');
  end if;
  if p_pin_baru = p_pin_lama then
    return json_build_object('ok', false, 'pesan', 'PIN baru tidak boleh sama dengan PIN lama.');
  end if;
  if public._pin_lemah(p_pin_baru) then
    return json_build_object('ok', false, 'pesan', 'PIN terlalu mudah ditebak (angka sama semua atau berurutan). Pilih PIN lain.');
  end if;
  update public.peserta
     set pin_hash = crypt(p_pin_baru, gen_salt('bf', 8)), pin_enc = public._enkripsi_pin(p_pin_baru),
         pin_diubah = now(), pin_oleh = 'peserta', gagal_login = 0, kunci_sampai = null
   where id = v_id;
  delete from public.sesi_peserta where peserta_id = v_id and token_hash <> v_tok_hash;  -- keluarkan perangkat lain
  insert into public.log_audit(pelaku, aksi, target) values (null, 'ganti_pin_peserta', v_id::text);
  return json_build_object('ok', true);
end $$;

-- PIN yang direset/dibuat petugas → tandai sebagai PIN bawaan petugas
create or replace function public.admin_reset_pin(p_peserta uuid)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_pin text;
begin
  perform public._wajib_peran('admin', 'petugas');
  v_pin := public._acak_pin();
  update public.peserta
     set pin_hash = crypt(v_pin, gen_salt('bf', 8)), pin_enc = public._enkripsi_pin(v_pin),
         pin_diubah = now(), pin_oleh = 'petugas', gagal_login = 0, kunci_sampai = null
   where id = p_peserta;
  if not found then raise exception 'Peserta tidak ditemukan.'; end if;
  delete from public.sesi_peserta where peserta_id = p_peserta;
  perform public._audit('reset_pin', p_peserta::text);
  return json_build_object('pin', v_pin);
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

-- Penanda ringan untuk muat-ulang otomatis dashboard (tanpa data pribadi)
create or replace function public.admin_versi_pin()
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v text;
begin
  perform public._wajib_peran('admin', 'petugas');
  select coalesce(max(pin_diubah)::text, '') || ':' || count(*) into v from public.peserta;
  return v;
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

revoke execute on function public._pin_lemah(text) from public, anon, authenticated;
revoke execute on function public.peserta_ganti_pin(text, text, text), public.admin_versi_pin(),
  public.admin_reset_pin(uuid), public.admin_daftar_peserta(text), public.peserta_data(text) from public;
grant execute on function public.peserta_ganti_pin(text, text, text), public.peserta_data(text) to anon, authenticated;
grant execute on function public.admin_versi_pin(), public.admin_reset_pin(uuid), public.admin_daftar_peserta(text) to authenticated;
