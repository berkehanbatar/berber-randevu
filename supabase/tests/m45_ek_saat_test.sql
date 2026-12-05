-- Migration 45 testi: güne özel ek çalışma saati. SQL Editor'da çalıştır; sonunda ROLLBACK.
-- Beklenen: tek satır "TEST m45 TAMAM".
begin;
do $t$
declare
  s uuid;
  b uuid;
  svc uuid;
  sahip uuid := gen_random_uuid();
  yabanci uuid := gen_random_uuid();
  d date := (now() at time zone 'Europe/Istanbul')::date + 3;
  tz text := 'Europe/Istanbul';
  n int;
begin
  insert into auth.users (id, email) values (sahip, 'm45-sahip@berber.test'), (yabanci, 'm45-yab@berber.test');
  insert into public.profiles (id, full_name) values (sahip, 'M45 Sahip'), (yabanci, 'M45 Yabanci');
  insert into public.salons (slug, name, city, owner_id, active, phone, address, timezone)
    values ('m45-test', 'M45 Salon', 'M45 Il', sahip, true, '+905990004545', 'M45 Adres', tz) returning id into s;
  insert into public.barbers (salon_id, name) values (s, 'M45 Berber') returning id into b;
  insert into public.services (salon_id, name, duration_minutes) values (s, 'M45 Kesim', 30) returning id into svc;
  insert into public.barber_services (barber_id, service_id, salon_id, price) values (b, svc, s, 100);
  insert into public.working_hours (barber_id, weekday, start_time, end_time)
    values (b, extract(isodow from d), '09:00', '12:00');

  -- 1) ek saat yokken akşam saati ızgarada yok
  if exists (select 1 from public.slot_grid(array[svc], d, null) g where g.starts_at = (d + time '18:00') at time zone tz) then
    raise exception '1: ek saat olmadan 18:00 var';
  end if;

  -- 2) yabancı ek saat yazamaz; sahip yazar; ızgara dışı saat reddedilir
  perform set_config('request.jwt.claims', json_build_object('sub', yabanci, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    insert into public.hours_overrides (barber_id, day, start_time, end_time) values (b, d, '18:00', '20:00');
    raise exception '2: yabancı yazdı';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', sahip, 'role', 'authenticated')::text, true);
  insert into public.hours_overrides (barber_id, day, start_time, end_time) values (b, d, '18:00', '20:00');
  begin
    insert into public.hours_overrides (barber_id, day, start_time, end_time) values (b, d, '21:15', '22:00');
    raise exception '2b: 21:15 kabul edildi';
  exception when check_violation then null;
  end;
  begin
    insert into public.hours_overrides (barber_id, day, start_time, end_time) values (b, current_date - 5, '18:00', '20:00');
    raise exception '2c: geçmiş gün kabul edildi';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- 3) ızgara: sabah + akşam (18:00, 18:30, 19:00, 19:30), 20:00 yok; bir hafta sonra akşam yok
  select count(*) into n from public.slot_grid(array[svc], d, null);
  if n <> 6 + 4 then raise exception '3: ızgara % saat (beklenen 10)', n; end if;
  if exists (select 1 from public.slot_grid(array[svc], d + 7, null) g where g.starts_at = (d + 7 + time '18:00') at time zone tz) then
    raise exception '3b: ek saat başka güne taştı';
  end if;

  -- 4) ek saate randevu alınır; ızgarada dolu görünür
  perform public.book_appointment(array[svc], b, (d + time '18:30') at time zone tz, 'Test Musteri', '0599 045 00 01', 'test', 'test');
  if (select available from public.slot_grid(array[svc], d, null) g where g.starts_at = (d + time '18:30') at time zone tz) then
    raise exception '4: alınan saat boş görünüyor';
  end if;

  -- 5) haftalık saatle çakışan ek aralık çift saat üretmez
  insert into public.hours_overrides (barber_id, day, start_time, end_time) values (b, d, '11:00', '13:00');
  select count(*) into n from public.slot_grid(array[svc], d, null);
  if n <> 6 + 2 + 4 then raise exception '5: ızgara % saat (beklenen 12)', n; end if;

  -- 6) anon tabloyu göremez
  set local role anon;
  begin
    perform 1 from public.hours_overrides;
    raise exception '6: anon okudu';
  exception when insufficient_privilege then null;
  end;
  reset role;

  raise notice 'ok';
end
$t$;
select 'TEST m45 TAMAM' as sonuc;
rollback;
