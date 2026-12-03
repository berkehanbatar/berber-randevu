-- Migration 34+35 testi: panel bildirim abonelikleri, rıza sürümü, saklama. SQL Editor'da çalıştır; ROLLBACK, iz bırakmaz.
-- Beklenen: tek satır "TEST m34 TAMAM".
begin;
create or replace function pg_temp.olarak(p_uid uuid) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $f$;

do $t$
declare
  sahip uuid := gen_random_uuid();  -- salon sahibi
  berb  uuid := gen_random_uuid();  -- berber hesabı (Berber A)
  yaban uuid := gen_random_uuid();  -- ilgisiz hesap
  s1 uuid; ba uuid; bb uuid; sv uuid; ap uuid; ap2 uuid;
  n int; uc text;
  k1 text := 'https://push.example/' || repeat('a', 20);
  k2 text := 'https://push.example/' || repeat('b', 20);
  pk text := repeat('P', 87);
  au text := repeat('A', 22);
begin
  insert into auth.users (id, email) values (sahip, 'm34-s@berber.test'), (berb, 'm34-b@berber.test'), (yaban, 'm34-y@berber.test');
  insert into public.profiles (id, full_name) values (sahip, 'M34 S'), (berb, 'M34 B'), (yaban, 'M34 Y');
  insert into public.salons (slug, name, city, owner_id, active) values ('m34-a', 'M34 A', 'M34 Il', sahip, true) returning id into s1;
  insert into public.barbers (salon_id, name) values (s1, 'Berber A') returning id into ba;
  insert into public.barbers (salon_id, name) values (s1, 'Berber B') returning id into bb;
  update public.barbers set user_id = berb where id = ba;
  insert into public.services (salon_id, name, duration_minutes, price) values (s1, 'Kesim', 30, 300) returning id into sv;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, customer_name, customer_phone)
    values (s1, ba, sv, now() + interval '3 days', now() + interval '3 days 30 min', 'Musteri Bir', '+905000000001') returning id into ap;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, customer_name, customer_phone)
    values (s1, bb, sv, now() + interval '3 days', now() + interval '3 days 30 min', 'Musteri Iki', '+905000000002') returning id into ap2;
  insert into public.appointment_services (appointment_id, service_id, name, price) values (ap, sv, 'Kesim', 300), (ap2, sv, 'Kesim', 300);

  -- 1) sahip ve berber abone olur
  perform pg_temp.olarak(sahip);
  perform public.push_subscribe(s1, k1, pk, au, 'riza-test');
  if not public.push_is_subscribed(k1) then raise exception '1a: sahip aboneliği görünmüyor'; end if;
  reset role;
  perform pg_temp.olarak(berb);
  perform public.push_subscribe(s1, k2, pk, au, 'riza-test');
  if public.push_is_subscribed(k1) then raise exception '1b: berber sahibin aboneliğini görüyor'; end if;

  -- 2) berber tabloyu doğrudan okuyamaz / başkasının aboneliğini silemez
  begin
    perform 1 from public.push_subscriptions;
    raise exception '2a: authenticated tabloyu okudu';
  exception when insufficient_privilege then null;
  end;
  perform public.push_unsubscribe(k1);
  reset role;
  select count(*) into n from public.push_subscriptions where endpoint = k1;
  if n <> 1 then raise exception '2b: berber sahibin aboneliğini sildi'; end if;

  -- 3) ilgisiz hesap abone olamaz; geçersiz girdi reddedilir
  perform pg_temp.olarak(yaban);
  begin
    perform public.push_subscribe(s1, 'https://push.example/' || repeat('c', 20), pk, au, 'riza-test');
    raise exception '3a: ilgisiz hesap abone oldu';
  exception when insufficient_privilege then null;
  end;
  reset role;
  perform pg_temp.olarak(sahip);
  begin
    perform public.push_subscribe(s1, 'http://duz.example/x', pk, au, 'riza-test');
    raise exception '3b: https olmayan adres kabul edildi';
  exception when invalid_parameter_value then null;
  end;

  -- 4) authenticated alıcı listesini çağıramaz
  begin
    perform 1 from public.push_recipients(ap);
    raise exception '4: authenticated push_recipients çağırdı';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- 5) alıcılar: Berber A'nın randevusu → sahip + berber; Berber B'ninki → yalnız sahip
  select count(*), string_agg(endpoint, ',' order by endpoint) into n, uc from public.push_recipients(ap);
  if n <> 2 then raise exception '5a: A randevusunda % alıcı', n; end if;
  select count(*) into n from public.push_recipients(ap2);
  if n <> 1 then raise exception '5b: B randevusunda % alıcı', n; end if;
  select count(*) into n from public.push_recipients(ap2) where endpoint = k1;
  if n <> 1 then raise exception '5c: B randevusu sahibe gitmiyor'; end if;
  select count(*) into n from public.push_recipients(ap) where service_name = 'Kesim' and barber_name = 'Berber A';
  if n <> 2 then raise exception '5d: içerik yanlış'; end if;

  -- 6) berber pasife alınınca kendi randevusunun bildirimini almaz
  update public.barbers set active = false where id = ba;
  select count(*) into n from public.push_recipients(ap);
  if n <> 1 then raise exception '6: pasif berbere bildirim gidiyor (% alıcı)', n; end if;

  -- 7) kendi aboneliğini bırakabilir
  perform pg_temp.olarak(sahip);
  perform public.push_unsubscribe(k1);
  if public.push_is_subscribed(k1) then raise exception '7: abonelik bırakılamadı'; end if;
  -- 8) rıza sürümü boş olamaz
  begin
    perform public.push_subscribe(s1, k1, pk, au, '');
    raise exception '8: boş rıza sürümü kabul edildi';
  exception when invalid_parameter_value then null;
  end;
  reset role;
  select count(*) into n from public.push_subscriptions where endpoint = k2 and consent_version = 'riza-test';
  if n <> 1 then raise exception '8b: rıza sürümü kaydedilmedi'; end if;

  -- 9) saklama: 12 aydan eski abonelik silinir, yenisi kalır
  update public.push_subscriptions set created_at = now() - interval '13 months' where endpoint = k2;
  perform public.push_cleanup();
  select count(*) into n from public.push_subscriptions where endpoint = k2;
  if n <> 0 then raise exception '9: eski abonelik silinmedi'; end if;
end
$t$;
select 'TEST m34 TAMAM' as sonuc;
rollback;
