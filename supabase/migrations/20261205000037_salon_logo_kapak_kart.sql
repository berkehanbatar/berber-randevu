-- Ana sayfa salon kartı: arka planda kapak (ilk salon fotoğrafı), baloncukta salon logosu
-- (yoksa onaylı berber fotoğrafı, o da yoksa baş harfler). Berke, 2026-12-05.
--
-- Logo işletme görseli (kişisel veri değil); dosya salon-photos kovasında, salonun klasöründe
-- "logo" + 32 hex adıyla durur: mevcut _salon_photo_ok depolama kuralları (yalnız sahip
-- yükler/siler) aynen geçerli. Kapak: salon sayfasının kapağı (ilk fotoğraf); ama yalnız sahip
-- "fotoğrafta kimse yok" (consent_version ...:kisi-yok) dediyse. Kişili fotoğrafın onayı salon
-- sayfası içindir; ana sayfa kartına taşınmaz (KVKK amaçla sınırlılık).

alter table public.salons add column if not exists logo_path text;

alter table public.salons drop constraint if exists salons_logo_path_check;
alter table public.salons add constraint salons_logo_path_check check (
  logo_path is null
  or (logo_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/logo[0-9a-f]{32}\.(webp|jpg)$'
      and split_part(logo_path, '/', 1) = id::text)
);

grant select (logo_path) on public.salons to anon, authenticated;
grant update (logo_path) on public.salons to authenticated; -- RLS: salons_owner_update (yalnız sahip)

-- Dönüş tipi değiştiği için drop + create (yetkiler aşağıda yeniden verilir).
drop function if exists public.salon_cards();
create function public.salon_cards()
returns table (id uuid, slug text, name text, city text, address text, card_photo_path text,
               avg_stars numeric, n int, cover_path text, logo_path text)
language sql stable security definer set search_path = '' set statement_timeout = '2s'
as $$
  select s.id, s.slug, s.name, s.city, s.address,
         case when b.id is not null
               and b.active
               and b.photo_path is not null
               and b.user_id is not null  -- derinlemesine savunma: hesapsız berberin onayı geçmez
               and s.card_consent_version = public._card_consent_version()
               and b.card_self_consent_version = public._card_consent_version()
              then b.photo_path end,
         case when st.n >= 5 then round(st.ortalama, 1) end,
         case when st.n >= 5 then st.n end,
         case when k.consent_version like '%:kisi-yok' then k.path end,
         s.logo_path
  from public.salons s
  left join public.barbers b on b.id = s.card_barber_id and b.salon_id = s.id
  left join public.salon_rating_stats st on st.salon_id = s.id
  left join lateral (
    select p.path, p.consent_version from public.salon_photos p
    where p.salon_id = s.id
    order by p.sort_order, p.id
    limit 1
  ) k on true
  where s.active
  order by s.name;
$$;

revoke all on function public.salon_cards() from public, anon, authenticated, service_role;
grant execute on function public.salon_cards() to anon, authenticated;
