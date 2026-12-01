-- Salon konumu: sahip panelden adres, il ve isteğe bağlı Google Haritalar paylaşım linkini
-- düzenler. Salon sayfasındaki "Yol tarifi" linki maps_url varsa ona, yoksa ad+adres+il
-- aramasına gider (src/app/[slug]/page.tsx).
--
-- Denetim notu (KVKK): maps_url, address ve city işletmenin konumudur; kişisel veri DEĞİLDİR
-- (gerçek kişiye ait ev adresi yazılmamalı; panel yardım metni salon adresini ister). Sütun
-- herkese açık salon vitrininin parçasıdır, bu yüzden anon'a kolon bazında okuma verilir.
-- Harita gömülmez: link yalnız ziyaretçi tıklayınca açılır (IP üçüncü tarafa kendiliğinden gitmez).
--
-- Güvenlik: link salon sayfasında <a href> olarak basılır. CHECK yalnız https ve Google
-- Haritalar alan adlarına izin verir (javascript:, data:, http:, başka alan adı, @ ile kullanıcı
-- bilgisi, port, alt alan adı kandırması — ör. google.com.evil.tr, maps.app.goo.gl.evil.com —
-- reddedilir). Alan adından hemen sonra /, ? ya da # (ya da metin sonu) gelmek zorunda olduğu
-- için "https://maps.google.com@evil.com" ve "https://maps.google.com.evil.com" eşleşmez.
-- Yoldaki @ serbesttir (Haritalar linkleri "/@41.0,29.0,15z" içerir; host'u değiştirmez).
-- Açık yönlendirme / yol kaçışı daraltması: yolda ".." ve %2e/%2f/%5c (harf duyarsız) yasak
-- (ör. google.com/maps/../url?q=evil); maps.google.com yalnız kök ("/?q=..") ya da "/maps";
-- kısa linkler (maps.app.goo.gl/, goo.gl/maps/) yalnız [A-Za-z0-9_-]{4,} kimliği ve ardından
-- ? # ya da metin sonu (maps.app.goo.gl/?link=evil reddedilir).
-- Yasak karakterler: [:space:], [:cntrl:], ters bölü ve unicode boşluk/biçim karakterleri
-- (U+00A0, U+1680, U+2000–200F, U+2028–202F, U+205F–206F, U+3000, U+FEFF). \uXXXX, ARE regex
-- motorunun karakter kaçışıdır (köşeli parantez içinde de geçerli); standard_conforming_strings
-- açık olduğundan '' metninde ters bölü olduğu gibi regex'e gider.
-- CHECK ile RPC'deki koşul ve uygulamadaki src/lib/harita-linki.ts AYNI olmalı.
--
-- Yazma yolları: maps_url'e hiçbir role doğrudan update yetkisi VERİLMEZ; yalnız
-- panel_set_salon_location yazar. address sahibe m1'den beri doğrudan update edilebilir
-- (grant update (name, address, ...)); city doğrudan güncellenemez. Hangi yoldan yazılırsa
-- yazılsın CHECK kısıtları (address <= 300, city 2..60, maps_url regex) tabloda uygulanır.
-- Tekrar çalıştırılabilir (if not exists / drop if exists / create or replace).

-- ---------------------------------------------------------------- sütun
alter table public.salons add column if not exists maps_url text;

alter table public.salons drop constraint if exists salons_maps_url_chk;
alter table public.salons add constraint salons_maps_url_chk check (
  maps_url is null or (
    char_length(maps_url) <= 500
    and maps_url !~ '[[:space:][:cntrl:]\\\u00A0\u1680\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\uFEFF]'
    and maps_url !~ '\.\.'
    and maps_url !~* '%(2e|2f|5c)'
    and maps_url ~ '^https://(maps\.app\.goo\.gl/[A-Za-z0-9_-]{4,}([?#]|$)|goo\.gl/maps/[A-Za-z0-9_-]{4,}([?#]|$)|(www\.)?google\.com(\.tr)?/maps([/?#]|$)|maps\.google\.com/(maps)?([/?#]|$))'
  )
);

-- ---------------------------------------------------------------- yetkiler (sütun)
-- Okuma: salon vitrini (anon) ve panel (authenticated). Yazma: yalnız RPC.
grant select (maps_url) on public.salons to anon, authenticated;
-- Koruma, anon/authenticated'ın salons üzerinde TABLO düzeyi UPDATE yetkisi olmamasına dayanır
-- (m1 yetkileri sütun listesidir; tablo düzeyi yetki tüm sütunları açardı). Biri ileride tablo
-- düzeyi yetki verirse m23_gecmis_test.sql has_column_privilege kontrolüyle yakalar.
revoke update (maps_url) on public.salons from anon, authenticated;

-- ---------------------------------------------------------------- panel: konumu kaydet
-- Yalnız salon sahibi (owns_salon; berber hesabı NOT_OWNER alır). owns_salon salons.active'e
-- bakmaz (m1): pasif salonun sahibi de konumunu değiştirebilir. Bilerek kabul: pasif salon
-- vitrinde görünmez (salons_public_select active ister), değişiklik zararsızdır. Girdiler btrim'lenir, iç
-- boşluklar teke indirilir. Boş adres -> NULL (gösterilmez), boş link -> NULL (ad+adres+il
-- aramasına düşülür). İl boş olamaz.
-- Hatalar (P0001): NOT_OWNER, INVALID_CITY (2..60 karakter), INVALID_ADDRESS (en çok 300),
-- INVALID_MAPS_URL (izinli Google Haritalar linki değil).
-- Dönüş: 'unchanged' (aynı değerler), 'changed', 'city_changed' (il değişti; uygulama podyum
-- önbelleğini de temizler).
create or replace function public.panel_set_salon_location(
  p_salon_id uuid,
  p_address text,
  p_city text,
  p_maps_url text
)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_address text := nullif(regexp_replace(btrim(coalesce(p_address, '')), '\s+', ' ', 'g'), '');
  v_city    text := regexp_replace(btrim(coalesce(p_city, '')), '\s+', ' ', 'g');
  v_url     text := nullif(btrim(coalesce(p_maps_url, '')), '');
  v_eski    record;
begin
  if p_salon_id is null or not public.owns_salon(p_salon_id) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;
  if char_length(v_city) not between 2 and 60 then
    raise exception 'INVALID_CITY' using errcode = 'P0001';
  end if;
  if v_address is not null and char_length(v_address) > 300 then
    raise exception 'INVALID_ADDRESS' using errcode = 'P0001';
  end if;
  if v_url is not null and not (
       char_length(v_url) <= 500
       and v_url !~ '[[:space:][:cntrl:]\\\u00A0\u1680\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\uFEFF]'
       and v_url !~ '\.\.'
       and v_url !~* '%(2e|2f|5c)'
       and v_url ~ '^https://(maps\.app\.goo\.gl/[A-Za-z0-9_-]{4,}([?#]|$)|goo\.gl/maps/[A-Za-z0-9_-]{4,}([?#]|$)|(www\.)?google\.com(\.tr)?/maps([/?#]|$)|maps\.google\.com/(maps)?([/?#]|$))'
     ) then
    raise exception 'INVALID_MAPS_URL' using errcode = 'P0001';
  end if;

  select s.address, s.city, s.maps_url into v_eski
  from public.salons s where s.id = p_salon_id
  for update;

  if v_eski.address is not distinct from v_address
     and v_eski.city = v_city
     and v_eski.maps_url is not distinct from v_url then
    return 'unchanged';
  end if;

  update public.salons s
     set address = v_address, city = v_city, maps_url = v_url
   where s.id = p_salon_id;

  return case when v_eski.city <> v_city then 'city_changed' else 'changed' end;
end;
$$;

-- ---------------------------------------------------------------- yetkiler (fonksiyon)
-- Supabase varsayılan yetkileri yeni fonksiyona execute verir: geri al. Yalnız panel oturumu.
revoke all on function public.panel_set_salon_location(uuid, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.panel_set_salon_location(uuid, text, text, text) to authenticated;

-- ================================================================ card_consent_log saklama
-- Kart onay denetim izi (m21 card_consent_log) için saklama kuralı (Berke kararı, KVKK m.4/2-d
-- "gerektiği kadar", m.7 silme): "gerektiği kadar, en çok 2 yıl".
--   Hedef: berberin kendi kart onayı (olay verdi/geri_aldi/dustu; anahtar barber_id) ya da
--   salonun kart seçimi (olay sahip_verdi/sahip_kaldirdi/secim_dustu; anahtar salon_id).
--   (a) Hedefin EN SON olayı olmayan (güncelliğini yitirmiş) satır: zaman + 6 ay geçince silinir.
--   (b) Hedefin en son olayı da olsa her satır: zaman + 2 yıl geçince silinir (üst sınır).
--       Geçerli onayın kanıtı iz silinince kaybolmaz (m21'de doğrulandı): sahip onayı
--       salons.card_consent_version + card_consent_at + card_consent_by, berberin kendi onayı
--       barbers.card_self_consent_version + card_self_consent_at (veren = barbers.user_id) olarak
--       onay geçerli kaldıkça satırda durur. İz yalnız geçmiş olaylar için hesap verebilirliktir.
--   "En son": aynı hedefte zaman azalan, eşitlikte id azalan ilk satır (aynı işlemde yazılan
--   satırların zamanı aynıdır, id artan identity'dir).
-- Append-only istisnası: tabloda silmeyi engelleyen tetikleyici/kural YOK; append-only olması
-- hiçbir role tablo yetkisi verilmemesinden gelir (m21: revoke all ... from public, anon,
-- authenticated, service_role; RLS açık, politika yok). Bu fonksiyon SECURITY DEFINER olarak
-- tablo sahibinin (postgres) yetkisiyle siler; tablo sahibi RLS'ye takılmaz (FORCE RLS yok).
-- Yani istisna yalnız bu fonksiyondur ve fonksiyonu hiçbir rol çağıramaz (yalnız pg_cron işi,
-- postgres olarak). Dönüş: silinen satır sayısı.
create or replace function public.purge_card_consent_log()
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_n int;
begin
  with sirali as (
    select l.id, l.zaman,
           row_number() over (
             partition by case when l.olay in ('verdi', 'geri_aldi', 'dustu') then 'berber' else 'salon' end,
                          case when l.olay in ('verdi', 'geri_aldi', 'dustu') then l.barber_id else l.salon_id end
             order by l.zaman desc, l.id desc
           ) as sira
    from public.card_consent_log l
  )
  delete from public.card_consent_log c
   using sirali s
   where c.id = s.id
     and (s.zaman < now() - interval '2 years'
          or (s.sira > 1 and s.zaman < now() - interval '6 months'));
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.purge_card_consent_log() from public, anon, authenticated, service_role;

-- pg_cron: her gün 00:50 UTC (İstanbul 03:50). İdempotent: cron.schedule aynı adlı işi
-- günceller (m15 kalıbı), ikinci kayıt oluşmaz.
create extension if not exists pg_cron;
select cron.schedule(
  'kart-onay-temizle',
  '50 0 * * *',
  $$select public.purge_card_consent_log()$$
);
