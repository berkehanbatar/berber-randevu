-- Migration 23: card_consent_log saklama (purge_card_consent_log, pg_cron 'kart-onay-temizle'),
-- salons.maps_url CHECK'i (doğrudan update) ve yetkiler. Tamamını SQL Editor'da tek seferde
-- çalıştır (postgres). Sentetik veri: 2 geçici test salonu ("m23-test-..."), 4 berber ve elle
-- tarihlenmiş card_consent_log satırları. Sonuç hata mesajındadır: beklenen
-- "TEST 0 KALDI | hepsi gecti". Sondaki raise exception her şeyi geri alır (purge'ün gerçek
-- satırlardan sildikleri dahil).
--
-- Kural (migration 23): hedef = berber kendi onayı (verdi/geri_aldi/dustu, barber_id) ya da salon
-- kart seçimi (sahip_verdi/sahip_kaldirdi/secim_dustu, salon_id). Hedefin en son olayı olmayan
-- satır 6 ay sonra, her satır en geç 2 yıl sonra silinir. En son: zaman desc, id desc.
--
-- Zamanlayıcıyı elle görmek için:
--   select jobname, schedule, command, active from cron.job where jobname = 'kart-onay-temizle';

-- Koşul tutmazsa rapora " KALDI <ad>;" ekler.
create or replace function pg_temp.k(p_ad text, p_ok boolean, p_ek text default null)
returns text language sql as $f$
  select case when coalesce(p_ok, false) then ''
              else ' KALDI ' || p_ad || coalesce('=' || p_ek, '') || ';' end;
$f$;

create or replace function pg_temp.log(p_b uuid, p_s uuid, p_olay text, p_zaman timestamptz)
returns bigint language plpgsql as $f$
declare v bigint;
begin
  insert into public.card_consent_log (barber_id, salon_id, olay, zaman)
  values (p_b, p_s, p_olay, p_zaman) returning id into v;
  return v;
end $f$;

do $$
declare
  v_simdi timestamptz := now();
  s1 uuid; s2 uuid; b1 uuid; b2 uuid; b3 uuid; b4 uuid;
  -- berber hedefi b1: güncel olmayan 6 ay+1 gün (silinir), güncel olmayan 6 ay-1 gün (kalır), güncel 1 gün (kalır)
  l_b1_eski bigint; l_b1_yeni bigint; l_b1_son bigint;
  -- berber hedefi b2: güncel, 1 yıl (kalır); b3: güncel, 2 yıl+1 gün (silinir); b4: güncel, 2 yıl-1 gün (kalır)
  l_b2 bigint; l_b3 bigint; l_b4 bigint;
  -- salon hedefi s1: güncel olmayan 6 ay+1 gün (silinir), aynı anda kaldır+ver 10 gün (ikisi de kalır)
  l_s1_eski bigint; l_s1_kaldir bigint; l_s1_ver bigint;
  -- salon hedefi s2: aynı zamanda (6 ay+1 gün) kaldır (id küçük, güncel değil: silinir) + ver (güncel: kalır)
  l_s2_kaldir bigint; l_s2_ver bigint;
  v_n int;
  v_link text;
  v_hata boolean;
  v_rapor text := '';
  v_kaldi int;
begin
  insert into public.salons (slug, name, city) values ('m23-test-a', 'M23 A', 'M23 Il') returning id into s1;
  insert into public.salons (slug, name, city) values ('m23-test-b', 'M23 B', 'M23 Il') returning id into s2;
  insert into public.barbers (salon_id, name) values (s1, 'M23 B1') returning id into b1;
  insert into public.barbers (salon_id, name) values (s1, 'M23 B2') returning id into b2;
  insert into public.barbers (salon_id, name) values (s1, 'M23 B3') returning id into b3;
  insert into public.barbers (salon_id, name) values (s2, 'M23 B4') returning id into b4;

  -- ------------------------------------------------------------ 1) saklama (purge)
  l_b1_eski := pg_temp.log(b1, s1, 'verdi',     v_simdi - interval '6 months' - interval '1 day');
  l_b1_yeni := pg_temp.log(b1, s1, 'geri_aldi', v_simdi - interval '6 months' + interval '1 day');
  l_b1_son  := pg_temp.log(b1, s1, 'verdi',     v_simdi - interval '1 day');
  l_b2      := pg_temp.log(b2, s1, 'verdi',     v_simdi - interval '1 year');
  l_b3      := pg_temp.log(b3, s1, 'verdi',     v_simdi - interval '2 years' - interval '1 day');
  l_b4      := pg_temp.log(b4, s2, 'verdi',     v_simdi - interval '2 years' + interval '1 day');
  l_s1_eski   := pg_temp.log(b2, s1, 'sahip_verdi',    v_simdi - interval '6 months' - interval '1 day');
  l_s1_kaldir := pg_temp.log(b2, s1, 'sahip_kaldirdi', v_simdi - interval '10 days');
  l_s1_ver    := pg_temp.log(b1, s1, 'sahip_verdi',    v_simdi - interval '10 days');
  l_s2_kaldir := pg_temp.log(b4, s2, 'sahip_kaldirdi', v_simdi - interval '6 months' - interval '1 day');
  l_s2_ver    := pg_temp.log(b4, s2, 'sahip_verdi',    v_simdi - interval '6 months' - interval '1 day');

  v_n := public.purge_card_consent_log();
  v_rapor := v_rapor || pg_temp.k('purge en az 4 satir siler', v_n >= 4, v_n::text);

  v_rapor := v_rapor || pg_temp.k('guncel olmayan 6 ay+1 gun silinir (berber)',
    not exists (select 1 from public.card_consent_log where id = l_b1_eski));
  v_rapor := v_rapor || pg_temp.k('guncel olmayan 6 ay-1 gun kalir (berber)',
    exists (select 1 from public.card_consent_log where id = l_b1_yeni));
  v_rapor := v_rapor || pg_temp.k('guncel 1 gunluk kalir',
    exists (select 1 from public.card_consent_log where id = l_b1_son));
  v_rapor := v_rapor || pg_temp.k('guncel 1 yillik kalir',
    exists (select 1 from public.card_consent_log where id = l_b2));
  v_rapor := v_rapor || pg_temp.k('guncel 2 yil+1 gun silinir',
    not exists (select 1 from public.card_consent_log where id = l_b3));
  v_rapor := v_rapor || pg_temp.k('guncel 2 yil-1 gun kalir',
    exists (select 1 from public.card_consent_log where id = l_b4));
  v_rapor := v_rapor || pg_temp.k('guncel olmayan 6 ay+1 gun silinir (salon secimi)',
    not exists (select 1 from public.card_consent_log where id = l_s1_eski));
  v_rapor := v_rapor || pg_temp.k('yeni kaldir+ver ikisi de kalir (salon secimi)',
    (select count(*) from public.card_consent_log where id in (l_s1_kaldir, l_s1_ver)) = 2);
  v_rapor := v_rapor || pg_temp.k('ayni zamanda: kucuk id (guncel degil) silinir',
    not exists (select 1 from public.card_consent_log where id = l_s2_kaldir));
  v_rapor := v_rapor || pg_temp.k('ayni zamanda: buyuk id (guncel) kalir',
    exists (select 1 from public.card_consent_log where id = l_s2_ver));
  v_rapor := v_rapor || pg_temp.k('berber ve salon hedefleri karismaz (b4 berber onayi kalir)',
    exists (select 1 from public.card_consent_log where id = l_b4));
  v_rapor := v_rapor || pg_temp.k('ikinci calisma idempotent (test satiri silmez)',
    public.purge_card_consent_log() >= 0
    and (select count(*) from public.card_consent_log
          where id in (l_b1_yeni, l_b1_son, l_b2, l_b4, l_s1_kaldir, l_s1_ver, l_s2_ver)) = 7);

  -- ------------------------------------------------------------ 2) yetkiler
  v_rapor := v_rapor || pg_temp.k('purge: anon/authenticated/service_role execute yok',
    not has_function_privilege('anon', 'public.purge_card_consent_log()', 'execute')
    and not has_function_privilege('authenticated', 'public.purge_card_consent_log()', 'execute')
    and not has_function_privilege('service_role', 'public.purge_card_consent_log()', 'execute'));
  v_rapor := v_rapor || pg_temp.k('purge: public execute yok',
    (select p.proacl is not null
            and not exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)
       from pg_proc p where p.oid = 'public.purge_card_consent_log()'::regprocedure));
  v_rapor := v_rapor || pg_temp.k('purge: security definer + search_path bos',
    (select p.prosecdef and 'search_path=""' = any (coalesce(p.proconfig, '{}'))
       from pg_proc p where p.oid = 'public.purge_card_consent_log()'::regprocedure));
  v_rapor := v_rapor || pg_temp.k('card_consent_log: rollerde delete yok',
    not has_table_privilege('anon', 'public.card_consent_log', 'delete')
    and not has_table_privilege('authenticated', 'public.card_consent_log', 'delete')
    and not has_table_privilege('service_role', 'public.card_consent_log', 'delete'));
  v_rapor := v_rapor || pg_temp.k('panel_set_salon_location: yalniz authenticated',
    has_function_privilege('authenticated', 'public.panel_set_salon_location(uuid, text, text, text)', 'execute')
    and not has_function_privilege('anon', 'public.panel_set_salon_location(uuid, text, text, text)', 'execute')
    and not has_function_privilege('service_role', 'public.panel_set_salon_location(uuid, text, text, text)', 'execute')
    and (select not exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)
           from pg_proc p where p.oid = 'public.panel_set_salon_location(uuid, text, text, text)'::regprocedure));
  v_rapor := v_rapor || pg_temp.k('panel_set_salon_location: security definer + search_path bos',
    (select p.prosecdef and 'search_path=""' = any (coalesce(p.proconfig, '{}'))
       from pg_proc p where p.oid = 'public.panel_set_salon_location(uuid, text, text, text)'::regprocedure));
  v_rapor := v_rapor || pg_temp.k('maps_url: anon/authenticated okur, yazamaz',
    has_column_privilege('anon', 'public.salons', 'maps_url', 'select')
    and has_column_privilege('authenticated', 'public.salons', 'maps_url', 'select')
    and not has_column_privilege('anon', 'public.salons', 'maps_url', 'update')
    and not has_column_privilege('authenticated', 'public.salons', 'maps_url', 'update'));
  v_rapor := v_rapor || pg_temp.k('city: authenticated dogrudan yazamaz',
    not has_column_privilege('authenticated', 'public.salons', 'city', 'update'));

  -- ------------------------------------------------------------ 3) maps_url CHECK (doğrudan update)
  foreach v_link in array array[
    'javascript:alert(1)',
    'http://maps.app.goo.gl/AbC123',
    'https://google.com.evil.tr/maps',
    'https://evil.com/@google.com/maps',
    'https://maps.app.goo.gl.evil.com/x',
    'https://maps.app.goo.gl/Ab C123',
    'https://maps.app.goo.gl/Ab' || chr(9) || 'C',
    'https://maps.app.goo.gl/Ab' || chr(10) || 'C',
    'https://maps.google.com@evil.com/',
    'https://maps.google.com.evil.com/',
    'https://www.google.com/mapsevil',
    'https://evilgoogle.com/maps',
    'https://goo.gl/AbC123',
    'https://maps.google.com:8080/',
    'https://maps.google.com\@evil.com/',
    'HTTPS://maps.app.goo.gl/AbC123',
    'https://maps.app.goo.gl/' || repeat('a', 480),
    'https://www.google.com/maps/../url?q=https://evil.com',
    'https://www.google.com/maps/%2e%2e/url?q=x',
    'https://www.google.com/maps/%2E%2E/url?q=x',
    'https://www.google.com/maps/x%2Fy',
    'https://www.google.com/maps/x%5cy',
    'https://maps.google.com/url?q=https://evil.com',
    'https://maps.app.goo.gl/?link=https://evil.com',
    'https://maps.app.goo.gl/AbC/x',
    'https://maps.app.goo.gl/Ab1',
    'https://goo.gl/maps/?link=x',
    'https://maps.app.goo.gl/AbC123' || chr(160),
    'https://maps.app.goo.gl/AbC' || chr(8203) || '123',
    'https://maps.app.goo.gl/AbC' || chr(65279) || '123',
    'https://maps.app.goo.gl/AbC' || chr(12288) || '123'
  ] loop
    v_hata := false;
    begin
      update public.salons set maps_url = v_link where id = s1;
    exception when check_violation then
      v_hata := true;
    end;
    v_rapor := v_rapor || pg_temp.k('CHECK reddeder: ' || left(v_link, 50), v_hata);
  end loop;

  foreach v_link in array array[
    'https://maps.app.goo.gl/AbC123',
    'https://maps.app.goo.gl/AbC123?g_st=ic',
    'https://www.google.com/maps/place/Demo+Berber/@41.0,29.0,15z/data=!3m1',
    'https://maps.google.com/?q=41.0,29.0',
    'https://google.com/maps',
    'https://www.google.com.tr/maps/place/Demo',
    'https://goo.gl/maps/AbC123'
  ] loop
    v_hata := false;
    begin
      update public.salons set maps_url = v_link where id = s1;
    exception when check_violation then
      v_hata := true;
    end;
    v_rapor := v_rapor || pg_temp.k('CHECK kabul eder: ' || left(v_link, 50), not v_hata);
  end loop;

  -- ------------------------------------------------------------ 4) zamanlayıcı (pg_cron)
  v_rapor := v_rapor || pg_temp.k('kart-onay-temizle cron tek ve kurulu (00:50 UTC)',
    (select count(*) from cron.job j
      where j.jobname = 'kart-onay-temizle' and j.active and j.schedule = '50 0 * * *'
        and j.command ilike '%public.purge_card_consent_log()%') = 1);

  v_kaldi := (length(v_rapor) - length(replace(v_rapor, ' KALDI ', ''))) / length(' KALDI ');
  raise exception 'TEST % KALDI |%', v_kaldi, case when v_rapor = '' then ' hepsi gecti' else v_rapor end;
end $$;
