-- Ana sayfa salon kartı fotoğrafı (plan: reports/degerlendirme/plan.md 1.3, 2.5, 4.2 ve
-- "Denetim notları" F5). Sahip, fotoğraflı aktif berberlerinden birini kart fotoğrafı seçer.
-- Ana sayfa kartı fotoğrafın yeni bir kullanım yeridir (amaç genişlemesi), bu yüzden mevcut
-- foto onayı (photo_consent_*, yalnız salon sayfası) kartta GEÇERSİZDİR. Kartta fotoğraf yalnız
-- şu koşulların hepsi tutarsa görünür (salon_cards):
--   1) Sahip seçmiş ve "berberin onayını aldım" kutusunu GÜNCEL kart sürümüyle işaretlemiş
--      (salons.card_barber_id + card_consent_*; yalnız panel_set_card_barber yazar).
--   2) Berberin KENDİSİ kendi panel hesabından GÜNCEL kart sürümüyle onay vermiş
--      (barbers.card_self_consent_*; yalnız panel_set_my_card_consent yazar). Sahip bunu
--      yazamaz: denetim notu "berberin kendi rızası da gerekir". Hesabı olmayan berberin
--      fotoğrafı kartta görünmez (madalyon gösterilir).
--   3) Berber ve salon aktif, fotoğraf (photo_path) dolu.
-- Kart onay metni değişirse yeni migration _card_consent_version() değerini artırır: eski
-- sürümle verilmiş bütün onaylar (sahip ve berber) kartta kendiliğinden geçersiz olur.
-- Onay geri çekilince, berber pasife alınınca, fotoğrafı değişince/silinince ya da hesabı
-- kapatılınca fotoğraf karttan HEMEN kalkar: salon_cards her okumada koşulları yeniden
-- sınar, tetikleyici eski onayı temizler; uygulama önbelleği panel eylemlerinde
-- updateTag(SALON_ETIKETI) ile temizlenir (panel/actions.ts tamam()).
-- photo_consent_* ve card_*consent_* sütunları hiçbir oturuma açılmaz (m12 kalıbı).
-- Sahip berberin onay durumunu görmez (baskı riski); yalnız kartta foto görünüyor mu bilir.
-- Onay olayları yalnız ekleme yapılan card_consent_log tablosuna yazılır (denetim izi).
-- Tekrar çalıştırılabilir (if not exists / create or replace / drop if exists).

-- ---------------------------------------------------------------- güncel kart onay sürümü
-- Uygulamadaki KART_FOTO_ONAY_SURUMU (src/lib/metinler.ts) ile aynı olmalı.
create or replace function public._card_consent_version()
returns text
language sql immutable set search_path = ''
as $$ select 'berber-kart-foto-2026-12-02'::text $$;

-- ---------------------------------------------------------------- sütunlar
alter table public.salons
  add column if not exists card_barber_id uuid,
  add column if not exists card_consent_version text,
  add column if not exists card_consent_at timestamptz,
  add column if not exists card_consent_by uuid references auth.users (id) on delete set null;

-- Aynı salonun berberi olmalı: bileşik FK (barbers unique (id, salon_id), m1).
-- ON DELETE RESTRICT: berber silinmez, pasife alınır (CLAUDE.md). Silme denemesi kart seçimi
-- varken hata verir; SET NULL bileşik anahtarda salons.id'yi de boşaltmaya çalışırdı.
-- ON UPDATE varsayılan (NO ACTION): seçili berberin salon_id'si değiştirilemez.
alter table public.salons drop constraint if exists salons_card_barber_fk;
alter table public.salons add constraint salons_card_barber_fk
  foreign key (card_barber_id, id) references public.barbers (id, salon_id) on delete restrict;

-- Seçim ile sahip onayı birlikte dolar/boşalır (card_consent_by auth kullanıcısı silinince NULL olabilir).
alter table public.salons drop constraint if exists salons_card_consent_chk;
alter table public.salons add constraint salons_card_consent_chk check (
  (card_barber_id is null and card_consent_version is null and card_consent_at is null)
  or (card_barber_id is not null and card_consent_version is not null and card_consent_at is not null
      and char_length(card_consent_version) <= 60)
);

create index if not exists salons_card_barber_idx
  on public.salons (card_barber_id) where card_barber_id is not null;
create index if not exists salons_card_consent_by_idx
  on public.salons (card_consent_by) where card_consent_by is not null;

-- Berberin kendi onayı (kim: barbers.user_id'nin sahibi; kayıt anı ve sürüm).
alter table public.barbers
  add column if not exists card_self_consent_version text,
  add column if not exists card_self_consent_at timestamptz;
alter table public.barbers drop constraint if exists barbers_card_self_consent_chk;
alter table public.barbers add constraint barbers_card_self_consent_chk check (
  (card_self_consent_version is null) = (card_self_consent_at is null)
  and (card_self_consent_version is null or char_length(card_self_consent_version) <= 60)
);

-- Yeni sütunlara hiçbir oturuma yetki verilmez. salons/barbers üzerindeki select/update
-- yetkileri sütun listesidir (m1, m10, m11, m12): yeni sütunlar kendiliğinden kapalı kalır.
-- Yine de açıkça geri alınır (ileride biri tablo düzeyi yetki verirse fark edilsin diye test eder).
revoke select (card_barber_id, card_consent_version, card_consent_at, card_consent_by),
       update (card_barber_id, card_consent_version, card_consent_at, card_consent_by)
  on public.salons from anon, authenticated;
revoke select (card_self_consent_version, card_self_consent_at),
       update (card_self_consent_version, card_self_consent_at)
  on public.barbers from anon, authenticated;

-- ---------------------------------------------------------------- denetim izi (yalnız ekleme)
-- Kart onaylarının verilme/geri alınma/düşme kaydı (hesap verebilirlik, KVKK m.12). Ad, telefon,
-- e-posta yok; yapan = auth kullanıcısı (hesap silinince NULL). Yalnız SECURITY DEFINER
-- fonksiyonlar ve tetikleyici yazar: hiçbir role tablo yetkisi yok, RLS açık, politika yok.
-- Saklama: öneri 2 yıl; anonimleştirme/silme işine ileride eklenecek (plan.md Denetim notları).
create table if not exists public.card_consent_log (
  id        bigint generated always as identity primary key,
  barber_id uuid not null references public.barbers (id),
  salon_id  uuid not null references public.salons (id),
  olay      text not null check (olay in
              ('verdi', 'geri_aldi', 'dustu', 'sahip_verdi', 'sahip_kaldirdi', 'secim_dustu')),
  neden     text check (neden in ('foto_degisti', 'pasif', 'hesap_kapandi')),
  surum     text check (char_length(surum) <= 60),
  zaman     timestamptz not null default now(),
  yapan     uuid references auth.users (id) on delete set null,
  constraint card_consent_log_neden_chk check ((olay in ('dustu', 'secim_dustu')) = (neden is not null))
);
create index if not exists card_consent_log_barber_idx on public.card_consent_log (barber_id, zaman);
create index if not exists card_consent_log_salon_idx on public.card_consent_log (salon_id);
create index if not exists card_consent_log_yapan_idx on public.card_consent_log (yapan) where yapan is not null;
alter table public.card_consent_log enable row level security;
revoke all on public.card_consent_log from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- tetikleyici: eski onayı temizle
-- Fotoğraf değişince/silinince, berber pasife alınınca ya da panel hesabı kapanınca (user_id
-- NULL; auth kullanıcısı silinince FK SET NULL da bu UPDATE'i tetikler) berberin kendi kart
-- onayı silinir: yeni fotoğraf için yeniden onay gerekir, hesabı olmayan berber onayını panelden
-- geri alamayacağı için onay da kalmaz. Fotoğraf kalktıysa ya da berber pasifse salonun kart
-- seçimi de boşaltılır (sahibin authenticated rolünün bu sütunlara yetkisi yok: SECURITY DEFINER).
create or replace function public._barbers_card_consent_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_neden text := case
    when not new.active then 'pasif'
    when old.user_id is distinct from new.user_id then 'hesap_kapandi'
    else 'foto_degisti' end;
begin
  if old.card_self_consent_version is not null then
    insert into public.card_consent_log (barber_id, salon_id, olay, neden, surum, yapan)
    values (new.id, new.salon_id, 'dustu', v_neden, old.card_self_consent_version, (select auth.uid()));
  end if;
  new.card_self_consent_version := null;
  new.card_self_consent_at := null;
  if new.photo_path is null or not new.active then
    with b as (
      update public.salons s
         set card_barber_id = null, card_consent_version = null,
             card_consent_at = null, card_consent_by = null
       where s.card_barber_id = new.id
      returning s.id
    )
    insert into public.card_consent_log (barber_id, salon_id, olay, neden, yapan)
    select new.id, b.id, 'secim_dustu', v_neden, (select auth.uid()) from b;
  end if;
  return new;
end;
$$;
revoke all on function public._barbers_card_consent_guard() from public, anon, authenticated, service_role;

drop trigger if exists barbers_card_consent_guard on public.barbers;
create trigger barbers_card_consent_guard
  before update on public.barbers
  for each row
  when (old.photo_path is distinct from new.photo_path
        or old.active is distinct from new.active
        or old.user_id is distinct from new.user_id)
  execute function public._barbers_card_consent_guard();

-- ---------------------------------------------------------------- salon_cards (anon okuma ucu)
-- Ana sayfa kartları: aktif salonlar ve kart fotoğrafının yolu (koşullar tutmazsa NULL;
-- arayüz baş harfli madalyon gösterir). Onay sütunları, berber kimliği ve adı DÖNMEZ.
-- Puan ortalaması (avg_stars, n) F6/F7'de eklenecek (dönüş tipi değişeceği için drop + create).
create or replace function public.salon_cards()
returns table (id uuid, slug text, name text, city text, address text, card_photo_path text)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.slug, s.name, s.city, s.address,
         case when b.id is not null
               and b.active
               and b.photo_path is not null
               and b.user_id is not null  -- derinlemesine savunma: hesapsız berberin onayı geçmez
               and s.card_consent_version = public._card_consent_version()
               and b.card_self_consent_version = public._card_consent_version()
              then b.photo_path end
  from public.salons s
  left join public.barbers b on b.id = s.card_barber_id and b.salon_id = s.id
  where s.active
  order by s.name;
$$;

-- ---------------------------------------------------------------- panel: sahip kart berberini seçer
-- p_barber_id NULL = seçimi kaldır (onay alanı gerekmez). Seçimde p_consent_version güncel
-- kart sürümü olmalı (sahip "berberin onayını aldım" kutusunu işaretledi). Berberin kendi
-- onayı henüz yoksa seçim yine kaydedilir; kart berber onaylayana kadar madalyon gösterir.
-- Hatalar (P0001): NOT_OWNER (sahip değil; berber hesabı da bunu alır), BARBER_NOT_FOUND
-- (bu salonda yok ya da pasif), PHOTO_REQUIRED (fotoğrafı yok), CARD_CONSENT (kutu/sürüm yok).
create or replace function public.panel_set_card_barber(
  p_salon_id uuid,
  p_barber_id uuid,
  p_consent_version text
)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_photo text;
  v_onceki uuid;
begin
  if p_salon_id is null or not public.owns_salon(p_salon_id) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;

  select s.card_barber_id into v_onceki from public.salons s where s.id = p_salon_id for update;

  if p_barber_id is null then
    update public.salons s
       set card_barber_id = null, card_consent_version = null,
           card_consent_at = null, card_consent_by = null
     where s.id = p_salon_id;
    if v_onceki is not null then
      insert into public.card_consent_log (barber_id, salon_id, olay, yapan)
      values (v_onceki, p_salon_id, 'sahip_kaldirdi', (select auth.uid()));
    end if;
    return;
  end if;

  select b.photo_path into v_photo
  from public.barbers b
  where b.id = p_barber_id and b.salon_id = p_salon_id and b.active
  for share;
  if not found then
    raise exception 'BARBER_NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_photo is null then
    raise exception 'PHOTO_REQUIRED' using errcode = 'P0001';
  end if;
  if p_consent_version is distinct from public._card_consent_version() then
    raise exception 'CARD_CONSENT' using errcode = 'P0001';
  end if;

  update public.salons s
     set card_barber_id = p_barber_id,
         card_consent_version = p_consent_version,
         card_consent_at = now(),
         card_consent_by = (select auth.uid())
   where s.id = p_salon_id;
  if v_onceki is not null and v_onceki <> p_barber_id then
    insert into public.card_consent_log (barber_id, salon_id, olay, yapan)
    values (v_onceki, p_salon_id, 'sahip_kaldirdi', (select auth.uid()));
  end if;
  insert into public.card_consent_log (barber_id, salon_id, olay, surum, yapan)
  values (p_barber_id, p_salon_id, 'sahip_verdi', p_consent_version, (select auth.uid()));
end;
$$;

-- ---------------------------------------------------------------- panel: sahip seçici verisi
-- Salonun fotoğraflı aktif berberleri, seçili mi ve kartta şu an fotoğraf görünüyor mu.
-- Berber bazında onay durumu DÖNMEZ (kvkk: sahibin berbere baskı yapmaması için sahip yalnız
-- "görünüyor / görünmüyor" bilir, nedenini bilmez). card_visible yalnız seçili satırda true olabilir.
-- Sahip değilse NOT_OWNER.
drop function if exists public.panel_card_barbers(uuid);
create function public.panel_card_barbers(p_salon_id uuid)
returns table (barber_id uuid, name text, photo_path text, is_selected boolean, card_visible boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_salon_id is null or not public.owns_salon(p_salon_id) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;
  return query
    select b.id, b.name, b.photo_path,
           s.card_barber_id is not distinct from b.id,
           (s.card_barber_id is not distinct from b.id
            and s.active
            and b.user_id is not null
            and coalesce(s.card_consent_version = public._card_consent_version(), false)
            and coalesce(b.card_self_consent_version = public._card_consent_version(), false))
    from public.barbers b
    join public.salons s on s.id = b.salon_id
    where b.salon_id = p_salon_id and b.active and b.photo_path is not null
    order by b.sort_order, b.name;
end;
$$;

-- ---------------------------------------------------------------- panel: berberin kendi onayı
-- Oturumdaki kullanıcının aktif berber kaydı (aktif salonda) için onay verir ya da geri alır.
-- p_consent_version NULL = geri al. Hatalar (P0001): NOT_OWNER (berber hesabı değil; sahip de
-- bunu alır, sahip berber adına onay veremez), PHOTO_REQUIRED, CARD_CONSENT (sürüm güncel değil).
create or replace function public.panel_set_my_card_consent(p_consent_version text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id    uuid;
  v_salon uuid;
  v_photo text;
  v_eski  text;
begin
  select b.id, b.salon_id, b.photo_path, b.card_self_consent_version
    into v_id, v_salon, v_photo, v_eski
  from public.barbers b
  join public.salons s on s.id = b.salon_id
  where b.user_id = (select auth.uid()) and b.active and s.active
  for update of b;
  if not found then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;

  if p_consent_version is null then
    if v_eski is not null then
      update public.barbers b
         set card_self_consent_version = null, card_self_consent_at = null
       where b.id = v_id;
      insert into public.card_consent_log (barber_id, salon_id, olay, surum, yapan)
      values (v_id, v_salon, 'geri_aldi', v_eski, (select auth.uid()));
    end if;
    return;
  end if;
  if v_photo is null then
    raise exception 'PHOTO_REQUIRED' using errcode = 'P0001';
  end if;
  if p_consent_version is distinct from public._card_consent_version() then
    raise exception 'CARD_CONSENT' using errcode = 'P0001';
  end if;

  if v_eski is distinct from p_consent_version then
    update public.barbers b
       set card_self_consent_version = p_consent_version, card_self_consent_at = now()
     where b.id = v_id;
    insert into public.card_consent_log (barber_id, salon_id, olay, surum, yapan)
    values (v_id, v_salon, 'verdi', p_consent_version, (select auth.uid()));
  end if;
end;
$$;

-- Berberin kendi durumu (Hesabım sayfası). Berber hesabı değilse satır dönmez.
create or replace function public.panel_my_card_consent()
returns table (has_photo boolean, consented boolean, is_selected boolean)
language sql stable security definer set search_path = ''
as $$
  select b.photo_path is not null,
         coalesce(b.card_self_consent_version = public._card_consent_version(), false),
         exists (select 1 from public.salons s2 where s2.card_barber_id = b.id)
  from public.barbers b
  join public.salons s on s.id = b.salon_id
  where b.user_id = (select auth.uid()) and b.active and s.active
  limit 1;
$$;

-- ---------------------------------------------------------------- yetkiler
-- Supabase varsayılan yetkileri yeni fonksiyona anon/authenticated/service_role execute verir: geri al.
revoke all on function public._card_consent_version() from public, anon, authenticated, service_role;

-- Tek anon okuma ucu: kişisel veri yok (yalnız salon vitrini ve onaylı fotoğrafın yolu).
-- service_role'e gerek yok (sunucu anon istemciyle okur).
revoke all on function public.salon_cards() from public, anon, authenticated, service_role;
grant execute on function public.salon_cards() to anon, authenticated;

-- Panel uçları: yalnız panel oturumu (authenticated); yetkiyi fonksiyon içi denetim uygular.
revoke all on function public.panel_set_card_barber(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.panel_set_card_barber(uuid, uuid, text) to authenticated;

revoke all on function public.panel_card_barbers(uuid) from public, anon, authenticated, service_role;
grant execute on function public.panel_card_barbers(uuid) to authenticated;

revoke all on function public.panel_set_my_card_consent(text) from public, anon, authenticated, service_role;
grant execute on function public.panel_set_my_card_consent(text) to authenticated;

revoke all on function public.panel_my_card_consent() from public, anon, authenticated, service_role;
grant execute on function public.panel_my_card_consent() to authenticated;
