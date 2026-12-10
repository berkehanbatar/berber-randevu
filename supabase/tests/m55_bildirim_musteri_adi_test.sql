-- Migration 55 testi: push_recipients müşteri adı + rıza sürümü döndürür, push_is_subscribed sürüm
-- süzgeci. SQL Editor'da migration'dan AYRI çalıştır; ROLLBACK, iz bırakmaz. Beklenen: "TEST m55 TAMAM".
begin;
create or replace function pg_temp.olarak(p_uid uuid) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $f$;

do $t$
declare
  sahip uuid := gen_random_uuid();
  s1 uuid; ba uuid; sv uuid; ap uuid;
  n int;
  k1 text := 'https://fcm.googleapis.com/m55-test-' || repeat('c', 20);
  pk text := repeat('P', 87);
  au text := repeat('A', 22);
begin
  insert into auth.users (id, email) values (sahip, 'm55-s@berber.test');
  insert into public.profiles (id, full_name) values (sahip, 'M55 S');
  insert into public.salons (slug, name, city, owner_id, active) values ('m55-a', 'M55 A', 'M55 Il', sahip, true) returning id into s1;
  insert into public.barbers (salon_id, name) values (s1, 'Berber A') returning id into ba;
  insert into public.services (salon_id, name, duration_minutes, price) values (s1, 'Kesim', 30, 300) returning id into sv;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, customer_name, customer_phone)
    values (s1, ba, sv, now() + interval '3 days', now() + interval '3 days 30 min', 'Musteri Bir', '+905000000001') returning id into ap;

  perform pg_temp.olarak(sahip);
  perform public.push_subscribe(s1, k1, pk, au, 'riza-eski');
  -- 1) sürüm süzgeci: sürümsüz çağrı eskisi gibi, yanlış sürüm "abone değil"
  if not public.push_is_subscribed(k1) then raise exception '1a: sürümsüz çağrı abone görmüyor'; end if;
  if not public.push_is_subscribed(k1, 'riza-eski') then raise exception '1b: doğru sürüm abone görünmüyor'; end if;
  if public.push_is_subscribed(k1, 'riza-yeni') then raise exception '1c: eski rıza yeni sürüm sayıldı'; end if;
  -- 2) yeniden rıza sürümü günceller
  perform public.push_subscribe(s1, k1, pk, au, 'riza-yeni');
  if not public.push_is_subscribed(k1, 'riza-yeni') then raise exception '2: yeniden rıza sürümü güncellemedi'; end if;
  reset role;

  -- 3) eski aydınlatmayla alınmış randevuda ad dönmez; yeni aydınlatmayla döner. Telefon sütunu yok.
  insert into public.consents (appointment_id, text_version, notice_version, method)
    values (ap, 'onay-test', 'aydinlatma-2026-12-06b', 'online_checkbox');
  select count(*) into n from public.push_recipients(ap) where customer_name is null and consent_version = 'riza-yeni';
  if n <> 1 then raise exception '3a: eski aydınlatmalı randevuda ad dönüyor'; end if;
  update public.consents set notice_version = 'test' where appointment_id = ap;  -- biçimsiz sürüm: ad yok
  select count(*) into n from public.push_recipients(ap) where customer_name is null;
  if n <> 1 then raise exception '3d: biçimsiz sürümde ad dönüyor'; end if;
  update public.consents set notice_version = 'aydinlatma-2026-12-10' where appointment_id = ap;
  select count(*) into n from public.push_recipients(ap) where customer_name = 'Musteri Bir';
  if n <> 1 then raise exception '3b: yeni aydınlatmalı randevuda ad dönmüyor'; end if;
  select count(*) into n from information_schema.routines r
    join information_schema.parameters p on p.specific_name = r.specific_name
   where r.routine_schema = 'public' and r.routine_name = 'push_recipients' and p.parameter_name ilike '%phone%';
  if n <> 0 then raise exception '3c: telefon dönüyor'; end if;

  -- 4) authenticated hâlâ çağıramaz
  perform pg_temp.olarak(sahip);
  begin
    perform 1 from public.push_recipients(ap);
    raise exception '4: authenticated push_recipients çağırdı';
  exception when insufficient_privilege then null;
  end;
  reset role;
end
$t$;
select 'TEST m55 TAMAM' as sonuc;
rollback;
