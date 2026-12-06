-- Migration 49 testi: numara geçmişi. SQL Editor'da çalıştır; ROLLBACK. Beklenen: "TEST m49 TAMAM".
begin;
do $t$
declare
  s uuid; b uuid; svc uuid;
  sahip uuid := gen_random_uuid();
  yonetici uuid := gen_random_uuid();
  n int;
  r record;
begin
  insert into auth.users (id, email) values (sahip, 'm49-sahip@berber.test'), (yonetici, 'm49-yon@berber.test');
  insert into public.profiles (id, full_name) values (sahip, 'M49 Sahip'), (yonetici, 'M49 Yon');
  update public.profiles set role = 'admin' where id = yonetici;
  insert into public.salons (slug, name, city, owner_id, active, phone, address)
    values ('m49-a', 'M49 Salon', 'M49 Il', sahip, true, '+905990004901', 'M49 Adres') returning id into s;
  insert into public.barbers (salon_id, name) values (s, 'M49 Berber') returning id into b;
  insert into public.services (salon_id, name, duration_minutes) values (s, 'M49 Kesim', 30) returning id into svc;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
    values (s, b, svc, now() + interval '1 day', now() + interval '1 day 30 min', 'phone', 'M49 Musteri', '+905990004999'),
           (s, b, svc, now() + interval '2 day', now() + interval '2 day 30 min', 'online', 'M49 Musteri', '+905990004999');

  -- 1) sahip çağıramaz
  perform set_config('request.jwt.claims', json_build_object('sub', sahip, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.admin_phone_history('0599 000 49 99');
    raise exception '1: sahip çağırabildi';
  exception when insufficient_privilege then null;
  end;

  -- 2) yönetici: farklı yazımla 2 kayıt, en yeni önce, kaynaklar doğru
  perform set_config('request.jwt.claims', json_build_object('sub', yonetici, 'role', 'authenticated')::text, true);
  select count(*) into n from public.admin_phone_history('0599 000 49 99');
  if n <> 2 then raise exception '2: % kayıt', n; end if;
  select * into r from public.admin_phone_history('05990004999') limit 1;
  if r.source <> 'online' or r.salon <> 'M49 Salon' then raise exception '2b: sıra/alan yanlış: %', r; end if;

  -- 2c) her sorgu kayda geçer (m51): 2 sorgu, numara değil özet
  reset role;
  select count(*) into n from public.admin_lookup_log where admin_id = yonetici;
  if n <> 2 then raise exception '2c: % kayıt (beklenen 2)', n; end if;
  if exists (select 1 from public.admin_lookup_log l where l.admin_id = yonetici
             and (l.phone_hash <> public._phone_hash('+905990004999') or l.found not in (1, 2))) then
    raise exception '2d: kayıt içeriği yanlış';
  end if;
  set local role authenticated;
  begin
    perform 1 from public.admin_lookup_log limit 1;
    raise exception '2e: kayıt tablosu okunabiliyor';
  exception when insufficient_privilege then null;
  end;

  -- 3) geçersiz numara
  begin
    perform public.admin_phone_history('12');
    raise exception '3: geçersiz kabul edildi';
  exception when others then
    if sqlerrm <> 'INVALID_PHONE' then raise; end if;
  end;
  reset role;
  raise notice 'ok';
end
$t$;
select 'TEST m49 TAMAM' as sonuc;
rollback;
