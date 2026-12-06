-- Lingkar lengan atas (LiLA): untuk memilih ukuran manset tensi yang tepat
-- dan sebagai indikator status gizi (risiko KEK).
alter table public.skrining add column if not exists lingkar_lengan_cm numeric(4,1)
  check (lingkar_lengan_cm between 10 and 70);

create or replace function public.admin_simpan_skrining(p_peserta uuid, p_data jsonb)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  perform public._wajib_peran('admin', 'petugas');
  insert into public.skrining(peserta_id, tanggal, sistolik, diastolik, nadi, berat_kg, tinggi_cm,
                              lingkar_pinggang_cm, lingkar_lengan_cm, parq_ada_ya, status_olahraga, catatan_untuk_peserta, diinput_oleh)
  values (p_peserta,
          coalesce(nullif(p_data->>'tanggal', '')::date, current_date),
          (p_data->>'sistolik')::int,
          (p_data->>'diastolik')::int,
          nullif(p_data->>'nadi', '')::int,
          nullif(p_data->>'berat_kg', '')::numeric,
          nullif(p_data->>'tinggi_cm', '')::numeric,
          nullif(p_data->>'lingkar_pinggang_cm', '')::numeric,
          nullif(p_data->>'lingkar_lengan_cm', '')::numeric,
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
    select id, tanggal, sistolik, diastolik, nadi, berat_kg, tinggi_cm, lingkar_pinggang_cm, lingkar_lengan_cm,
           parq_ada_ya, status_olahraga, catatan_untuk_peserta, dibuat
    from public.skrining where peserta_id = p_peserta) x;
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
