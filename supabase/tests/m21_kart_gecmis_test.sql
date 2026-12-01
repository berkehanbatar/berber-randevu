-- Migration 21: kart fotoğrafı maddeleri (saklanmış eski sürüm onayı, FK, tetikleyici, yetkiler).
-- Tamamını SQL Editor'da tek seferde çalıştır (postgres). Sonuç hata mesajındadır: beklenen
-- "TEST 0 KALDI | hepsi gecti". Sondaki raise exception her şeyi (test fotoğraf yolu, onaylar,
-- seçim, geçici pasiflik, user_id boşaltma) geri alır.
-- Gerekenler: demo-berber salonu ve aktif bir berberi; başka salonun en az bir berberi.

create or replace function pg_temp.k(p_ad text, p_ok boolean, p_ek text default null)
returns text language sql as $f$
  select case when coalesce(p_ok, false) then ''
              else ' KALDI ' || p_ad || coalesce('=' || p_ek, '') || ';' end;
$f$;

create or replace function pg_temp.kart(p_salon uuid)
returns text language sql as $f$
  select c.card_photo_path from public.salon_cards() c where c.id = p_salon;
$f$;

do $$
declare
  v_salon uuid; v_berber uuid; v_diger_berber uuid; v_uid uuid;
  v_surum text := public._card_consent_version();
  v_eski  text := 'berber-foto-2026-11-29';
  v_yol   text;
  v_rapor text := '';
  v_kaldi int;
  v_ok    boolean;
begin
  select s.id into v_salon from public.salons s where s.slug = 'demo-berber';
  -- Hesabı olan berber tercih edilir (user_id maddesi için)
  select b.id, b.user_id into v_berber, v_uid from public.barbers b
   where b.salon_id = v_salon and b.active
   order by (b.user_id is null), b.sort_order limit 1;
  select b.id into v_diger_berber from public.barbers b where b.salon_id <> v_salon limit 1;
  if v_berber is null then raise exception 'demo-berber berberi yok'; end if;
  v_yol := v_salon || '/' || v_berber || '/m21sqltest1.webp';

  -- Hazırlık: önce fotoğraf, sonra onaylar (tetikleyici foto değişince berber onayını siler)
  update public.barbers set photo_path = v_yol, photo_consent_at = now(),
         photo_consent_version = v_eski, photo_consent_by = null
   where id = v_berber;
  update public.salons set card_barber_id = v_berber, card_consent_version = v_surum,
         card_consent_at = now(), card_consent_by = null
   where id = v_salon;

  -- 1) Saklanmış eski sürüm onayı kartta geçersiz
  update public.barbers set card_self_consent_version = v_eski, card_self_consent_at = now()
   where id = v_berber;
  v_rapor := v_rapor || pg_temp.k('berber eski surum: foto null', pg_temp.kart(v_salon) is null);
  update public.barbers set card_self_consent_version = v_surum where id = v_berber;
  v_rapor := v_rapor || pg_temp.k('iki guncel onay: foto var', pg_temp.kart(v_salon) = v_yol, pg_temp.kart(v_salon));
  update public.salons set card_consent_version = v_eski where id = v_salon;
  v_rapor := v_rapor || pg_temp.k('sahip eski surum: foto null', pg_temp.kart(v_salon) is null);
  update public.salons set card_consent_version = v_surum where id = v_salon;
  -- Eski foto onayı (photo_consent_version) tek başına kartı açmaz: berber onayı yoksa null
  update public.barbers set card_self_consent_version = null, card_self_consent_at = null where id = v_berber;
  v_rapor := v_rapor || pg_temp.k('yalniz eski foto onayi: foto null', pg_temp.kart(v_salon) is null);
  update public.barbers set card_self_consent_version = v_surum, card_self_consent_at = now() where id = v_berber;

  -- 2) Pasif salon listede yok
  update public.salons set active = false where id = v_salon;
  v_rapor := v_rapor || pg_temp.k('pasif salon listede yok',
    not exists (select 1 from public.salon_cards() c where c.id = v_salon));
  update public.salons set active = true where id = v_salon;
  v_rapor := v_rapor || pg_temp.k('yeniden aktif: foto var', pg_temp.kart(v_salon) = v_yol);

  -- 3) Hesap kapanınca (user_id NULL) berber onayı silinir
  if v_uid is not null then
    update public.barbers set user_id = null where id = v_berber;
    v_rapor := v_rapor || pg_temp.k('hesap kapaninca onay silinir',
      (select card_self_consent_version is null from public.barbers where id = v_berber));
    v_rapor := v_rapor || pg_temp.k('hesap kapaninca foto null', pg_temp.kart(v_salon) is null);
    v_rapor := v_rapor || pg_temp.k('log: dustu/hesap_kapandi',
      exists (select 1 from public.card_consent_log l where l.barber_id = v_berber
              and l.olay = 'dustu' and l.neden = 'hesap_kapandi' and l.zaman = now()));
    -- Derinlemesine savunma: hesapsız berberde onay sütunu bir şekilde dolsa bile foto null
    update public.barbers set card_self_consent_version = v_surum, card_self_consent_at = now() where id = v_berber;
    v_rapor := v_rapor || pg_temp.k('hesapsiz berber onayi gecmez (user_id null)', pg_temp.kart(v_salon) is null);
    update public.barbers set user_id = v_uid where id = v_berber;
    update public.barbers set card_self_consent_version = v_surum, card_self_consent_at = now() where id = v_berber;
  else
    v_rapor := v_rapor || ' ATLANDI hesapli berber yok;';
  end if;

  -- 4) Fotoğraf silinince seçim ve onay temizlenir
  update public.barbers set photo_path = null, photo_consent_at = null,
         photo_consent_version = null where id = v_berber;
  v_rapor := v_rapor || pg_temp.k('foto silinince salon secimi bos',
    (select card_barber_id is null and card_consent_version is null from public.salons where id = v_salon));
  v_rapor := v_rapor || pg_temp.k('foto silinince berber onayi bos',
    (select card_self_consent_version is null from public.barbers where id = v_berber));

  v_rapor := v_rapor || pg_temp.k('log: foto silinince dustu/foto_degisti + secim_dustu',
    exists (select 1 from public.card_consent_log l where l.barber_id = v_berber and l.zaman = now()
            and l.olay = 'dustu' and l.neden = 'foto_degisti')
    and exists (select 1 from public.card_consent_log l where l.barber_id = v_berber and l.zaman = now()
            and l.olay = 'secim_dustu' and l.neden = 'foto_degisti' and l.salon_id = v_salon));

  -- 4b) Pasife alma: secim_dustu/pasif (fotoğrafı geri koy, seç, onayla, pasife al)
  update public.barbers set photo_path = v_yol, photo_consent_at = now(),
         photo_consent_version = v_eski where id = v_berber;
  update public.salons set card_barber_id = v_berber, card_consent_version = v_surum,
         card_consent_at = now() where id = v_salon;
  update public.barbers set card_self_consent_version = v_surum, card_self_consent_at = now() where id = v_berber;
  update public.barbers set active = false where id = v_berber;
  v_rapor := v_rapor || pg_temp.k('log: pasif dustu + secim_dustu',
    exists (select 1 from public.card_consent_log l where l.barber_id = v_berber and l.zaman = now()
            and l.olay = 'dustu' and l.neden = 'pasif')
    and exists (select 1 from public.card_consent_log l where l.barber_id = v_berber and l.zaman = now()
            and l.olay = 'secim_dustu' and l.neden = 'pasif'));
  update public.barbers set active = true where id = v_berber;

  -- 4c) RPC logları (oturum taklidi: sahip ve berber)
  if v_uid is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
    perform public.panel_set_my_card_consent(v_surum);
    perform public.panel_set_my_card_consent(null);
    v_rapor := v_rapor || pg_temp.k('log: berber verdi + geri_aldi (yapan = berber)',
      exists (select 1 from public.card_consent_log l where l.barber_id = v_berber and l.zaman = now()
              and l.olay = 'verdi' and l.surum = v_surum and l.yapan = v_uid)
      and exists (select 1 from public.card_consent_log l where l.barber_id = v_berber and l.zaman = now()
              and l.olay = 'geri_aldi' and l.yapan = v_uid));
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub',
    (select owner_id from public.salons where id = v_salon), 'role', 'authenticated')::text, true);
  perform public.panel_set_card_barber(v_salon, v_berber, v_surum);
  perform public.panel_set_card_barber(v_salon, null, null);
  v_rapor := v_rapor || pg_temp.k('log: sahip_verdi + sahip_kaldirdi',
    exists (select 1 from public.card_consent_log l where l.barber_id = v_berber and l.zaman = now()
            and l.olay = 'sahip_verdi' and l.surum = v_surum)
    and exists (select 1 from public.card_consent_log l where l.barber_id = v_berber and l.zaman = now()
            and l.olay = 'sahip_kaldirdi'));
  perform set_config('request.jwt.claims', '', true);
  v_rapor := v_rapor || pg_temp.k('log: kisisel sutun yok',
    not exists (select 1 from information_schema.columns c
                where c.table_schema = 'public' and c.table_name = 'card_consent_log'
                  and c.column_name not in ('id', 'barber_id', 'salon_id', 'olay', 'neden', 'surum', 'zaman', 'yapan')));
  v_rapor := v_rapor || pg_temp.k('log: RLS acik, tablo yetkisi yok',
    (select c.relrowsecurity from pg_class c where c.oid = 'public.card_consent_log'::regclass)
    and not exists (select 1 from unnest(array['anon', 'authenticated', 'service_role']) r(rol)
                    where has_table_privilege(r.rol, 'public.card_consent_log', 'SELECT,INSERT,UPDATE,DELETE')));

  -- 5) FK: başka salonun berberi doğrudan yazılamaz (postgres RLS'yi atlar; kısıt yine tutar)
  if v_diger_berber is not null then
    v_ok := false;
    begin
      update public.salons set card_barber_id = v_diger_berber, card_consent_version = v_surum,
             card_consent_at = now() where id = v_salon;
    exception when foreign_key_violation then v_ok := true;
    end;
    v_rapor := v_rapor || pg_temp.k('FK baska salonun berberi (23503)', v_ok);
  else
    v_rapor := v_rapor || ' ATLANDI baska salon berberi yok;';
  end if;

  -- 6) CHECK: seçim onaysız yazılamaz
  v_ok := false;
  begin
    update public.salons set card_barber_id = v_berber, card_consent_version = null,
           card_consent_at = null where id = v_salon;
  exception when check_violation then v_ok := true;
  end;
  v_rapor := v_rapor || pg_temp.k('secim onaysiz yazilamaz (23514)', v_ok);

  -- 7) Sütun yetkileri: onay alanları anon ve authenticated'a kapalı
  v_rapor := v_rapor || pg_temp.k('anon/auth photo_consent_* kapali',
    not exists (select 1 from unnest(array['anon', 'authenticated']) r(rol),
                     unnest(array['photo_consent_at', 'photo_consent_version', 'photo_consent_by',
                                  'card_self_consent_version', 'card_self_consent_at']) c(sutun)
                where has_column_privilege(r.rol, 'public.barbers', c.sutun, 'SELECT')));
  v_rapor := v_rapor || pg_temp.k('anon/auth salons card_* okunamaz/yazilamaz',
    not exists (select 1 from unnest(array['anon', 'authenticated']) r(rol),
                     unnest(array['card_barber_id', 'card_consent_version', 'card_consent_at', 'card_consent_by']) c(sutun),
                     unnest(array['SELECT', 'UPDATE']) y(yetki)
                where has_column_privilege(r.rol, 'public.salons', c.sutun, y.yetki)));
  v_rapor := v_rapor || pg_temp.k('anon/auth berber onay sutunu yazamaz',
    not exists (select 1 from unnest(array['anon', 'authenticated']) r(rol),
                     unnest(array['card_self_consent_version', 'card_self_consent_at']) c(sutun)
                where has_column_privilege(r.rol, 'public.barbers', c.sutun, 'UPDATE')));

  -- 8) Fonksiyon yetkileri
  v_rapor := v_rapor || pg_temp.k('salon_cards anon+auth',
    has_function_privilege('anon', 'public.salon_cards()', 'execute')
    and has_function_privilege('authenticated', 'public.salon_cards()', 'execute'));
  v_rapor := v_rapor || pg_temp.k('panel_set_card_barber yalniz authenticated',
    has_function_privilege('authenticated', 'public.panel_set_card_barber(uuid, uuid, text)', 'execute')
    and not has_function_privilege('anon', 'public.panel_set_card_barber(uuid, uuid, text)', 'execute')
    and not has_function_privilege('service_role', 'public.panel_set_card_barber(uuid, uuid, text)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('panel_card_barbers yalniz authenticated',
    has_function_privilege('authenticated', 'public.panel_card_barbers(uuid)', 'execute')
    and not has_function_privilege('anon', 'public.panel_card_barbers(uuid)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('panel_set_my_card_consent yalniz authenticated',
    has_function_privilege('authenticated', 'public.panel_set_my_card_consent(text)', 'execute')
    and not has_function_privilege('anon', 'public.panel_set_my_card_consent(text)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('panel_my_card_consent yalniz authenticated',
    has_function_privilege('authenticated', 'public.panel_my_card_consent()', 'execute')
    and not has_function_privilege('anon', 'public.panel_my_card_consent()', 'execute'));
  v_rapor := v_rapor || pg_temp.k('ic fonksiyonlar kapali',
    not has_function_privilege('anon', 'public._card_consent_version()', 'execute')
    and not has_function_privilege('authenticated', 'public._card_consent_version()', 'execute')
    and not has_function_privilege('authenticated', 'public._barbers_card_consent_guard()', 'execute'));
  -- salon_cards dönüşünde onay/berber alanı yok
  v_rapor := v_rapor || pg_temp.k('salon_cards donus alanlari',
    (select array_agg(a order by a)::text from unnest(
       (select p.proargnames from pg_proc p where p.oid = 'public.salon_cards()'::regprocedure)) a)
    = '{address,avg_stars,card_photo_path,city,id,n,name,slug}');

  v_kaldi := (length(v_rapor) - length(replace(v_rapor, ' KALDI ', ''))) / length(' KALDI ');
  raise exception 'TEST % KALDI |%', v_kaldi, case when v_rapor = '' then ' hepsi gecti' else v_rapor end;
end $$;
