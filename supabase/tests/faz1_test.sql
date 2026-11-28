-- Faz 1 testleri. Supabase SQL editöründe migration'dan SONRA çalıştırılır.
-- Her şey tek işlemde yapılır ve sonunda ROLLBACK edilir: veritabanında iz bırakmaz.
-- Başarılıysa son satırda "TÜM FAZ 1 TESTLERİ GEÇTİ" görünür; değilse hata hangi testin
-- (T1, T2...) patladığını söyler.

begin;

-- ------------------------------------------------------------ test verisi (postgres)
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'sahip1@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'sahip2@test.local');
insert into public.profiles (id, full_name) values
  ('11111111-1111-1111-1111-111111111111', 'Sahip Bir'),
  ('22222222-2222-2222-2222-222222222222', 'Sahip İki');
insert into public.salons (id, slug, name, city, owner_id) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'test-salon-1', 'Test Salon 1', 'Test', '11111111-1111-1111-1111-111111111111'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'test-salon-2', 'Test Salon 2', 'Test', '22222222-2222-2222-2222-222222222222');
insert into public.barbers (id, salon_id, name) values
  ('bbbbbbbb-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'Berber A'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'aaaaaaaa-0000-0000-0000-000000000001', 'Berber B'),
  ('bbbbbbbb-0000-0000-0000-00000000000c', 'aaaaaaaa-0000-0000-0000-000000000002', 'Berber C');
insert into public.services (id, salon_id, name, duration_minutes, price) values
  ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Saç kesimi', 30, 300),
  ('cccccccc-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000002', 'Sakal', 30, 200);
-- Pazartesi 09:00-12:00, 30 dk hizmet, 15 dk adım => berber başına 11 slot
insert into public.working_hours (barber_id, weekday, start_time, end_time) values
  ('bbbbbbbb-0000-0000-0000-00000000000a', 1, '09:00', '12:00'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 1, '09:00', '12:00'),
  ('bbbbbbbb-0000-0000-0000-00000000000c', 1, '09:00', '12:00');
-- Salon 2'de bir randevu (sahip 1 bunu görmemeli)
insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, customer_name, customer_phone)
values ('aaaaaaaa-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-00000000000c',
        'cccccccc-0000-0000-0000-000000000002',
        ((current_date + (8 - extract(isodow from current_date))::int) + time '09:00') at time zone 'Europe/Istanbul',
        ((current_date + (8 - extract(isodow from current_date))::int) + time '09:30') at time zone 'Europe/Istanbul',
        'Müşteri İki', '+905000000002');

-- Önümüzdeki pazartesi
select set_config('test.day', (current_date + (8 - extract(isodow from current_date))::int)::text, true);

-- ------------------------------------------------------------ anonim müşteri
set local role anon;

do $$
declare
  d   date := current_setting('test.day')::date;
  tz  text := 'Europe/Istanbul';
  svc uuid := 'cccccccc-0000-0000-0000-000000000001';
  ba  uuid := 'bbbbbbbb-0000-0000-0000-00000000000a';
  bb  uuid := 'bbbbbbbb-0000-0000-0000-00000000000b';
  n int; r record; ok boolean;
begin
  -- T1 boş slot sayısı
  select count(*) into n from public.available_slots(svc, d, ba);
  if n <> 11 then raise exception 'T1: 11 slot bekleniyordu, %', n; end if;

  -- T2 randevu al (telefon normalize edilmeli)
  select * into r from public.book_appointment(svc, ba, (d + time '10:00') at time zone tz,
    'Ali Veli', '0532 111 22 33', 'Ali@Test.local', 'v1', 'a1');
  if r.assigned_barber_id <> ba or r.manage_token !~ '^[0-9a-f]{64}$' then
    raise exception 'T2: randevu sonucu hatalı'; end if;
  perform set_config('test.tok', r.manage_token, true);

  -- T3 çakışan slotlar düştü (09:45, 10:00, 10:15)
  select count(*) into n from public.available_slots(svc, d, ba);
  if n <> 8 then raise exception 'T3: 8 slot bekleniyordu, %', n; end if;

  -- T4 aynı berbere aynı saat => SLOT_TAKEN
  ok := false;
  begin
    perform public.book_appointment(svc, ba, (d + time '10:00') at time zone tz, 'Ayşe', '05321112234', null, 'v1', 'a1');
  exception when others then ok := sqlerrm = 'SLOT_TAKEN'; end;
  if not ok then raise exception 'T4: SLOT_TAKEN bekleniyordu'; end if;

  -- T5 "fark etmez" => boş olan B atanmalı
  select * into r from public.book_appointment(svc, null, (d + time '10:00') at time zone tz,
    'Ayşe Kaya', '05321112234', null, 'v1', 'a1');
  if r.assigned_barber_id <> bb then raise exception 'T5: berber B bekleniyordu'; end if;

  -- T6 geçersiz telefon, rıza yok
  ok := false;
  begin perform public.book_appointment(svc, ba, (d + time '11:00') at time zone tz, 'Can', '12345', null, 'v1', 'a1');
  exception when others then ok := sqlerrm = 'INVALID_PHONE'; end;
  if not ok then raise exception 'T6a: INVALID_PHONE bekleniyordu'; end if;
  ok := false;
  begin perform public.book_appointment(svc, ba, (d + time '11:00') at time zone tz, 'Can', '05320000000', null, '  ', 'a1');
  exception when others then ok := sqlerrm = 'CONSENT_REQUIRED'; end;
  if not ok then raise exception 'T6b: CONSENT_REQUIRED bekleniyordu'; end if;

  -- T7 hizalanmamış saat (10:07) reddedilir
  ok := false;
  begin perform public.book_appointment(svc, ba, (d + time '11:07') at time zone tz, 'Can', '05320000000', null, 'v1', 'a1');
  exception when others then ok := sqlerrm = 'SLOT_TAKEN'; end;
  if not ok then raise exception 'T7: hizasız saat reddedilmeliydi'; end if;

  -- T8 anonim tablolara erişemez
  ok := false;
  begin perform 1 from public.appointments;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'T8a: anon appointments okuyabildi'; end if;
  ok := false;
  begin perform 1 from public.consents;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'T8b: anon consents okuyabildi'; end if;
  ok := false;
  begin perform owner_id from public.salons;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'T8c: anon owner_id okuyabildi'; end if;
  ok := false;
  begin
    insert into public.barbers (salon_id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Sahte');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'T8d: anon berber ekleyebildi'; end if;
  select count(*) into n from public.salons where slug like 'test-salon-%';
  if n <> 2 then raise exception 'T8e: anon 2 salon görmeliydi, %', n; end if;

  -- T9 jetonla görüntüle; yanlış jeton boş döner
  select count(*) into n from public.get_appointment_by_token(current_setting('test.tok'));
  if n <> 1 then raise exception 'T9a: jetonla randevu bulunamadı'; end if;
  select count(*) into n from public.get_appointment_by_token(repeat('0', 64));
  if n <> 0 then raise exception 'T9b: yanlış jeton sonuç döndü'; end if;

  -- T10 saat değiştir: 10:00 -> 11:00, berber A korunur, eski jeton geçersiz
  select * into r from public.reschedule_appointment_by_token(current_setting('test.tok'),
    (d + time '11:00') at time zone tz);
  if r.assigned_barber_id <> ba then raise exception 'T10a: berber A korunmalıydı'; end if;
  select count(*) into n from public.get_appointment_by_token(current_setting('test.tok'));
  if n <> 0 then raise exception 'T10b: eski jeton hâlâ geçerli'; end if;
  perform set_config('test.tok', r.manage_token, true);
  select count(*) into n from public.available_slots(svc, d, ba);
  -- 10:00 boşaldı, 10:45/11:00/11:15 doldu => 11 - 3 = 8
  if n <> 8 then raise exception 'T10c: 8 slot bekleniyordu, %', n; end if;

  -- T11 iptal; ikinci iptal reddedilir; slot geri gelir
  if not public.cancel_appointment_by_token(current_setting('test.tok')) then
    raise exception 'T11a: iptal başarısız'; end if;
  ok := false;
  begin perform public.cancel_appointment_by_token(current_setting('test.tok'));
  exception when others then ok := sqlerrm = 'NOT_CHANGEABLE'; end;
  if not ok then raise exception 'T11b: ikinci iptal reddedilmeliydi'; end if;
  select count(*) into n from public.available_slots(svc, d, ba);
  if n <> 11 then raise exception 'T11c: 11 slot bekleniyordu, %', n; end if;

  -- T12 aynı telefonla 4. ileri tarihli randevu reddedilir (Ayşe'nin 1 randevusu var)
  perform public.book_appointment(svc, ba, (d + time '09:00') at time zone tz, 'Ayşe Kaya', '+90 532 111 22 34', null, 'v1', 'a1');
  perform public.book_appointment(svc, ba, (d + time '09:30') at time zone tz, 'Ayşe Kaya', '905321112234', null, 'v1', 'a1');
  ok := false;
  begin perform public.book_appointment(svc, ba, (d + time '11:00') at time zone tz, 'Ayşe Kaya', '5321112234', null, 'v1', 'a1');
  exception when others then ok := sqlerrm = 'TOO_MANY_APPOINTMENTS'; end;
  if not ok then raise exception 'T12: TOO_MANY_APPOINTMENTS bekleniyordu'; end if;
end $$;

reset role;

-- ------------------------------------------------------------ veritabanı kısıtları (postgres)
do $$
declare
  d  date := current_setting('test.day')::date;
  tz text := 'Europe/Istanbul';
  n int; ok boolean;
begin
  -- T13 telefon normalize edildi, rıza kaydı yazıldı
  select count(*) into n from public.appointments where customer_phone = '+905321112233' and customer_email = 'ali@test.local';
  if n <> 1 then raise exception 'T13a: normalize telefon/e-posta bulunamadı'; end if;
  select count(*) into n from public.consents c join public.appointments a on a.id = c.appointment_id
   where a.salon_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  if n <> 4 then raise exception 'T13b: 4 rıza kaydı bekleniyordu, %', n; end if;

  -- T14 uygulamayı atlayan doğrudan çakışan kayıt => EXCLUDE engeller
  ok := false;
  begin
    insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, customer_name, customer_phone)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000b',
            'cccccccc-0000-0000-0000-000000000001',
            (d + time '10:15') at time zone tz, (d + time '10:45') at time zone tz, 'Test Kişi', '+905000000009');
  exception when exclusion_violation then ok := true; end;
  if not ok then raise exception 'T14: çift rezervasyon engellenmedi'; end if;

  -- T15 başka salonun berberi bu salonun hizmetiyle eşleşemez
  ok := false;
  begin
    insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, customer_name, customer_phone)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000c',
            'cccccccc-0000-0000-0000-000000000001',
            (d + time '11:00') at time zone tz, (d + time '11:30') at time zone tz, 'Test Kişi', '+905000000009');
  exception when foreign_key_violation then ok := true; end;
  if not ok then raise exception 'T15: salonlar arası berber eşleşmesi engellenmedi'; end if;

  -- T16 izin slotları kapatır; pasif berber görünmez
  insert into public.time_off (barber_id, period) values ('bbbbbbbb-0000-0000-0000-00000000000b',
    tstzrange((d + time '09:00') at time zone tz, (d + time '12:00') at time zone tz));
  select count(*) into n from public.available_slots('cccccccc-0000-0000-0000-000000000001', d, 'bbbbbbbb-0000-0000-0000-00000000000b');
  if n <> 0 then raise exception 'T16a: izinde slot kalmamalıydı, %', n; end if;
  update public.barbers set active = false where id = 'bbbbbbbb-0000-0000-0000-00000000000c';
  select count(*) into n from public.available_slots('cccccccc-0000-0000-0000-000000000002', d, null);
  if n <> 0 then raise exception 'T16b: pasif berber slot vermemeli, %', n; end if;
  update public.barbers set active = true where id = 'bbbbbbbb-0000-0000-0000-00000000000c';
  update public.salons set active = false where id = 'aaaaaaaa-0000-0000-0000-000000000002';
end $$;

-- T16c pasif salonun aktif berberi/hizmeti anonime görünmez
set local role anon;
do $$
declare n int;
begin
  select count(*) into n from public.barbers where salon_id = 'aaaaaaaa-0000-0000-0000-000000000002';
  if n <> 0 then raise exception 'T16c: pasif salonun berberi göründü, %', n; end if;
  select count(*) into n from public.services where salon_id = 'aaaaaaaa-0000-0000-0000-000000000002';
  if n <> 0 then raise exception 'T16d: pasif salonun hizmeti göründü, %', n; end if;
end $$;
reset role;
update public.salons set active = true where id = 'aaaaaaaa-0000-0000-0000-000000000002';

-- ------------------------------------------------------------ salon sahibi 1 (RLS)
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
set local role authenticated;

do $$
declare
  d  date := current_setting('test.day')::date;
  tz text := 'Europe/Istanbul';
  n int; ok boolean;
begin
  -- T17 yalnız kendi salonunun randevuları
  select count(*) into n from public.appointments where salon_id = 'aaaaaaaa-0000-0000-0000-000000000002';
  if n <> 0 then raise exception 'T17a: sahip 1 salon 2 randevusunu gördü'; end if;
  select count(*) into n from public.appointments;
  if n = 0 then raise exception 'T17b: sahip 1 kendi randevularını göremedi'; end if;
  select count(*) into n from public.profiles where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');
  if n <> 1 then raise exception 'T17c: yalnız kendi profili görünmeli, %', n; end if;

  -- T18 başka salonun berberini değiştiremez (satır görünmez => 0 satır)
  update public.barbers set name = 'Hack' where id = 'bbbbbbbb-0000-0000-0000-00000000000c';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'T18a: başka salonun berberi değişti'; end if;
  ok := false;
  begin insert into public.barbers (salon_id, name) values ('aaaaaaaa-0000-0000-0000-000000000002', 'Sızma');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'T18b: başka salona berber eklendi'; end if;

  -- T19 salon sahipliğini/aktifliğini değiştiremez
  ok := false;
  begin update public.salons set owner_id = null where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'T19: owner_id değiştirilebildi'; end if;

  -- T20 kendi berberini ekler, pasife alır, silemez
  insert into public.barbers (salon_id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Yeni Berber');
  update public.barbers set active = false where name = 'Yeni Berber';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'T20a: berber pasife alınamadı'; end if;
  ok := false;
  begin delete from public.barbers where name = 'Yeni Berber';
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'T20b: berber silinebildi'; end if;

  -- T21 telefon randevusu eklenir; 'online' kaynak ve çakışma reddedilir
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000a',
          'cccccccc-0000-0000-0000-000000000001',
          (d + time '11:30') at time zone tz, (d + time '12:00') at time zone tz, 'phone', 'Telefon Müşteri', '+905000000010');
  ok := false;
  begin
    insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000a',
            'cccccccc-0000-0000-0000-000000000001',
            (d + time '13:00') at time zone tz, (d + time '13:30') at time zone tz, 'online', 'Sahte Online', '+905000000011');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'T21a: sahip online kaynaklı kayıt ekleyebildi'; end if;
  ok := false;
  begin
    insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000a',
            'cccccccc-0000-0000-0000-000000000001',
            (d + time '11:45') at time zone tz, (d + time '12:15') at time zone tz, 'phone', 'Çakışan', '+905000000012');
  exception when exclusion_violation then ok := true; end;
  if not ok then raise exception 'T21b: sahip çakışan randevu ekleyebildi'; end if;

  -- T22 jeton özetini değiştiremez
  ok := false;
  begin update public.appointments set manage_token_hash = null where salon_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'T22: manage_token_hash değiştirilebildi'; end if;

  -- T23 owner_id sahip tarafından da okunamaz; kendi salonu owns_salon ile görünür
  ok := false;
  begin perform owner_id from public.salons;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'T23a: authenticated owner_id okuyabildi'; end if;
  update public.salons set name = 'Test Salon Bir' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'T23b: sahip kendi salonunu güncelleyemedi'; end if;

  -- T24 sahip yalnız telefon randevusuna sözlü onay ekler; online onay sahteleyemez
  ok := false;
  begin
    insert into public.consents (appointment_id, text_version, notice_version, method)
    select a.id, 'v1', 'a1', 'online_checkbox' from public.appointments a where a.customer_phone = '+905000000010';
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'T24a: sahip online onay sahteleyebildi'; end if;
  insert into public.consents (appointment_id, text_version, notice_version, method)
  select a.id, 'v1', 'a1', 'verbal_phone' from public.appointments a where a.customer_phone = '+905000000010';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'T24b: sözlü onay eklenemedi'; end if;
end $$;

reset role;

select 'TÜM FAZ 1 TESTLERİ GEÇTİ' as sonuc;

rollback;
