-- Migration 57 testi: "gelmedi" (no_show) randevu boş saat hesabında saati boşaltır ve berber
-- seçiminde iş sayılmaz; onaylı randevu yine engeller, iptal ve yok sayılan randevu davranışı
-- değişmez. SQL Editor'da migration'dan AYRI çalıştır; ROLLBACK, iz bırakmaz.
-- Beklenen: "TEST m57 TAMAM".
begin;

do $t$
declare
  sahip uuid := gen_random_uuid();
  s1 uuid; ba uuid; bb uuid; sv uuid; rb uuid;
  tz text; d date;
  t10 timestamptz; t1030 timestamptz; t11 timestamptz; t14 timestamptz;
  secilen uuid;
begin
  insert into auth.users (id, email) values (sahip, 'm57-s@berber.test');
  insert into public.profiles (id, full_name) values (sahip, 'M57 S');
  insert into public.salons (slug, name, city, owner_id, active, slot_step_minutes)
    values ('m57-a', 'M57 A', 'M57 Il', sahip, true, 30) returning id, timezone into s1, tz;
  insert into public.barbers (salon_id, name) values (s1, 'Berber A') returning id into ba;
  insert into public.barbers (salon_id, name) values (s1, 'Berber B') returning id into bb;
  insert into public.services (salon_id, name, duration_minutes, price) values (s1, 'Kesim', 30, 300) returning id into sv;
  insert into public.barber_services (barber_id, service_id, salon_id, price) values (ba, sv, s1, 300), (bb, sv, s1, 300);

  -- iki gün sonrası (ufuk ve "şimdiden sonra" koşulları içinde); iki berber 09:00-18:00
  d := (now() at time zone tz)::date + 2;
  insert into public.working_hours (barber_id, weekday, start_time, end_time) values
    (ba, extract(isodow from d)::smallint, '09:00', '18:00'),
    (bb, extract(isodow from d)::smallint, '09:00', '18:00');
  t10   := (d + time '10:00') at time zone tz;
  t1030 := (d + time '10:30') at time zone tz;
  t11   := (d + time '11:00') at time zone tz;
  t14   := (d + time '14:00') at time zone tz;

  -- A: 10:00 ve 10:30 "gelmedi" (gerçekte başladıktan sonra işaretlenir; test için doğrudan yazılır).
  -- B: 11:00 onaylı. Kaynak 'phone': online engel denetimi bu testin konusu değil.
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, status, attendance_marked_at, source, customer_name, customer_phone)
    values (s1, ba, sv, t10, t10 + interval '30 min', 'no_show', now(), 'phone', 'Musteri Bir', '+905000000001'),
           (s1, ba, sv, t1030, t1030 + interval '30 min', 'no_show', now(), 'phone', 'Musteri Iki', '+905000000002');
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
    values (s1, bb, sv, t11, t11 + interval '30 min', 'phone', 'Musteri Uc', '+905000000003') returning id into rb;

  -- 1) no_show saati boş; onaylı randevu yine dolu; yok sayılan randevu saati doldurmaz
  if not exists (select 1 from public._available_slots(sv, d, ba, null) s where s.starts_at = t10) then
    raise exception '1a: no_show randevunun saati dolu sayıldı';
  end if;
  if exists (select 1 from public._available_slots(sv, d, bb, null) s where s.starts_at = t11) then
    raise exception '1b: onaylı randevunun saati boş sayıldı';
  end if;
  if not exists (select 1 from public._available_slots(sv, d, bb, rb) s where s.starts_at = t11) then
    raise exception '1c: yok sayılan randevu saati doldurdu';
  end if;

  -- 2) berber seçimi: A'nın gelmeyen iki randevusu iş sayılmaz (A 0, B 1), A seçilir.
  -- Düzeltmeden önce A 2 sayılırdı ve B seçilirdi.
  secilen := public._pick_barber_multi(array[sv], t14, null, null, null);
  if secilen is distinct from ba then
    raise exception '2a: en az işi olan berber seçilmedi (no_show iş sayıldı)';
  end if;
  -- tercih edilen berber yine önce gelir
  secilen := public._pick_barber_multi(array[sv], t14, null, null, bb);
  if secilen is distinct from bb then
    raise exception '2b: tercih edilen berber seçilmedi';
  end if;
  -- no_show saatine istenen berber atanabilir
  secilen := public._pick_barber_multi(array[sv], t10, ba, null, null);
  if secilen is distinct from ba then
    raise exception '2c: no_show saatine berber atanamadı';
  end if;

  -- 3) iptal edilen randevu saati boşaltır (değişmedi)
  update public.appointments set status = 'cancelled', cancelled_at = now(), cancelled_by = 'salon' where id = rb;
  if not exists (select 1 from public._available_slots(sv, d, bb, null) s where s.starts_at = t11) then
    raise exception '3: iptal edilen randevunun saati dolu sayıldı';
  end if;

  -- 4) iç işlevler doğrudan çağrılamaz
  if has_function_privilege('anon', 'public._available_slots(uuid, date, uuid, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public._available_slots(uuid, date, uuid, uuid)', 'execute')
     or has_function_privilege('anon', 'public._pick_barber_multi(uuid[], timestamptz, uuid, uuid, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public._pick_barber_multi(uuid[], timestamptz, uuid, uuid, uuid)', 'execute') then
    raise exception '4: iç işlev çağrılabilir';
  end if;
end $t$;

select 'TEST m57 TAMAM' as sonuc;
rollback;
