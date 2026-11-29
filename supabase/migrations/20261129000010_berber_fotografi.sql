-- Berber fotoğrafı (isteğe bağlı). Dosya Supabase Storage'da, herkese açık "barber-photos" kovasında.
-- Yol: <salon_id>/<barber_id>/<rastgele>.webp|jpg — her yüklemede yeni ad (önbellek sorunu olmasın),
-- eskisi uygulama tarafından silinir. Fotoğraf tarayıcıda yeniden çizilir: EXIF/konum bilgisi gitmez.
-- KVKK: yüklemeden önce sahip "berberin onayını aldım" kutusunu işaretler (panel).

alter table public.barbers add column photo_path text;
alter table public.barbers add constraint barbers_photo_path_chk check (
  photo_path is null
  or photo_path ~ ('^' || salon_id::text || '/' || id::text || '/[0-9a-z]{8,40}\.(webp|jpg)$')
);

-- Onay kaydı: kim (salon sahibi), ne zaman, hangi metin sürümüyle. Fotoğrafla birlikte dolar/boşalır.
alter table public.barbers
  add column photo_consent_at timestamptz,
  add column photo_consent_version text check (char_length(photo_consent_version) <= 60),
  add column photo_consent_by uuid references auth.users (id) on delete set null;
alter table public.barbers add constraint barbers_photo_consent_chk check (
  photo_path is null
  or (photo_consent_at is not null and photo_consent_version is not null)
);

-- anon yalnız yolu görür; onay alanları yalnız sahibe (authenticated tablo select'i, RLS ile).
grant select (photo_path) on public.barbers to anon;
grant update (photo_path, photo_consent_at, photo_consent_version, photo_consent_by) on public.barbers to authenticated;

-- Kova: herkese açık okuma (salon sayfası), en çok 200 KB, yalnız webp/jpeg.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('barber-photos', 'barber-photos', true, 204800, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Nesne adı bu salonun bu berberine mi ait ve çağıran salonun sahibi mi?
-- CASE sırası garantili: biçim tutmayan ad uuid'e çevrilmeye çalışılmaz.
create or replace function public._barber_photo_ok(p_name text)
returns boolean
language sql stable security invoker set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-z]{8,40}\.(webp|jpg)$'
    then public.owns_salon(split_part(p_name, '/', 1)::uuid)
      and exists (
        select 1 from public.barbers b
        where b.id = split_part(p_name, '/', 2)::uuid
          and b.salon_id = split_part(p_name, '/', 1)::uuid
      )
    else false
  end;
$$;

revoke execute on function public._barber_photo_ok(text) from public, anon;
grant execute on function public._barber_photo_ok(text) to authenticated;

-- Herkese açık kovada okuma için politika gerekmez (genel URL). Listeleme/silme yalnız sahip.
create policy barber_photos_owner_select on storage.objects
  for select to authenticated
  using (bucket_id = 'barber-photos' and public._barber_photo_ok(name));
create policy barber_photos_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'barber-photos' and public._barber_photo_ok(name));
create policy barber_photos_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'barber-photos' and public._barber_photo_ok(name));
