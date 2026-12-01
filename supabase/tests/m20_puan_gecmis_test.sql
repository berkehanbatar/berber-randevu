-- Migration 20: geçmiş tarihli puan maddeleri. Tamamını SQL Editor'da tek seferde çalıştır (postgres).
-- API geçmiş/"geldi" işaretli randevu yaratamadığı için satırlar burada tarih kaydırılarak doğrudan
-- eklenir; online randevunun jetonu test içinde üretilip özeti (sha256) satıra yazılır.
-- İşlem içinde now() sabittir: 60 sn sınırı updated_at geriye çekilerek (created_at de 2 saat geriye
-- çekilir: updated_at >= created_at kısıtı), 14 gün sınırı
-- attendance_marked_at kaydırılarak sınanır. Panel kullanıcısı request.jwt.claims + "set local role
-- authenticated" ile taklit edilir. Sonuç hata mesajındadır: beklenen "TEST 0 KALDI | hepsi gecti".
-- raise exception her şeyi (yardımcı fonksiyonlar, test satırları, geçici salon pasifliği) geri alır.
-- Gerekenler: demo-berber salonu (sahibi), aktif bir berber, bir hizmet. Satırlar 2 ve 15 gün önce
-- gece 00:2x UTC'de 1 dk'lık aralıklardır; aynı berberin o an gerçek randevusu varsa EXCLUDE hata verir.

-- Puan RPC'si: hata metnini ya da "yildiz|kalan|t" (t = yazıldı, f = no-op) döndürür.
create or replace function pg_temp.puanla(p_token text, p_stars int)
returns text language plpgsql as $f$
declare v record;
begin
  select * into v from public.rate_appointment_by_token(p_token, p_stars::smallint);
  return v.stars || '|' || v.edits_left || '|' || case when v.changed then 't' else 'f' end;
exception when others then
  return sqlerrm;
end $f$;

-- Panel kullanıcısı taklidiyle gelme işareti: hata metnini ya da yeni durumu döndürür.
create or replace function pg_temp.isaretle(p_uid uuid, p_appt uuid, p_att boolean)
returns text language plpgsql as $f$
declare v text;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    v := public.panel_mark_attendance(p_appt, p_att);
  exception when others then
    v := sqlerrm;
  end;
  execute 'reset role';
  return v;
end $f$;

create or replace function pg_temp.jeton()
returns text language sql as $f$
  select md5(random()::text || clock_timestamp()::text) || md5(clock_timestamp()::text || random()::text);
$f$;

-- Koşul tutmazsa rapora " KALDI <ad>;" ekler.
create or replace function pg_temp.k(p_ad text, p_ok boolean, p_ek text default null)
returns text language sql as $f$
  select case when coalesce(p_ok, false) then ''
              else ' KALDI ' || p_ad || coalesce('=' || p_ek, '') || ';' end;
$f$;

do $$
declare
  v_salon uuid; v_owner uuid; v_berber uuid; v_svc uuid;
  v_gun   timestamptz := date_trunc('day', now()) - interval '2 days';
  v_eski  timestamptz := date_trunc('day', now()) - interval '15 days';
  -- jetonlar
  t_ana text := pg_temp.jeton(); t_esik text := pg_temp.jeton(); t_kapali text := pg_temp.jeton();
  t_isaretsiz text := pg_temp.jeton(); t_gelmedi text := pg_temp.jeton(); t_iptal text := pg_temp.jeton();
  t_tel text := pg_temp.jeton(); t_anonim text := pg_temp.jeton(); t_sonra text := pg_temp.jeton();
  t_tam14 text := pg_temp.jeton();
  v_ana uuid; v_esik uuid; v_gelmedi uuid; v_sonra uuid; v_isaretsiz uuid; v_baska_salon uuid;
  v_s1 text; v_r record; v_g record; v_rapor text := ''; v_kaldi int;
begin
  select s.id, s.owner_id into v_salon, v_owner from public.salons s where s.slug = 'demo-berber';
  select b.id into v_berber from public.barbers b where b.salon_id = v_salon and b.active limit 1;
  select bs.service_id into v_svc from public.barber_services bs where bs.barber_id = v_berber limit 1;
  if v_owner is null or v_berber is null or v_svc is null then
    raise exception 'TEST ATLANDI: demo verisi eksik';
  end if;

  -- Ana satır: 2 gün önce, online, "geldi" 1 gün önce işaretlenmiş
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source,
         customer_name, customer_phone, manage_token_hash, status, attendance_marked_at)
  values (v_salon, v_berber, v_svc, v_gun + interval '21 min', v_gun + interval '22 min', 'online',
          'Puan Ana', '+905321120001', sha256(convert_to(t_ana, 'UTF8')), 'completed', now() - interval '1 day')
  returning id into v_ana;
  -- 14 gün sınırı: işaret 13 gün 23 saat önce (açık) ve 14 gün 1 dk önce (kapalı)
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source,
         customer_name, customer_phone, manage_token_hash, status, attendance_marked_at)
  values (v_salon, v_berber, v_svc, v_eski + interval '21 min', v_eski + interval '22 min', 'online',
          'Puan Esik', '+905321120002', sha256(convert_to(t_esik, 'UTF8')), 'completed', now() - interval '13 days 23 hours')
  returning id into v_esik;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source,
         customer_name, customer_phone, manage_token_hash, status, attendance_marked_at)
  values (v_salon, v_berber, v_svc, v_eski + interval '23 min', v_eski + interval '24 min', 'online',
          'Puan Kapali', '+905321120003', sha256(convert_to(t_kapali, 'UTF8')), 'completed', now() - interval '14 days 1 min');
  -- İşaretsiz (confirmed), gelmedi, iptal
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source,
         customer_name, customer_phone, manage_token_hash)
  values (v_salon, v_berber, v_svc, v_gun + interval '23 min', v_gun + interval '24 min', 'online',
          'Puan Isaretsiz', '+905321120004', sha256(convert_to(t_isaretsiz, 'UTF8')))
  returning id into v_isaretsiz;
  -- Tam 14 gün sınırı: işaret anı = now() - 14 gün (rate_until = now(), hâlâ açık)
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source,
         customer_name, customer_phone, manage_token_hash, status, attendance_marked_at)
  values (v_salon, v_berber, v_svc, v_eski + interval '25 min', v_eski + interval '26 min', 'online',
          'Puan Tam14', '+905321120009', sha256(convert_to(t_tam14, 'UTF8')), 'completed', now() - interval '14 days');
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source,
         customer_name, customer_phone, manage_token_hash, status, attendance_marked_at)
  values (v_salon, v_berber, v_svc, v_gun + interval '25 min', v_gun + interval '26 min', 'online',
          'Puan Gelmedi', '+905321120005', sha256(convert_to(t_gelmedi, 'UTF8')), 'no_show', now() - interval '1 day')
  returning id into v_gelmedi;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, status, source,
         customer_name, customer_phone, manage_token_hash, cancelled_at, cancelled_by)
  values (v_salon, v_berber, v_svc, v_gun + interval '27 min', v_gun + interval '28 min', 'cancelled', 'online',
          'Puan Iptal', '+905321120006', sha256(convert_to(t_iptal, 'UTF8')), now(), 'customer');
  -- Telefon randevusu (normalde jetonsuz; burada jeton yazılsa bile source kontrolü reddeder)
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source,
         customer_name, customer_phone, manage_token_hash, status, attendance_marked_at)
  values (v_salon, v_berber, v_svc, v_gun + interval '29 min', v_gun + interval '30 min', 'phone',
          'Puan Telefon', '+905321120007', sha256(convert_to(t_tel, 'UTF8')), 'completed', now() - interval '1 day');
  -- Anonimleşmiş (gerçekte jeton özeti de silinir; anonymized_at kontrolünü ayrıca sınamak için kalır)
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source,
         customer_name, customer_phone, manage_token_hash, status, attendance_marked_at, anonymized_at)
  values (v_salon, v_berber, v_svc, v_gun + interval '31 min', v_gun + interval '32 min', 'online',
          null, null, sha256(convert_to(t_anonim, 'UTF8')), 'completed', now() - interval '1 day', now());
  -- Panelde "geldi" işaretlenip sonra puanlanacak satır (işaret now() ile yazılır)
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source,
         customer_name, customer_phone, manage_token_hash)
  values (v_salon, v_berber, v_svc, v_gun + interval '33 min', v_gun + interval '34 min', 'online',
          'Puan Sonra', '+905321120008', sha256(convert_to(t_sonra, 'UTF8')))
  returning id into v_sonra;

  -- 1) Girdi ve jeton
  v_s1 := pg_temp.puanla(t_ana, 0);
  v_rapor := v_rapor || pg_temp.k('0 yildiz INVALID_INPUT', v_s1 = 'INVALID_INPUT', v_s1);
  v_s1 := pg_temp.puanla(t_ana, 6);
  v_rapor := v_rapor || pg_temp.k('6 yildiz INVALID_INPUT', v_s1 = 'INVALID_INPUT', v_s1);
  v_s1 := pg_temp.puanla('zz', 4);
  v_rapor := v_rapor || pg_temp.k('bicimsiz jeton NOT_FOUND', v_s1 = 'NOT_FOUND', v_s1);
  v_s1 := pg_temp.puanla(pg_temp.jeton(), 4);
  v_rapor := v_rapor || pg_temp.k('bilinmeyen jeton NOT_FOUND', v_s1 = 'NOT_FOUND', v_s1);

  -- 2) Puanlanamayanlar
  v_s1 := pg_temp.puanla(t_isaretsiz, 4);
  v_rapor := v_rapor || pg_temp.k('isaretsiz NOT_ATTENDED', v_s1 = 'NOT_ATTENDED', v_s1);
  v_s1 := pg_temp.puanla(t_gelmedi, 4);
  v_rapor := v_rapor || pg_temp.k('no_show NOT_ATTENDED', v_s1 = 'NOT_ATTENDED', v_s1);
  v_s1 := pg_temp.puanla(t_iptal, 4);
  v_rapor := v_rapor || pg_temp.k('iptal NOT_ATTENDED', v_s1 = 'NOT_ATTENDED', v_s1);
  v_s1 := pg_temp.puanla(t_tel, 4);
  v_rapor := v_rapor || pg_temp.k('telefon randevusu NOT_FOUND', v_s1 = 'NOT_FOUND', v_s1);
  v_s1 := pg_temp.puanla(t_anonim, 4);
  v_rapor := v_rapor || pg_temp.k('anonimlesmis NOT_FOUND', v_s1 = 'NOT_FOUND', v_s1);

  -- 3) 14 gün sınırı (işaret anından)
  v_s1 := pg_temp.puanla(t_kapali, 4);
  v_rapor := v_rapor || pg_temp.k('14 gun 1 dk once isaretli WINDOW_CLOSED', v_s1 = 'WINDOW_CLOSED', v_s1);
  v_s1 := pg_temp.puanla(t_esik, 4);
  v_rapor := v_rapor || pg_temp.k('13 gun 23 saat once isaretli kabul', v_s1 = '4|3|t', v_s1);
  -- Pencere kapanınca var olan puan da değiştirilemez
  update public.appointments set attendance_marked_at = now() - interval '14 days 1 min' where id = v_esik;
  update public.appointment_ratings set created_at = now() - interval '2 hours', updated_at = now() - interval '1 hour' where appointment_id = v_esik;
  v_s1 := pg_temp.puanla(t_esik, 2);
  v_rapor := v_rapor || pg_temp.k('pencere kapaninca degisiklik WINDOW_CLOSED', v_s1 = 'WINDOW_CLOSED', v_s1);

  -- 4) İlk puan INSERT; satırda yalnız beklenen alanlar
  v_s1 := pg_temp.puanla(t_ana, 3);
  v_rapor := v_rapor || pg_temp.k('ilk puan', v_s1 = '3|3|t', v_s1);
  select r.* into v_r from public.appointment_ratings r where r.appointment_id = v_ana;
  v_rapor := v_rapor || pg_temp.k('puan satiri dogru',
    v_r.stars = 3 and v_r.edit_count = 0 and v_r.salon_id = v_salon and v_r.created_at = v_r.updated_at);

  -- 5) Aynı yıldız no-op (hak harcamaz, 60 sn'ye takılmaz); hemen farklı yıldız TOO_FAST
  v_s1 := pg_temp.puanla(t_ana, 3);
  v_rapor := v_rapor || pg_temp.k('ayni yildiz no-op (changed=false)', v_s1 = '3|3|f', v_s1);
  v_s1 := pg_temp.puanla(t_ana, 5);
  v_rapor := v_rapor || pg_temp.k('60 sn dolmadan TOO_FAST', v_s1 = 'TOO_FAST', v_s1);
  update public.appointment_ratings set created_at = now() - interval '2 hours', updated_at = now() - interval '59 seconds' where appointment_id = v_ana;
  v_s1 := pg_temp.puanla(t_ana, 5);
  v_rapor := v_rapor || pg_temp.k('59 sn sonra TOO_FAST', v_s1 = 'TOO_FAST', v_s1);

  -- 6) Değişiklik UPDATE olur, edit_count artar, en çok 3
  update public.appointment_ratings set created_at = now() - interval '2 hours', updated_at = now() - interval '61 seconds' where appointment_id = v_ana;
  v_s1 := pg_temp.puanla(t_ana, 5);
  select r.* into v_r from public.appointment_ratings r where r.appointment_id = v_ana;
  v_rapor := v_rapor || pg_temp.k('1. degisiklik', v_s1 = '5|2|t' and v_r.stars = 5 and v_r.edit_count = 1
                                   and v_r.updated_at = now(), v_s1);
  update public.appointment_ratings set created_at = now() - interval '2 hours', updated_at = now() - interval '61 seconds' where appointment_id = v_ana;
  v_s1 := pg_temp.puanla(t_ana, 4);
  v_rapor := v_rapor || pg_temp.k('2. degisiklik', v_s1 = '4|1|t', v_s1);
  update public.appointment_ratings set created_at = now() - interval '2 hours', updated_at = now() - interval '61 seconds' where appointment_id = v_ana;
  v_s1 := pg_temp.puanla(t_ana, 2);
  v_rapor := v_rapor || pg_temp.k('3. degisiklik', v_s1 = '2|0|t', v_s1);
  update public.appointment_ratings set created_at = now() - interval '2 hours', updated_at = now() - interval '61 seconds' where appointment_id = v_ana;
  v_s1 := pg_temp.puanla(t_ana, 1);
  v_rapor := v_rapor || pg_temp.k('4. degisiklik EDIT_LIMIT', v_s1 = 'EDIT_LIMIT', v_s1);
  select count(*)::int as n, max(r.stars) as s, max(r.edit_count) as e into v_r
  from public.appointment_ratings r where r.appointment_id = v_ana;
  v_rapor := v_rapor || pg_temp.k('randevu basina tek satir, son puan kalir', v_r.n = 1 and v_r.s = 2 and v_r.e = 3);
  begin
    update public.appointment_ratings set edit_count = 4 where appointment_id = v_ana;
    v_rapor := v_rapor || pg_temp.k('kisit edit_count<=3', false);
  exception when check_violation then null;
  end;

  -- 7) get_appointment_by_token puan durumu
  select g.* into v_g from public.get_appointment_by_token(t_ana) g;
  v_rapor := v_rapor || pg_temp.k('get: puanli, hak bitti',
    v_g.my_stars = 2 and v_g.edits_left = 0 and not v_g.can_rate
    and v_g.rate_until = v_g.attendance_marked_at + interval '14 days');
  select g.* into v_g from public.get_appointment_by_token(t_isaretsiz) g;
  v_rapor := v_rapor || pg_temp.k('get: isaretsiz puanlanamaz',
    v_g.rate_until is null and v_g.my_stars is null and v_g.edits_left is null and not v_g.can_rate);
  select g.* into v_g from public.get_appointment_by_token(t_esik) g;
  v_rapor := v_rapor || pg_temp.k('get: pencere kapali, verilen puan gorunur',
    v_g.my_stars = 4 and v_g.rate_until < now() and not v_g.can_rate);
  select g.* into v_g from public.get_appointment_by_token(t_tel) g;
  v_rapor := v_rapor || pg_temp.k('get: telefon randevusu puanlanamaz', v_g.rate_until is null and not v_g.can_rate);

  -- 8) Panel: puan sonrası durum kilitli; puansız satırda geçiş serbest
  v_s1 := pg_temp.isaretle(v_owner, v_ana, false);
  v_rapor := v_rapor || pg_temp.k('puanli randevu gelmedi RATED_LOCKED', v_s1 = 'RATED_LOCKED', v_s1);
  v_s1 := pg_temp.isaretle(v_owner, v_ana, true);
  v_rapor := v_rapor || pg_temp.k('puanli randevu ayni isaret de RATED_LOCKED', v_s1 = 'RATED_LOCKED', v_s1);
  select a.status into v_r from public.appointments a where a.id = v_ana;
  v_rapor := v_rapor || pg_temp.k('puanli randevu completed kalir', v_r.status = 'completed');
  v_s1 := pg_temp.isaretle(v_owner, v_gelmedi, true);
  v_rapor := v_rapor || pg_temp.k('puansiz no_show->completed serbest', v_s1 = 'completed', v_s1);
  v_s1 := pg_temp.isaretle(v_owner, v_gelmedi, false);
  v_rapor := v_rapor || pg_temp.k('puansiz completed->no_show serbest', v_s1 = 'no_show', v_s1);

  -- 9) Panelde "geldi" işaretlenen online randevu puanlanır; sonra kilitlenir
  v_s1 := pg_temp.isaretle(v_owner, v_sonra, true);
  v_rapor := v_rapor || pg_temp.k('panel geldi isaretler', v_s1 = 'completed', v_s1);
  v_s1 := pg_temp.puanla(t_sonra, 5);
  v_rapor := v_rapor || pg_temp.k('isaret sonrasi puan', v_s1 = '5|3|t', v_s1);
  select g.* into v_g from public.get_appointment_by_token(t_sonra) g;
  v_rapor := v_rapor || pg_temp.k('get: pencere 14 gun, acik',
    v_g.rate_until = now() + interval '14 days' and v_g.can_rate and v_g.edits_left = 3 and v_g.my_stars = 5);
  v_s1 := pg_temp.isaretle(v_owner, v_sonra, false);
  v_rapor := v_rapor || pg_temp.k('isaret sonrasi puan kilitler', v_s1 = 'RATED_LOCKED', v_s1);

  -- 10) Pasif salon puan veremez
  update public.salons set active = false where id = v_salon;
  update public.appointment_ratings set created_at = now() - interval '2 hours', updated_at = now() - interval '61 seconds' where appointment_id = v_sonra;
  v_s1 := pg_temp.puanla(t_sonra, 3);
  v_rapor := v_rapor || pg_temp.k('pasif salon NOT_FOUND', v_s1 = 'NOT_FOUND', v_s1);
  update public.salons set active = true where id = v_salon;

  -- 11) Tam 14 gün sınırında get.can_rate ile rate tutarlı (ikisi de açık sayar)
  select g.* into v_g from public.get_appointment_by_token(t_tam14) g;
  v_rapor := v_rapor || pg_temp.k('get: tam 14 gun sinirinda can_rate', v_g.rate_until = now() and v_g.can_rate);
  v_s1 := pg_temp.puanla(t_tam14, 4);
  v_rapor := v_rapor || pg_temp.k('rate: tam 14 gun sinirinda kabul (get ile tutarli)', v_s1 = '4|3|t', v_s1);

  -- 12) Tutarlılık kısıtları (postgres olarak doğrudan yazım)
  select s.id into v_baska_salon from public.salons s where s.id <> v_salon limit 1;
  begin
    insert into public.appointment_ratings (appointment_id, salon_id, stars)
    values (v_isaretsiz, coalesce(v_baska_salon, gen_random_uuid()), 3);
    v_rapor := v_rapor || pg_temp.k('salon_id uyusmaz INSERT FK ile reddedilir', false);
  exception when foreign_key_violation then null;
  end;
  begin
    update public.appointment_ratings set updated_at = created_at - interval '1 second' where appointment_id = v_ana;
    v_rapor := v_rapor || pg_temp.k('kisit updated_at>=created_at', false);
  exception when check_violation then null;
  end;

  -- 13) Puanlı randevu SONRA anonimleşir: puan satırı kalır, rate NOT_FOUND, işaretleyen silinir.
  -- v_sonra 2 yıl + 1 gün geriye kaydırılıp gerçek anonimleştirme fonksiyonu çağrılır
  -- (aynı işlemde başka eski satırlar da anonimleşebilir; sonda hepsi geri alınır).
  select a.attendance_marked_by into v_r from public.appointments a where a.id = v_sonra;
  v_rapor := v_rapor || pg_temp.k('anonimlesme oncesi isaretleyen dolu', v_r.attendance_marked_by = v_owner);
  update public.appointments
     set starts_at = starts_at - interval '2 years 1 day', ends_at = ends_at - interval '2 years 1 day'
   where id = v_sonra;
  perform public.anonymize_old_appointments();
  select a.anonymized_at, a.customer_name, a.customer_phone, a.manage_token_hash, a.attendance_marked_by,
         a.attendance_marked_at, a.status
    into v_r from public.appointments a where a.id = v_sonra;
  v_rapor := v_rapor || pg_temp.k('anonimlesti, kisisel alanlar ve isaretleyen bos',
    v_r.anonymized_at is not null and v_r.customer_name is null and v_r.customer_phone is null
    and v_r.manage_token_hash is null and v_r.attendance_marked_by is null);
  v_rapor := v_rapor || pg_temp.k('anonimlesmede durum ve isaret ani kalir',
    v_r.status = 'completed' and v_r.attendance_marked_at is not null);
  v_rapor := v_rapor || pg_temp.k('anonimlesmede puan satiri kalir',
    exists (select 1 from public.appointment_ratings r where r.appointment_id = v_sonra and r.stars = 5));
  update public.appointment_ratings set created_at = now() - interval '2 hours', updated_at = now() - interval '61 seconds' where appointment_id = v_sonra;
  v_s1 := pg_temp.puanla(t_sonra, 2);
  v_rapor := v_rapor || pg_temp.k('anonimlesmis puanli randevu rate NOT_FOUND', v_s1 = 'NOT_FOUND', v_s1);
  v_rapor := v_rapor || pg_temp.k('anonimlesmis randevu get bos',
    not exists (select 1 from public.get_appointment_by_token(t_sonra)));

  -- 14) Puanı berberle gruplayan fonksiyon/görünüm yok (plan 4.3). Bilinen iki istisna tek randevu
  -- üzerinde çalışır, toplama yapmaz: get_appointment_by_token (jeton sahibine kendi randevusu) ve
  -- panel_mark_attendance (yetki için barber_id, puandan yalnız var/yok).
  v_rapor := v_rapor || pg_temp.k('puan+barber_id fonksiyon yok',
    not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public'
                  and p.prosrc ilike '%appointment_ratings%' and p.prosrc ilike '%barber_id%'
                  and p.proname not in ('get_appointment_by_token', 'panel_mark_attendance')),
    (select string_agg(p.proname, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosrc ilike '%appointment_ratings%' and p.prosrc ilike '%barber_id%'
        and p.proname not in ('get_appointment_by_token', 'panel_mark_attendance')));
  v_rapor := v_rapor || pg_temp.k('puan+barber_id gorunum yok',
    not exists (select 1 from pg_views v
                where v.definition ilike '%appointment_ratings%' and v.definition ilike '%barber_id%'));

  -- 15) Yetkiler
  v_rapor := v_rapor || pg_temp.k('RLS acik',
    (select c.relrowsecurity from pg_class c where c.oid = 'public.appointment_ratings'::regclass));
  v_rapor := v_rapor || pg_temp.k('anon tablo yetkisi yok',
    not has_table_privilege('anon', 'public.appointment_ratings', 'SELECT,INSERT,UPDATE,DELETE'));
  v_rapor := v_rapor || pg_temp.k('authenticated tablo yetkisi yok',
    not has_table_privilege('authenticated', 'public.appointment_ratings', 'SELECT,INSERT,UPDATE,DELETE'));
  v_rapor := v_rapor || pg_temp.k('service_role tablo yetkisi yok',
    not has_table_privilege('service_role', 'public.appointment_ratings', 'SELECT,INSERT,UPDATE,DELETE'));
  v_rapor := v_rapor || pg_temp.k('anon rate execute yok',
    not has_function_privilege('anon', 'public.rate_appointment_by_token(text, smallint)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('authenticated rate execute yok',
    not has_function_privilege('authenticated', 'public.rate_appointment_by_token(text, smallint)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('service_role rate execute var',
    has_function_privilege('service_role', 'public.rate_appointment_by_token(text, smallint)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('anon get execute yok',
    not has_function_privilege('anon', 'public.get_appointment_by_token(text)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('authenticated get execute yok',
    not has_function_privilege('authenticated', 'public.get_appointment_by_token(text)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('service_role get execute var',
    has_function_privilege('service_role', 'public.get_appointment_by_token(text)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('panel_mark_attendance yalniz authenticated',
    has_function_privilege('authenticated', 'public.panel_mark_attendance(uuid, boolean)', 'execute')
    and not has_function_privilege('anon', 'public.panel_mark_attendance(uuid, boolean)', 'execute')
    and not has_function_privilege('service_role', 'public.panel_mark_attendance(uuid, boolean)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('kisisel veri sutunu yok',
    not exists (select 1 from information_schema.columns c
                where c.table_schema = 'public' and c.table_name = 'appointment_ratings'
                  and c.column_name not in ('appointment_id', 'salon_id', 'stars', 'created_at', 'updated_at', 'edit_count')));

  v_kaldi := (length(v_rapor) - length(replace(v_rapor, ' KALDI ', ''))) / length(' KALDI ');
  raise exception 'TEST % KALDI |%', v_kaldi, case when v_rapor = '' then ' hepsi gecti' else v_rapor end;
end $$;
