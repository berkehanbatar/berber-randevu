-- Salon kartı puan eşiği 10 -> 5 tekil puan (Berke kararı, 2026-12-02; podyum eşiğiyle aynı).
-- Gövde m22'deki salon_cards ile birebir aynı, yalnız eşik değişti. İmza ve dönüş tipi aynı olduğu
-- için create or replace: mevcut yetkiler (yalnız anon + authenticated) korunur; yine de aşağıda
-- açıkça yeniden yazılır (idempotent).
-- KVKK notu: eşik düştükçe az puanlı salonda tek puan dolaylı çıkarılabilir; aydınlatma metni bunu
-- açıkça söyler (metinler.ts "Puanların yayımlanması").
create or replace function public.salon_cards()
returns table (id uuid, slug text, name text, city text, address text, card_photo_path text,
               avg_stars numeric, n int)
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
         case when st.n >= 5 then st.n end
  from public.salons s
  left join public.barbers b on b.id = s.card_barber_id and b.salon_id = s.id
  left join public.salon_rating_stats st on st.salon_id = s.id
  where s.active
  order by s.name;
$$;

revoke all on function public.salon_cards() from public, anon, authenticated, service_role;
grant execute on function public.salon_cards() to anon, authenticated;
