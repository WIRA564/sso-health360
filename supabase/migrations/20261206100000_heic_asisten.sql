-- =====================================================================
-- SSO Health360 — Foto HEIC iPhone & Asisten SSO (AI)
--  * HEIC/HEIF diterima. File asli HEIC tetap disimpan; browser membuat
--    salinan JPG resolusi penuh (path_jpg) agar bisa dibuka di semua HP.
--  * ai_pakai: hitungan pesan Asisten per peserta per hari (batas kuota).
--    Isi percakapan TIDAK disimpan.
-- =====================================================================

update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
                                  'video/mp4', 'video/quicktime', 'video/webm']
 where id = 'dokumentasi';

alter table public.dokumentasi
  add column if not exists path_jpg   text,
  add column if not exists ukuran_jpg bigint;

create or replace function public.admin_tambah_dok2(p_kegiatan bigint, p_path text, p_pratinjau text, p_jpg text, p_jenis text,
  p_nama text, p_mime text, p_ukuran bigint, p_ukuran_jpg bigint, p_lebar int, p_tinggi int, p_ket text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint;
begin
  perform public._wajib_peran('admin', 'petugas');
  if p_jenis not in ('foto', 'video') then raise exception 'Jenis file tidak dikenal.'; end if;
  if not exists (select 1 from public.kegiatan where id = p_kegiatan) then raise exception 'Kegiatan tidak ditemukan.'; end if;
  if p_path not like p_kegiatan || '/%' or p_pratinjau not like p_kegiatan || '/%' or (p_jpg is not null and p_jpg not like p_kegiatan || '/%')
     or p_path like '%..%' or p_pratinjau like '%..%' or coalesce(p_jpg, '') like '%..%' then
    raise exception 'Lokasi file tidak valid.';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'dokumentasi' and name = p_path)
     or (p_jpg is not null and not exists (select 1 from storage.objects where bucket_id = 'dokumentasi' and name = p_jpg)) then
    raise exception 'File belum terunggah.';
  end if;
  insert into public.dokumentasi(kegiatan_id, path_asli, path_pratinjau, path_jpg, jenis, nama_file, mime, ukuran, ukuran_jpg, lebar, tinggi, keterangan, dibuat_oleh)
  values (p_kegiatan, p_path, p_pratinjau, p_jpg, p_jenis, p_nama, p_mime, p_ukuran, p_ukuran_jpg, p_lebar, p_tinggi, nullif(trim(coalesce(p_ket, '')), ''), auth.uid())
  returning id into v_id;
  perform public._audit('tambah_dok', v_id::text);
  return json_build_object('id', v_id);
end $$;

create or replace function public.admin_hapus_dok(p_id bigint)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare d public.dokumentasi%rowtype;
begin
  perform public._wajib_peran('admin', 'petugas');
  delete from public.dokumentasi where id = p_id returning * into d;
  if d.id is null then raise exception 'Dokumentasi tidak ditemukan.'; end if;
  perform public._audit('hapus_dok', p_id::text);
  return json_build_object('paths', (select json_agg(x) from unnest(array[d.path_asli, d.path_pratinjau, d.path_jpg]) x where x is not null));
end $$;

create or replace function public.admin_dok_yatim()
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v json;
begin
  perform public._wajib_peran('admin', 'petugas');
  select coalesce(json_agg(o.name), '[]'::json) into v from storage.objects o
  where o.bucket_id = 'dokumentasi'
    and not exists (select 1 from public.dokumentasi d where o.name in (d.path_asli, d.path_pratinjau, coalesce(d.path_jpg, '')))
    and o.created_at < now() - interval '1 hour';
  return v;
end $$;

create table if not exists public.ai_pakai (
  peserta_id uuid not null references public.peserta(id) on delete cascade,
  tanggal    date not null,
  jumlah     int  not null default 0,
  primary key (peserta_id, tanggal)
);
alter table public.ai_pakai enable row level security;
revoke all on public.ai_pakai from anon, authenticated;

revoke execute on function public.admin_tambah_dok2(bigint, text, text, text, text, text, text, bigint, bigint, int, int, text) from public;
grant execute on function public.admin_tambah_dok2(bigint, text, text, text, text, text, text, bigint, bigint, int, int, text) to authenticated;
