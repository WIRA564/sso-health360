-- =====================================================================
-- SSO Health360 — Vote jadwal SSO (minggu ke-1..4) & ulasan kegiatan
--  * polling: satu per bulan; petugas membuka/menutup. Peserta memilih
--    minggu ke-1..4 + komentar (bisa diubah selama polling dibuka).
--    Jumlah suara terlihat semua peserta; komentar hanya untuk petugas.
--  * ulasan: bintang 1–5 + kritik & saran untuk kegiatan yang sudah
--    berlangsung (maks. 60 hari ke belakang). Bisa dikirim tanpa nama
--    (petugas tidak melihat nama pengirim).
-- =====================================================================

create table if not exists public.polling (
  id          bigint generated always as identity primary key,
  bulan       date not null unique check (extract(day from bulan) = 1),
  buka        boolean not null default true,
  dibuat      timestamptz not null default now(),
  dibuat_oleh uuid references auth.users(id) on delete set null
);
create table if not exists public.suara (
  polling_id bigint not null references public.polling(id) on delete cascade,
  peserta_id uuid   not null references public.peserta(id) on delete cascade,
  minggu     int    not null check (minggu between 1 and 4),
  komentar   text   check (char_length(komentar) <= 300),
  diubah     timestamptz not null default now(),
  primary key (polling_id, peserta_id)
);
create table if not exists public.ulasan (
  kegiatan_id  bigint not null references public.kegiatan(id) on delete cascade,
  peserta_id   uuid   not null references public.peserta(id) on delete cascade,
  bintang      int    not null check (bintang between 1 and 5),
  kritik_saran text   check (char_length(kritik_saran) <= 500),
  anonim       boolean not null default false,
  diubah       timestamptz not null default now(),
  primary key (kegiatan_id, peserta_id)
);
alter table public.polling enable row level security;
alter table public.suara   enable row level security;
alter table public.ulasan  enable row level security;
revoke all on public.polling, public.suara, public.ulasan from anon, authenticated;

-- ---------- bantu: rekap polling ----------
create or replace function public._rekap_polling(p_id bigint)
returns json language sql stable security definer set search_path = public, extensions as $$
  select json_build_object(
    'id', pl.id, 'bulan', pl.bulan, 'buka', pl.buka,
    'total', (select count(*) from public.suara s where s.polling_id = pl.id),
    'jumlah', (select json_agg(coalesce(c.n, 0) order by g.m) from generate_series(1, 4) g(m)
               left join (select minggu, count(*) n from public.suara where polling_id = pl.id group by minggu) c on c.minggu = g.m))
  from public.polling pl where pl.id = p_id
$$;

-- =====================================================================
-- PESERTA
-- =====================================================================
create or replace function public.peserta_interaksi(p_token text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_hari date := public._hari_ini(); v_pol bigint; v_keg record; v json;
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then
    return json_build_object('ok', false, 'pesan', 'Sesi berakhir. Silakan masuk lagi.');
  end if;
  select id into v_pol from public.polling
   where buka and bulan >= date_trunc('month', v_hari)::date
   order by bulan limit 1;
  select k.id, k.tanggal, k.nama, (select count(*) from public.kegiatan k2 where k2.tanggal <= k.tanggal) as no
    into v_keg
    from public.kegiatan k where k.tanggal <= v_hari and k.tanggal >= v_hari - 60
    order by k.tanggal desc limit 1;
  select json_build_object(
    'ok', true,
    'polling', case when v_pol is null then null else (
      select (public._rekap_polling(v_pol)::jsonb || jsonb_build_object(
        'pilihan_saya', s.minggu, 'komentar_saya', s.komentar))::json
      from (select 1) x left join public.suara s on s.polling_id = v_pol and s.peserta_id = v_id) end,
    'kegiatan', case when v_keg.id is null then null else json_build_object(
      'id', v_keg.id, 'no', v_keg.no, 'tanggal', v_keg.tanggal, 'nama', v_keg.nama,
      'bintang_saya', u.bintang, 'kritik_saran_saya', u.kritik_saran, 'anonim_saya', u.anonim) end
  ) into v
  from (select 1) x left join public.ulasan u on u.kegiatan_id = v_keg.id and u.peserta_id = v_id;
  return v;
end $$;

create or replace function public.peserta_vote(p_token text, p_polling bigint, p_minggu int, p_komentar text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_kom text := nullif(trim(coalesce(p_komentar, '')), '');
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then return json_build_object('ok', false, 'pesan', 'Sesi berakhir. Silakan masuk lagi.'); end if;
  if not exists (select 1 from public.polling where id = p_polling and buka) then
    return json_build_object('ok', false, 'pesan', 'Vote ini sudah ditutup.');
  end if;
  if p_minggu is null or p_minggu not between 1 and 4 then return json_build_object('ok', false, 'pesan', 'Pilih minggu ke-1 sampai ke-4.'); end if;
  if char_length(v_kom) > 300 then return json_build_object('ok', false, 'pesan', 'Komentar maksimal 300 huruf.'); end if;
  insert into public.suara(polling_id, peserta_id, minggu, komentar) values (p_polling, v_id, p_minggu, v_kom)
  on conflict (polling_id, peserta_id) do update set minggu = excluded.minggu, komentar = excluded.komentar, diubah = now();
  return json_build_object('ok', true, 'polling', public._rekap_polling(p_polling));
end $$;

create or replace function public.peserta_ulas(p_token text, p_kegiatan bigint, p_bintang int, p_kritik text, p_anonim boolean)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_hari date := public._hari_ini(); v_kr text := nullif(trim(coalesce(p_kritik, '')), '');
begin
  v_id := public._peserta_dari_token(p_token);
  if v_id is null then return json_build_object('ok', false, 'pesan', 'Sesi berakhir. Silakan masuk lagi.'); end if;
  if not exists (select 1 from public.kegiatan where id = p_kegiatan and tanggal <= v_hari and tanggal >= v_hari - 60) then
    return json_build_object('ok', false, 'pesan', 'Kegiatan ini belum bisa atau sudah tidak bisa dinilai.');
  end if;
  if p_bintang is null or p_bintang not between 1 and 5 then return json_build_object('ok', false, 'pesan', 'Pilih 1 sampai 5 bintang.'); end if;
  if char_length(v_kr) > 500 then return json_build_object('ok', false, 'pesan', 'Kritik & saran maksimal 500 huruf.'); end if;
  insert into public.ulasan(kegiatan_id, peserta_id, bintang, kritik_saran, anonim)
  values (p_kegiatan, v_id, p_bintang, v_kr, coalesce(p_anonim, false))
  on conflict (kegiatan_id, peserta_id) do update
    set bintang = excluded.bintang, kritik_saran = excluded.kritik_saran, anonim = excluded.anonim, diubah = now();
  return json_build_object('ok', true);
end $$;

-- =====================================================================
-- PETUGAS
-- =====================================================================
create or replace function public.admin_buat_polling(p_bulan date)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint; v_b date := date_trunc('month', p_bulan)::date;
begin
  perform public._wajib_peran('admin', 'petugas');
  if p_bulan is null then raise exception 'Pilih bulan.'; end if;
  if v_b < date_trunc('month', public._hari_ini())::date then raise exception 'Bulan sudah lewat.'; end if;
  if exists (select 1 from public.polling where bulan = v_b) then raise exception 'Vote untuk bulan itu sudah ada.'; end if;
  insert into public.polling(bulan, dibuat_oleh) values (v_b, auth.uid()) returning id into v_id;
  perform public._audit('buat_polling', v_id::text);
  return json_build_object('id', v_id);
end $$;

create or replace function public.admin_atur_polling(p_id bigint, p_buka boolean)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._wajib_peran('admin', 'petugas');
  update public.polling set buka = coalesce(p_buka, false) where id = p_id;
  if not found then raise exception 'Vote tidak ditemukan.'; end if;
  perform public._audit(case when p_buka then 'buka_polling' else 'tutup_polling' end, p_id::text);
end $$;

create or replace function public.admin_hapus_polling(p_id bigint)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._wajib_peran('admin');
  delete from public.polling where id = p_id;
  perform public._audit('hapus_polling', p_id::text);
end $$;

create or replace function public.admin_hasil_polling()
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas', 'pengurus');
  select coalesce(json_agg((public._rekap_polling(pl.id)::jsonb || jsonb_build_object(
      'peserta_total', (select count(*) from public.peserta),
      'komentar', coalesce((select json_agg(json_build_object('nama', p.nama_lengkap, 'bidang', p.bidang, 'minggu', s.minggu, 'komentar', s.komentar, 'waktu', s.diubah) order by s.diubah desc)
                            from public.suara s join public.peserta p on p.id = s.peserta_id
                            where s.polling_id = pl.id and s.komentar is not null), '[]'::json),
      'kegiatan_bulan_ini', (select json_build_object('tanggal', k.tanggal, 'nama', k.nama) from public.kegiatan k
                             where date_trunc('month', k.tanggal)::date = pl.bulan order by k.tanggal limit 1)
    ))::json order by pl.bulan desc), '[]'::json) into v
  from public.polling pl;
  return v;
end $$;

create or replace function public.admin_ulasan()
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas', 'pengurus');
  select coalesce(json_agg(x order by x.tanggal desc), '[]'::json) into v from (
    select k.id, k.tanggal, k.nama,
           (select count(*) from public.kegiatan k2 where k2.tanggal <= k.tanggal) as no,
           count(u.*) as jumlah,
           round(avg(u.bintang)::numeric, 2) as rata,
           (select json_agg(coalesce(c.n, 0) order by g.b) from generate_series(1, 5) g(b)
              left join (select bintang, count(*) n from public.ulasan where kegiatan_id = k.id group by bintang) c on c.bintang = g.b) as sebaran,
           (select count(*) from public.kehadiran h where h.kegiatan_id = k.id and h.status = 'H') as hadir,
           coalesce((select json_agg(json_build_object(
                      'nama', case when u2.anonim then null else p.nama_lengkap end,
                      'bidang', case when u2.anonim then null else p.bidang end,
                      'bintang', u2.bintang, 'kritik_saran', u2.kritik_saran, 'waktu', u2.diubah) order by u2.diubah desc)
                     from public.ulasan u2 join public.peserta p on p.id = u2.peserta_id
                     where u2.kegiatan_id = k.id and u2.kritik_saran is not null), '[]'::json) as masukan
    from public.kegiatan k left join public.ulasan u on u.kegiatan_id = k.id
    where k.tanggal <= public._hari_ini()
    group by k.id) x;
  return v;
end $$;

-- =====================================================================
-- HAK PANGGIL
-- =====================================================================
revoke execute on function public._rekap_polling(bigint) from public, anon, authenticated;
revoke execute on function public.peserta_interaksi(text), public.peserta_vote(text, bigint, int, text),
  public.peserta_ulas(text, bigint, int, text, boolean), public.admin_buat_polling(date),
  public.admin_atur_polling(bigint, boolean), public.admin_hapus_polling(bigint),
  public.admin_hasil_polling(), public.admin_ulasan() from public;
grant execute on function public.peserta_interaksi(text), public.peserta_vote(text, bigint, int, text),
  public.peserta_ulas(text, bigint, int, text, boolean) to anon, authenticated;
grant execute on function public.admin_buat_polling(date), public.admin_atur_polling(bigint, boolean),
  public.admin_hapus_polling(bigint), public.admin_hasil_polling(), public.admin_ulasan() to authenticated;
