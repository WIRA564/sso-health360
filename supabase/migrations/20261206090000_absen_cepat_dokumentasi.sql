-- =====================================================================
-- SSO Health360 — Absen cepat & dokumentasi kegiatan
--  * admin_absen_cepat: daftar peserta yang dicentang → Hadir; yang
--    sebelumnya Hadir tetapi tidak dicentang → kembali Alpa otomatis.
--    Status Sakit/Izin yang sudah ada tidak diubah.
--  * Dokumentasi: file ASLI (tanpa kompresi) di bucket privat
--    "dokumentasi" (maks 50 MB per file, batas paket gratis Supabase),
--    plus gambar pratinjau kecil untuk slide. Hanya admin/petugas yang
--    boleh mengunggah/menghapus. Peserta melihat & mengunduh lewat
--    Edge Function "galeri" (URL bertanda tangan, berlaku 1 jam).
-- =====================================================================

create or replace function public.admin_absen_cepat(p_kegiatan bigint, p_hadir uuid[])
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_set int; v_lepas int;
begin
  perform public._wajib_peran('admin', 'petugas');
  if not exists (select 1 from public.kegiatan where id = p_kegiatan) then raise exception 'Kegiatan tidak ditemukan.'; end if;
  insert into public.kehadiran(kegiatan_id, peserta_id, status, keterangan, sumber, diubah_oleh)
  select p_kegiatan, p.id, 'H', null, 'petugas', auth.uid()
  from public.peserta p where p.id = any(coalesce(p_hadir, '{}'))
  on conflict (kegiatan_id, peserta_id) do update
    set status = 'H', keterangan = null, sumber = 'petugas', diubah = now(), diubah_oleh = excluded.diubah_oleh
    where public.kehadiran.status <> 'H';
  get diagnostics v_set = row_count;
  delete from public.kehadiran
   where kegiatan_id = p_kegiatan and status = 'H' and not (peserta_id = any(coalesce(p_hadir, '{}')));
  get diagnostics v_lepas = row_count;
  perform public._audit('absen_cepat', p_kegiatan || ':' || coalesce(array_length(p_hadir, 1), 0));
  return json_build_object('hadir', (select count(*) from public.kehadiran where kegiatan_id = p_kegiatan and status = 'H'), 'berubah', v_set, 'dilepas', v_lepas);
end $$;

-- ---------- dokumentasi ----------
create table if not exists public.dokumentasi (
  id          bigint generated always as identity primary key,
  kegiatan_id bigint not null references public.kegiatan(id) on delete cascade,
  path_asli   text not null unique,
  path_pratinjau text not null,
  jenis       text not null check (jenis in ('foto', 'video')),
  nama_file   text not null check (char_length(nama_file) between 1 and 160),
  mime        text not null,
  ukuran      bigint not null check (ukuran > 0 and ukuran <= 52428800),
  lebar       int, tinggi int,
  keterangan  text check (char_length(keterangan) <= 200),
  dibuat      timestamptz not null default now(),
  dibuat_oleh uuid references auth.users(id) on delete set null
);
create index if not exists dokumentasi_kegiatan on public.dokumentasi (kegiatan_id, dibuat);
alter table public.dokumentasi enable row level security;
revoke all on public.dokumentasi from anon, authenticated;

create or replace function public._petugas_aktif()
returns boolean language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from public.petugas where user_id = auth.uid() and peran in ('admin', 'petugas'))
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dokumentasi', 'dokumentasi', false, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "dok petugas unggah" on storage.objects;
drop policy if exists "dok petugas lihat"  on storage.objects;
drop policy if exists "dok petugas hapus"  on storage.objects;
create policy "dok petugas unggah" on storage.objects for insert to authenticated
  with check (bucket_id = 'dokumentasi' and public._petugas_aktif());
create policy "dok petugas lihat" on storage.objects for select to authenticated
  using (bucket_id = 'dokumentasi' and public._petugas_aktif());
create policy "dok petugas hapus" on storage.objects for delete to authenticated
  using (bucket_id = 'dokumentasi' and public._petugas_aktif());

create or replace function public.admin_tambah_dok(p_kegiatan bigint, p_path text, p_pratinjau text, p_jenis text,
  p_nama text, p_mime text, p_ukuran bigint, p_lebar int, p_tinggi int, p_ket text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint;
begin
  perform public._wajib_peran('admin', 'petugas');
  if not exists (select 1 from public.kegiatan where id = p_kegiatan) then raise exception 'Kegiatan tidak ditemukan.'; end if;
  if p_path not like p_kegiatan || '/%' or p_pratinjau not like p_kegiatan || '/%' or p_path like '%..%' or p_pratinjau like '%..%' then
    raise exception 'Lokasi file tidak valid.';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'dokumentasi' and name = p_path) then
    raise exception 'File belum terunggah.';
  end if;
  insert into public.dokumentasi(kegiatan_id, path_asli, path_pratinjau, jenis, nama_file, mime, ukuran, lebar, tinggi, keterangan, dibuat_oleh)
  values (p_kegiatan, p_path, p_pratinjau, p_jenis, p_nama, p_mime, p_ukuran, p_lebar, p_tinggi, nullif(trim(coalesce(p_ket, '')), ''), auth.uid())
  returning id into v_id;
  perform public._audit('tambah_dok', v_id::text);
  return json_build_object('id', v_id);
end $$;

create or replace function public.admin_ubah_ket_dok(p_id bigint, p_ket text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._wajib_peran('admin', 'petugas');
  if char_length(trim(coalesce(p_ket, ''))) > 200 then raise exception 'Keterangan maksimal 200 huruf.'; end if;
  update public.dokumentasi set keterangan = nullif(trim(coalesce(p_ket, '')), '') where id = p_id;
  if not found then raise exception 'Dokumentasi tidak ditemukan.'; end if;
end $$;

create or replace function public.admin_hapus_dok(p_id bigint)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare d public.dokumentasi%rowtype;
begin
  perform public._wajib_peran('admin', 'petugas');
  delete from public.dokumentasi where id = p_id returning * into d;
  if d.id is null then raise exception 'Dokumentasi tidak ditemukan.'; end if;
  perform public._audit('hapus_dok', p_id::text);
  return json_build_object('paths', json_build_array(d.path_asli, d.path_pratinjau));
end $$;

-- kegiatan dihapus → file ikut dibersihkan oleh petugas lewat daftar ini
create or replace function public.admin_dok_yatim()
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas');
  select coalesce(json_agg(o.name), '[]'::json) into v from storage.objects o
  where o.bucket_id = 'dokumentasi'
    and not exists (select 1 from public.dokumentasi d where d.path_asli = o.name or d.path_pratinjau = o.name)
    and o.created_at < now() - interval '1 hour';
  return v;
end $$;

revoke execute on function public._petugas_aktif() from public, anon;
grant execute on function public._petugas_aktif() to authenticated;
revoke execute on function public.admin_absen_cepat(bigint, uuid[]), public.admin_tambah_dok(bigint, text, text, text, text, text, bigint, int, int, text),
  public.admin_ubah_ket_dok(bigint, text), public.admin_hapus_dok(bigint), public.admin_dok_yatim() from public;
grant execute on function public.admin_absen_cepat(bigint, uuid[]), public.admin_tambah_dok(bigint, text, text, text, text, text, bigint, int, int, text),
  public.admin_ubah_ket_dok(bigint, text), public.admin_hapus_dok(bigint), public.admin_dok_yatim() to authenticated;
