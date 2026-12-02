-- Migration 30: salon fotoğraf galerisi (Berke 2026-12-02).
-- Dükkân içi/dışı, logo vb. en çok 8 fotoğraf; salon sayfasında galeri olarak görünür.
-- Dosya: herkese açık "salon-photos" kovası, yol <salon_id>/<rastgele>.webp|jpg (her yüklemede
-- yeni ad). Fotoğraf tarayıcıda yeniden çizilir: EXIF/konum bilgisi gitmez.
-- KVKK: fotoğrafta tanınabilir kişi varsa onayının alındığını sahip kutuyla beyan eder; beyan
-- (kim, ne zaman, metin sürümü) satırda saklanır, fotoğrafla birlikte silinir.
-- Görünürlük: anon yalnız AKTİF salonun satırlarını görür (hazırlık/pasif salon gizli; m29).
-- Yazma: yalnız salon sahibi (owns_salon: aktif ya da hazırlıkta). Berber hesapları yazamaz.

create table if not exists public.salon_photos (
  id               uuid primary key default gen_random_uuid(),
  salon_id         uuid not null references public.salons (id) on delete cascade,
  path             text not null unique,
  sort_order       int  not null default 0 check (sort_order between 0 and 1000),
  consent_at       timestamptz not null default now(),
  consent_version  text not null check (char_length(consent_version) between 1 and 60),
  consent_by       uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  constraint salon_photos_path_chk check (
    path ~ ('^' || salon_id::text || '/[0-9a-z]{8,40}\.(webp|jpg)$')
  )
);
create index if not exists salon_photos_salon_idx on public.salon_photos (salon_id, sort_order);
create index if not exists salon_photos_consent_by_idx on public.salon_photos (consent_by) where consent_by is not null;

alter table public.salon_photos enable row level security;

-- Supabase varsayılan yetkileri yeni tabloya her şeyi verir: geri al, sütun düzeyinde aç.
revoke all on public.salon_photos from anon, authenticated;
grant select (id, salon_id, path, sort_order) on public.salon_photos to anon;
grant select (id, salon_id, path, sort_order, consent_at, consent_version, consent_by, created_at)
  on public.salon_photos to authenticated;
grant insert (salon_id, path, sort_order, consent_version, consent_by) on public.salon_photos to authenticated;
grant update (sort_order) on public.salon_photos to authenticated;
grant delete on public.salon_photos to authenticated;
-- Yönetici işleri (fotoğrafları sahip adına yükleme, temizlik) service role ile.
grant select, insert, update, delete on public.salon_photos to service_role;

drop policy if exists salon_photos_public_select on public.salon_photos;
create policy salon_photos_public_select on public.salon_photos
  for select to anon, authenticated
  using (exists (select 1 from public.salons s where s.id = salon_id and s.active));

drop policy if exists salon_photos_owner_select on public.salon_photos;
create policy salon_photos_owner_select on public.salon_photos
  for select to authenticated
  using ((select public.owns_salon(salon_id)));

drop policy if exists salon_photos_owner_insert on public.salon_photos;
create policy salon_photos_owner_insert on public.salon_photos
  for insert to authenticated
  with check ((select public.owns_salon(salon_id)) and consent_by = (select auth.uid()));

drop policy if exists salon_photos_owner_update on public.salon_photos;
create policy salon_photos_owner_update on public.salon_photos
  for update to authenticated
  using ((select public.owns_salon(salon_id)))
  with check ((select public.owns_salon(salon_id)));

drop policy if exists salon_photos_owner_delete on public.salon_photos;
create policy salon_photos_owner_delete on public.salon_photos
  for delete to authenticated
  using ((select public.owns_salon(salon_id)));

-- En çok 8 fotoğraf. Salon satırı kilitlenir: eşzamanlı iki ekleme sınırı aşamaz.
create or replace function public.salon_photos_limit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.salons where id = new.salon_id for update;
  if (select count(*) from public.salon_photos where salon_id = new.salon_id) >= 8 then
    raise exception 'PHOTO_LIMIT';
  end if;
  return new;
end;
$$;
revoke execute on function public.salon_photos_limit() from public, anon, authenticated;

drop trigger if exists salon_photos_limit on public.salon_photos;
create trigger salon_photos_limit
  before insert on public.salon_photos
  for each row execute function public.salon_photos_limit();

-- Kova: herkese açık okuma (salon sayfası), en çok 500 KB, yalnız webp/jpeg.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('salon-photos', 'salon-photos', true, 512000, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Nesne adı bu salona mı ait ve çağıran salonun sahibi mi? CASE: biçim tutmayan ad uuid'e çevrilmez.
create or replace function public._salon_photo_ok(p_name text)
returns boolean
language sql stable security invoker set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-z]{8,40}\.(webp|jpg)$'
    then public.owns_salon(split_part(p_name, '/', 1)::uuid)
    else false
  end;
$$;
revoke execute on function public._salon_photo_ok(text) from public, anon;
grant execute on function public._salon_photo_ok(text) to authenticated;

-- Herkese açık kovada okuma için politika gerekmez (genel URL). Listeleme/yükleme/silme yalnız sahip.
drop policy if exists salon_photos_owner_select on storage.objects;
create policy salon_photos_owner_select on storage.objects
  for select to authenticated
  using (bucket_id = 'salon-photos' and public._salon_photo_ok(name));
drop policy if exists salon_photos_owner_insert on storage.objects;
create policy salon_photos_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'salon-photos' and public._salon_photo_ok(name));
drop policy if exists salon_photos_owner_delete on storage.objects;
create policy salon_photos_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'salon-photos' and public._salon_photo_ok(name));
