-- =====================================================================
-- Bot balas otomatis WhatsApp: basis pengetahuan, kunci ekstensi, log, setelan
-- =====================================================================
create table if not exists public.pengetahuan (
  id      bigint generated always as identity primary key,
  topik   text not null check (char_length(topik) between 2 and 120),
  isi     text not null check (char_length(isi) between 2 and 6000),
  aktif   boolean not null default true,
  diubah  timestamptz not null default now()
);
create table if not exists public.bot_kunci (
  id          bigint generated always as identity primary key,
  hash        text not null unique,
  aktif       boolean not null default true,
  dibuat      timestamptz not null default now(),
  dibuat_oleh uuid,
  dipakai     timestamptz
);
create table if not exists public.bot_log (
  id         bigint generated always as identity primary key,
  waktu      timestamptz not null default now(),
  no_wa      text,
  nama       text,
  pertanyaan text,
  jawaban    text,
  status     text not null check (status in ('dijawab', 'diteruskan', 'diabaikan', 'uji', 'selesai'))
);
create index if not exists bot_log_waktu on public.bot_log (waktu desc);
create table if not exists public.bot_setelan (
  id            int primary key default 1 check (id = 1),
  nama_bot      text not null default 'Asisten SSO',
  tanda_tangan  text not null default '— 🤖 Asisten SSO (balasan otomatis)',
  jam_mulai     time not null default '06:00',
  jam_selesai   time not null default '22:00',
  hanya_anggota boolean not null default true,
  pesan_teruskan text not null default 'Pertanyaanmu sudah kuteruskan ke panitia ya, nanti dibalas langsung 🙏',
  diubah        timestamptz not null default now()
);
insert into public.bot_setelan (id) values (1) on conflict do nothing;
alter table public.pengetahuan enable row level security;
alter table public.bot_kunci enable row level security;
alter table public.bot_log enable row level security;
alter table public.bot_setelan enable row level security;
revoke all on public.pengetahuan, public.bot_kunci, public.bot_log, public.bot_setelan from anon, authenticated;

create or replace function public.admin_daftar_pengetahuan()
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas');
  select coalesce(json_agg(x order by x.aktif desc, x.diubah desc), '[]'::json) into v from (select * from public.pengetahuan) x;
  return v;
end $$;

create or replace function public.admin_simpan_pengetahuan(p_id bigint, p_topik text, p_isi text, p_aktif boolean)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint;
begin
  perform public._wajib_peran('admin', 'petugas');
  if char_length(trim(coalesce(p_topik, ''))) < 2 then raise exception 'Isi topik (minimal 2 huruf).'; end if;
  if char_length(trim(coalesce(p_isi, ''))) < 2 then raise exception 'Isi pengetahuan masih kosong.'; end if;
  if p_id is null then
    insert into public.pengetahuan(topik, isi, aktif) values (trim(p_topik), trim(p_isi), coalesce(p_aktif, true)) returning id into v_id;
  else
    update public.pengetahuan set topik = trim(p_topik), isi = trim(p_isi), aktif = coalesce(p_aktif, true), diubah = now() where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Topik tidak ditemukan.'; end if;
  end if;
  perform public._audit('simpan_pengetahuan', v_id::text);
  return json_build_object('id', v_id);
end $$;

create or replace function public.admin_hapus_pengetahuan(p_id bigint)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._wajib_peran('admin', 'petugas');
  delete from public.pengetahuan where id = p_id;
  perform public._audit('hapus_pengetahuan', p_id::text);
end $$;

-- Kunci untuk ekstensi: teks asli hanya dikembalikan sekali, yang disimpan hanya hash-nya.
create or replace function public.admin_buat_kunci_bot()
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_kunci text := 'ssobot_' || encode(extensions.gen_random_bytes(24), 'hex');
begin
  perform public._wajib_peran('admin', 'petugas');
  update public.bot_kunci set aktif = false where aktif;
  insert into public.bot_kunci(hash, dibuat_oleh) values (encode(extensions.digest(v_kunci, 'sha256'), 'hex'), auth.uid());
  perform public._audit('buat_kunci_bot', null);
  return json_build_object('kunci', v_kunci);
end $$;

create or replace function public.admin_cabut_kunci_bot()
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._wajib_peran('admin', 'petugas');
  update public.bot_kunci set aktif = false where aktif;
  perform public._audit('cabut_kunci_bot', null);
end $$;

create or replace function public.admin_setelan_bot()
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas');
  select json_build_object('setelan', (select row_to_json(s) from public.bot_setelan s where id = 1),
    'kunci_aktif', exists (select 1 from public.bot_kunci where aktif),
    'kunci_dipakai', (select max(dipakai) from public.bot_kunci where aktif),
    'log', coalesce((select json_agg(l order by l.waktu desc) from (select * from public.bot_log where status <> 'uji' order by waktu desc limit 60) l), '[]'::json)) into v;
  return v;
end $$;

create or replace function public.admin_simpan_setelan_bot(p_data jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._wajib_peran('admin', 'petugas');
  update public.bot_setelan set
    nama_bot = left(coalesce(nullif(trim(p_data->>'nama_bot'), ''), 'Asisten SSO'), 40),
    tanda_tangan = left(coalesce(trim(p_data->>'tanda_tangan'), ''), 80),
    jam_mulai = coalesce(nullif(p_data->>'jam_mulai', '')::time, '06:00'),
    jam_selesai = coalesce(nullif(p_data->>'jam_selesai', '')::time, '22:00'),
    hanya_anggota = coalesce((p_data->>'hanya_anggota')::boolean, true),
    pesan_teruskan = left(coalesce(nullif(trim(p_data->>'pesan_teruskan'), ''), 'Pertanyaanmu sudah kuteruskan ke panitia ya 🙏'), 300),
    diubah = now()
  where id = 1;
  perform public._audit('setelan_bot', null);
end $$;

create or replace function public.admin_tandai_log_bot(p_id bigint)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._wajib_peran('admin', 'petugas');
  update public.bot_log set status = 'selesai' where id = p_id and status = 'diteruskan';
end $$;

revoke execute on function public.admin_daftar_pengetahuan(), public.admin_simpan_pengetahuan(bigint, text, text, boolean), public.admin_hapus_pengetahuan(bigint),
  public.admin_buat_kunci_bot(), public.admin_cabut_kunci_bot(), public.admin_setelan_bot(), public.admin_simpan_setelan_bot(jsonb), public.admin_tandai_log_bot(bigint) from public, anon;
grant execute on function public.admin_daftar_pengetahuan(), public.admin_simpan_pengetahuan(bigint, text, text, boolean), public.admin_hapus_pengetahuan(bigint),
  public.admin_buat_kunci_bot(), public.admin_cabut_kunci_bot(), public.admin_setelan_bot(), public.admin_simpan_setelan_bot(jsonb), public.admin_tandai_log_bot(bigint) to authenticated;
