-- Migration 26: pasif salonun panel hesapları (Berke 2026-12-02).
-- Sorun: owns_salon (m1) salons.active'e bakmıyordu. Salon pasife alınınca sahibi panele girip
-- randevu ekleyebiliyor/iptal edebiliyor, müşteri ad-telefonlarını okuyabiliyor, berber/hizmet/
-- fiyat/saat yazabiliyordu. Berber tarafı zaten kapalıydı (is_my_barber m12'den beri b.active ve
-- s.active ister).
--
-- Karar: pasif salonun sahibi panelde hiçbir veri okuyamaz/yazamaz. owns_salon aktif salon ister;
-- bütün sahip RLS politikaları, panel_* RPC'leri ve fotoğraf kovası politikası (_barber_photo_ok)
-- bu tek fonksiyona bağlı olduğundan hepsi birlikte kapanır. Bu, iki eski kabulü geri alır:
--   * m19 panel_mark_attendance yorumu: "pasif salonun sahibi de işaretleyebilir" (artık
--     NOT_CHANGEABLE; m19_geldi_gecmis_test.sql 7. adım buna göre güncellendi),
--   * m23 panel_set_salon_location yorumu: "pasif salonun sahibi konumunu değiştirebilir,
--     zararsız" (artık NOT_OWNER). Tutarlılık için istisna bırakılmadı: pasif salon tamamen
--     dondurulur, değişiklik yöneticinin (service role) işidir.
-- Auth hesapları SİLİNMEZ: salon yeniden aktif olunca sahip ve berberler aynı hesapla döner.
-- Pasif salonu yönetici service role ile açar/kapatır (owns_salon'a bağlı değil).
--
-- panel_me: sahip satırı zaten active=false ile dönüyordu. Berber satırı artık pasif salon/pasif
-- berber kaydında da döner, active = (berber aktif ve salon aktif). Uygulama (lib/panel.ts)
-- active=false görünce paneli açmaz, "pasif" uyarısını gösterir. panel_me yalnız oturumdakinin
-- kendi kimliğini döndürür; veri erişimi yine is_my_barber'a bağlı ve o aktiflik ister.
--
-- Uygulama da reddeder (lib/panel.ts panelOturumu): service role kullanan action'lar
-- (berber hesabı açma, hesap e-postaları, şifre bayrağı) DB yetkisine takılmadığı için.

create or replace function public.owns_salon(p_salon_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.salons s
    where s.id = p_salon_id and s.owner_id = (select auth.uid()) and s.active
  );
$$;
revoke execute on function public.owns_salon(uuid) from public, anon;
grant execute on function public.owns_salon(uuid) to authenticated;

-- Dönüş tipi aynı: create or replace yeter (bağımlı yok, yetkiler korunur; yine de yazılır).
create or replace function public.panel_me()
returns table (id uuid, slug text, name text, timezone text, active boolean, role text, barber_id uuid)
language sql stable security definer set search_path = ''
as $$
  (select s.id, s.slug, s.name, s.timezone, s.active, 'owner'::text, null::uuid
   from public.salons s where s.owner_id = (select auth.uid())
   order by s.created_at limit 1)
  union all
  (select s.id, s.slug, s.name, s.timezone, (b.active and s.active), 'barber'::text, b.id
   from public.barbers b join public.salons s on s.id = b.salon_id
   where b.user_id = (select auth.uid())
     and not exists (select 1 from public.salons o where o.owner_id = (select auth.uid()))
   limit 1);
$$;
revoke execute on function public.panel_me() from public, anon;
grant execute on function public.panel_me() to authenticated;
