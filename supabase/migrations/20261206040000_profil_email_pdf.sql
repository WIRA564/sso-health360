-- =====================================================================
-- SSO Health360 — Profil peserta (foto + email) & kiriman PDF hasil
--  * Foto disimpan sebagai data-URL JPEG kecil (dipotong & dikecilkan
--    di HP peserta, maks ±110 KB). Formatnya diperiksa ketat di sini.
--  * Email hanya disimpan bila peserta mencentang persetujuan; peserta
--    bisa menghapusnya kapan saja dari halaman Profil.
--  * PDF dibuat & dikirim oleh Edge Function "kirim-hasil" (service role).
--    Setiap kiriman tercatat di log_email (dipakai juga untuk batas kirim).
-- =====================================================================

alter table public.peserta
  add column if not exists email           text,
  add column if not exists email_setuju_at timestamptz,
  add column if not exists foto            text;

alter table public.peserta drop constraint if exists peserta_email_cek;
alter table public.peserta add constraint peserta_email_cek check (
  email is null or (char_length(email) <= 254 and email ~* '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$')
);
alter table public.peserta drop constraint if exists peserta_foto_cek;
alter table public.peserta add constraint peserta_foto_cek check (
  foto is null or (char_length(foto) <= 150000 and foto ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$')
);

create table if not exists public.log_email (
  id          bigint generated always as identity primary key,
  waktu       timestamptz not null default now(),
  peserta_id  uuid references public.peserta(id) on delete cascade,
  skrining_id uuid references public.skrining(id) on delete set null,
  pemicu      text not null check (pemicu in ('petugas','peserta')),
  status      text not null,
  keterangan  text
);
create index if not exists log_email_peserta_waktu on public.log_email (peserta_id, waktu desc);
alter table public.log_email enable row level security;
revoke all on public.log_email from anon, authenticated;

-- ---------------------------------------------------------------------
-- Data peserta (ditambah email & foto)
-- ---------------------------------------------------------------------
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

create or replace function public.peserta_simpan_email(p_token text, p_email text, p_setuju boolean)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then
    return json_build_object('ok', false, 'pesan', 'Sesi berakhir. Silakan masuk lagi.');
  end if;
  if v_email is null then
    update public.peserta set email = null, email_setuju_at = null where id = v_id;
    return json_build_object('ok', true, 'email', null);
  end if;
  if p_setuju is not true then
    return json_build_object('ok', false, 'pesan', 'Centang persetujuan pengiriman hasil ke email terlebih dahulu.');
  end if;
  if char_length(v_email) > 254 or v_email !~* '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then
    return json_build_object('ok', false, 'pesan', 'Format email belum benar. Contoh: nama@gmail.com');
  end if;
  update public.peserta set email = v_email, email_setuju_at = now() where id = v_id;
  return json_build_object('ok', true, 'email', v_email);
end $$;

create or replace function public.peserta_simpan_foto(p_token text, p_foto text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then
    return json_build_object('ok', false, 'pesan', 'Sesi berakhir. Silakan masuk lagi.');
  end if;
  if p_foto is not null and (char_length(p_foto) > 150000
      or p_foto !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$') then
    return json_build_object('ok', false, 'pesan', 'Foto tidak valid atau terlalu besar. Coba foto lain.');
  end if;
  update public.peserta set foto = p_foto where id = v_id;
  return json_build_object('ok', true);
end $$;

-- Daftar peserta untuk petugas: tambah penanda email (tanpa menampilkan alamatnya)
create or replace function public.admin_daftar_peserta(p_cari text default '')
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas');
  select coalesce(json_agg(x order by x.nama_lengkap), '[]'::json) into v from (
    select p.id, p.kode, p.nama_lengkap, p.jenis_kelamin,
           (select count(*) from public.skrining s where s.peserta_id = p.id) as jumlah_cek,
           (select max(tanggal) from public.skrining s where s.peserta_id = p.id) as terakhir,
           (p.kunci_sampai is not null and p.kunci_sampai > now()) as terkunci,
           (p.email is not null) as ada_email
    from public.peserta p
    where coalesce(p_cari, '') = ''
       or p.nama_lengkap ilike '%' || p_cari || '%'
       or p.kode ilike '%' || p_cari || '%'
    order by p.nama_lengkap
    limit 500) x;
  return v;
end $$;

revoke execute on function public.peserta_simpan_email(text, text, boolean) from public;
revoke execute on function public.peserta_simpan_foto(text, text) from public;
grant execute on function
  public.peserta_data(text),
  public.peserta_simpan_email(text, text, boolean),
  public.peserta_simpan_foto(text, text)
to anon, authenticated;
grant execute on function public.admin_daftar_peserta(text) to authenticated;
