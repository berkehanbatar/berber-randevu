-- Migration 19: geçmiş tarihli gelme işareti maddeleri. Tamamını SQL Editor'da tek seferde çalıştır (postgres).
-- API geçmiş randevu yaratmaya izin vermediği için satırlar burada tarih kaydırılarak (now() - aralık)
-- doğrudan eklenir; panel kullanıcıları request.jwt.claims + "set local role authenticated" ile
-- taklit edilir. Sonuç hata mesajındadır: beklenen "TEST 0 KALDI | hepsi gecti".
-- raise exception her şeyi (yardımcı fonksiyonlar, test satırları, geçici aktiflik/user_id
-- değişiklikleri) geri alır, veri kalmaz.
-- Gerekenler: demo-berber salonu, user_id'si dolu aktif bir berber (Mehmet), ikinci aktif berber,
-- test-salon-b salonu (B sahibi). Not: "devam eden" satır şu an ±1 dk'lık aralıkta; Ahmet'in o an
-- gerçek bir randevusu varsa EXCLUDE kısıtı hata verir, birkaç dakika sonra yeniden çalıştır.

-- Kullanıcı taklidiyle çağrı: hata metnini ya da yeni durumu döndürür.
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

-- Koşul tutmazsa rapora " KALDI <ad>;" ekler.
create or replace function pg_temp.k(p_ad text, p_ok boolean, p_ek text default null)
returns text language sql as $f$
  select case when coalesce(p_ok, false) then ''
              else ' KALDI ' || p_ad || coalesce('=' || p_ek, '') || ';' end;
$f$;

do $$
declare
  v_salon uuid; v_owner uuid; v_salon_b uuid; v_owner_b uuid; v_svc uuid;
  v_mehmet uuid; v_mehmet_uid uuid; v_ahmet uuid; v_berber_b uuid;
  v_p1 uuid; v_pm uuid; v_pm2 uuid; v_pa uuid; v_pp uuid; v_f uuid; v_o uuid; v_s uuid; v_c uuid; v_d uuid;
  v_gun timestamptz := date_trunc('day', now()) - interval '2 days';
  v_eski timestamptz := now() - interval '1 hour';
  v_s1 text; v_r record; v_rapor text := ''; v_kaldi int;
begin
  select s.id, s.owner_id into v_salon, v_owner from public.salons s where s.slug = 'demo-berber';
  select s.id, s.owner_id into v_salon_b, v_owner_b from public.salons s where s.slug = 'test-salon-b';
  select b.id, b.user_id into v_mehmet, v_mehmet_uid from public.barbers b
   where b.salon_id = v_salon and b.active and b.user_id is not null limit 1;
  select b.id into v_ahmet from public.barbers b
   where b.salon_id = v_salon and b.active and b.id <> v_mehmet limit 1;
  select sv.id into v_svc from public.services sv where sv.salon_id = v_salon limit 1;
  if v_owner is null or v_owner_b is null or v_mehmet is null or v_ahmet is null or v_svc is null then
    raise exception 'TEST ATLANDI: demo verisi eksik';
  end if;

  -- Tarih kaydırmalı satırlar: 2 gün önce gece 00:0x UTC, 1 dk'lık (gerçek randevuyla çakışmasın)
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
  values (v_salon, v_ahmet,  v_svc, v_gun + interval '1 min',  v_gun + interval '2 min',  'phone', 'Gecmis Bir',    '+905321110001') returning id into v_p1;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
  values (v_salon, v_mehmet, v_svc, v_gun + interval '3 min',  v_gun + interval '4 min',  'phone', 'Gecmis Mehmet', '+905321110002') returning id into v_pm;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
  values (v_salon, v_ahmet,  v_svc, v_gun + interval '5 min',  v_gun + interval '6 min',  'phone', 'Gecmis Ahmet',  '+905321110003') returning id into v_pa;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
  values (v_salon, v_mehmet, v_svc, v_gun + interval '9 min',  v_gun + interval '10 min', 'phone', 'Gecmis Mehmet2','+905321110008') returning id into v_pm2;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
  values (v_salon, v_ahmet,  v_svc, v_gun + interval '11 min', v_gun + interval '12 min', 'phone', 'Pasif Salon',   '+905321110009') returning id into v_pp;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
  values (v_salon, v_ahmet,  v_svc, now() + interval '2 days', now() + interval '2 days 1 min', 'phone', 'Gelecek', '+905321110004') returning id into v_f;
  -- Başlamış ama bitmemiş
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
  values (v_salon, v_ahmet,  v_svc, now() - interval '1 min', now() + interval '1 min', 'phone', 'Devam Eden', '+905321110010') returning id into v_d;
  -- 7 gün sınırı bitişten: 7 gün + 1 dk önce biten reddedilir, 6 gün 23 saat önce biten kabul edilir
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
  values (v_salon, v_ahmet,  v_svc, now() - interval '7 days 2 min', now() - interval '7 days 1 min', 'phone', 'Cok Eski', '+905321110005') returning id into v_o;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
  values (v_salon, v_ahmet,  v_svc, now() - interval '7 days', now() - interval '6 days 23 hours', 'phone', 'Sinirda', '+905321110006') returning id into v_s;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, status, source, customer_name, customer_phone, cancelled_at, cancelled_by)
  values (v_salon, v_ahmet,  v_svc, v_gun + interval '7 min', v_gun + interval '8 min', 'cancelled', 'phone', 'Iptal', '+905321110007', now(), 'salon') returning id into v_c;

  -- 1) Sahip işaretler; geçişlerde ilk işaret anı korunur
  v_s1 := pg_temp.isaretle(v_owner, v_p1, true);
  v_rapor := v_rapor || pg_temp.k('sahip geldi isaretler', v_s1 = 'completed', v_s1);
  -- Tek işlemde now() sabit: anı geçmişe çekip korunduğunu ölç
  update public.appointments set attendance_marked_at = v_eski where id = v_p1;
  v_s1 := pg_temp.isaretle(v_owner, v_p1, false);
  select a.status, a.attendance_marked_at, a.attendance_marked_by into v_r from public.appointments a where a.id = v_p1;
  v_rapor := v_rapor || pg_temp.k('completed->no_show', v_s1 = 'no_show' and v_r.status = 'no_show', v_s1);
  v_rapor := v_rapor || pg_temp.k('completed->no_show isaret ani korunur', v_r.attendance_marked_at = v_eski);
  v_s1 := pg_temp.isaretle(v_owner, v_p1, true);
  select a.status, a.attendance_marked_at, a.attendance_marked_by into v_r from public.appointments a where a.id = v_p1;
  v_rapor := v_rapor || pg_temp.k('no_show->completed tekrar gecis', v_s1 = 'completed' and v_r.status = 'completed', v_s1);
  v_rapor := v_rapor || pg_temp.k('tekrar geciste isaret ani korunur', v_r.attendance_marked_at = v_eski);
  v_s1 := pg_temp.isaretle(v_owner, v_p1, true);
  select a.attendance_marked_at, a.attendance_marked_by into v_r from public.appointments a where a.id = v_p1;
  v_rapor := v_rapor || pg_temp.k('ayni isaret no-op', v_s1 = 'completed' and v_r.attendance_marked_at = v_eski, v_s1);
  v_rapor := v_rapor || pg_temp.k('isaretleyen sahip', v_r.attendance_marked_by = v_owner);

  -- 2) Başka salonun sahibi
  v_s1 := pg_temp.isaretle(v_owner_b, v_p1, false);
  v_rapor := v_rapor || pg_temp.k('baska salonun sahibi isaretleyemez', v_s1 = 'NOT_CHANGEABLE', v_s1);
  v_s1 := pg_temp.isaretle(v_owner_b, v_pa, true);
  v_rapor := v_rapor || pg_temp.k('B isaretsiz randevuyu isaretleyemez', v_s1 = 'NOT_CHANGEABLE', v_s1);

  -- 3) Berber yalnız kendi randevusu
  v_s1 := pg_temp.isaretle(v_mehmet_uid, v_pm, true);
  select a.status, a.attendance_marked_by into v_r from public.appointments a where a.id = v_pm;
  v_rapor := v_rapor || pg_temp.k('berber kendi gecmis randevusunu isaretler',
                                   v_s1 = 'completed' and v_r.attendance_marked_by = v_mehmet_uid, v_s1);
  v_s1 := pg_temp.isaretle(v_mehmet_uid, v_pa, true);
  v_rapor := v_rapor || pg_temp.k('berber baskasinin randevusunu isaretleyemez', v_s1 = 'NOT_CHANGEABLE', v_s1);

  -- 4) Zaman kuralları ve iptal
  v_s1 := pg_temp.isaretle(v_owner, v_f, true);
  v_rapor := v_rapor || pg_temp.k('baslamamis NOT_STARTED', v_s1 = 'NOT_STARTED', v_s1);
  v_s1 := pg_temp.isaretle(v_owner, v_d, true);
  v_rapor := v_rapor || pg_temp.k('baslamis ama bitmemis NOT_STARTED', v_s1 = 'NOT_STARTED', v_s1);
  v_s1 := pg_temp.isaretle(v_owner, v_o, true);
  v_rapor := v_rapor || pg_temp.k('7 gunu gecmis TOO_OLD', v_s1 = 'TOO_OLD', v_s1);
  v_s1 := pg_temp.isaretle(v_owner, v_s, true);
  v_rapor := v_rapor || pg_temp.k('6g23s once biten kabul', v_s1 = 'completed', v_s1);
  v_s1 := pg_temp.isaretle(v_owner, v_c, true);
  v_rapor := v_rapor || pg_temp.k('iptal NOT_CHANGEABLE', v_s1 = 'NOT_CHANGEABLE', v_s1);

  -- 5) Pasif berber işaretleyemez (yeniden aktif olunca işaretler)
  update public.barbers set active = false where id = v_mehmet;
  v_s1 := pg_temp.isaretle(v_mehmet_uid, v_pm2, true);
  v_rapor := v_rapor || pg_temp.k('pasif berber isaretleyemez', v_s1 = 'NOT_CHANGEABLE', v_s1);
  update public.barbers set active = true where id = v_mehmet;
  v_s1 := pg_temp.isaretle(v_mehmet_uid, v_pm2, true);
  v_rapor := v_rapor || pg_temp.k('yeniden aktif berber isaretler', v_s1 = 'completed', v_s1);

  -- 6) Hesap başka salondaki berbere taşınınca eski salonun randevusu işaretlenemez
  if v_salon_b is not null then
    select b.id into v_berber_b from public.barbers b where b.salon_id = v_salon_b limit 1;
    if v_berber_b is null then
      insert into public.barbers (salon_id, name) values (v_salon_b, 'Test Berber') returning id into v_berber_b;
    end if;
    update public.barbers set user_id = null where id = v_mehmet;
    update public.barbers set user_id = v_mehmet_uid, active = true where id = v_berber_b;
    v_s1 := pg_temp.isaretle(v_mehmet_uid, v_pm2, false);
    select a.status into v_r from public.appointments a where a.id = v_pm2;
    v_rapor := v_rapor || pg_temp.k('tasinan hesap eski salonu isaretleyemez',
                                     v_s1 = 'NOT_CHANGEABLE' and v_r.status = 'completed', v_s1);
    update public.barbers set user_id = null where id = v_berber_b;
    update public.barbers set user_id = v_mehmet_uid where id = v_mehmet;
  end if;

  -- 7) Pasif salonun sahibi de berberi de işaretleyemez (migration 26: owns_salon aktif salon ister)
  update public.salons set active = false where id = v_salon;
  v_s1 := pg_temp.isaretle(v_owner, v_pp, true);
  v_rapor := v_rapor || pg_temp.k('pasif salonun sahibi isaretleyemez', v_s1 = 'NOT_CHANGEABLE', v_s1);
  v_s1 := pg_temp.isaretle(v_mehmet_uid, v_pm, false);
  v_rapor := v_rapor || pg_temp.k('pasif salonun berberi isaretleyemez', v_s1 = 'NOT_CHANGEABLE', v_s1);
  update public.salons set active = true where id = v_salon;

  -- 8) Yetkisiz denemeler hiçbir şey yazmadı
  select a.status, a.attendance_marked_at into v_r from public.appointments a where a.id = v_pa;
  v_rapor := v_rapor || pg_temp.k('yetkisiz isaret yazilmadi', v_r.status = 'confirmed' and v_r.attendance_marked_at is null);

  -- 9) Kısıt: işaret anı yalnız geldi/gelmedi ile birlikte
  begin
    update public.appointments set attendance_marked_at = now() where id = v_pa;
    v_rapor := v_rapor || pg_temp.k('kisit confirmed+isaret ani reddeder', false);
  exception when check_violation then null;
  end;
  begin
    update public.appointments set status = 'completed' where id = v_pa;
    v_rapor := v_rapor || pg_temp.k('kisit isaretsiz completed reddeder', false);
  exception when check_violation then null;
  end;

  -- 10) Yetkiler
  v_rapor := v_rapor || pg_temp.k('anon execute yok',
    not has_function_privilege('anon', 'public.panel_mark_attendance(uuid, boolean)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('service_role execute yok',
    not has_function_privilege('service_role', 'public.panel_mark_attendance(uuid, boolean)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('authenticated execute var',
    has_function_privilege('authenticated', 'public.panel_mark_attendance(uuid, boolean)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('authenticated tablo UPDATE yok',
    not has_table_privilege('authenticated', 'public.appointments', 'UPDATE'));
  v_rapor := v_rapor || pg_temp.k('authenticated attendance_marked_at okur, yazamaz',
    has_column_privilege('authenticated', 'public.appointments', 'attendance_marked_at', 'select')
    and not has_column_privilege('authenticated', 'public.appointments', 'attendance_marked_at', 'update'));
  v_rapor := v_rapor || pg_temp.k('attendance_marked_by kapali',
    not has_column_privilege('authenticated', 'public.appointments', 'attendance_marked_by', 'select'));
  v_rapor := v_rapor || pg_temp.k('anon attendance_marked_at okuyamaz',
    not has_column_privilege('anon', 'public.appointments', 'attendance_marked_at', 'select'));

  v_kaldi := (length(v_rapor) - length(replace(v_rapor, ' KALDI ', ''))) / length(' KALDI ');
  raise exception 'TEST % KALDI |%', v_kaldi, case when v_rapor = '' then ' hepsi gecti' else v_rapor end;
end $$;
