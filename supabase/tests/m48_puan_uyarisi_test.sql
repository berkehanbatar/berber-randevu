-- Migration 48 testi: şüpheli puan uyarısı. SQL Editor'da çalıştır; ROLLBACK. Beklenen: "TEST m48 TAMAM".
begin;
do $t$
declare
  s uuid; s2 uuid; b uuid; b2 uuid; svc uuid; svc2 uuid; a uuid;
  sahip uuid := gen_random_uuid();
  yonetici uuid := gen_random_uuid();
  sahip2 uuid := gen_random_uuid();
  i int;
  n int;
begin
  insert into auth.users (id, email) values (sahip, 'm48-sahip@berber.test'), (yonetici, 'm48-yon@berber.test'), (sahip2, 'm48-s2@berber.test');
  insert into public.profiles (id, full_name) values (sahip, 'M48 Sahip'), (yonetici, 'M48 Yon'), (sahip2, 'M48 S2');
  update public.profiles set role = 'admin' where id = yonetici;
  insert into public.salons (slug, name, city, owner_id, active, phone, address)
    values ('m48-a', 'M48 A', 'M48 Il', sahip, true, '+905990004801', 'M48 Adres') returning id into s;
  insert into public.salons (slug, name, city, owner_id, active, phone, address)
    values ('m48-b', 'M48 B', 'M48 Il', sahip2, true, '+905990004802', 'M48 Adres') returning id into s2;
  insert into public.barbers (salon_id, name) values (s, 'M48 Berber') returning id into b;
  insert into public.barbers (salon_id, name) values (s2, 'M48 Berber') returning id into b2;
  insert into public.services (salon_id, name, duration_minutes) values (s, 'M48 Kesim', 30) returning id into svc;
  insert into public.services (salon_id, name, duration_minutes) values (s2, 'M48 Kesim', 30) returning id into svc2;
  -- A: 6 adet 5 yıldız, randevu 2 saat önceden alınmış (şüpheli). B: 6 adet, 3 gün önceden (değil).
  for i in 1..6 loop
    insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, status,
                                     attendance_marked_at, customer_name, customer_phone, created_at)
      values (s, b, svc, now() - make_interval(days => i), now() - make_interval(days => i) + interval '30 min',
              'online', 'completed', now(), 'M48 Musteri', '+90599000480' || i, now() - make_interval(days => i) - interval '2 hours')
      returning id into a;
    insert into public.appointment_ratings (appointment_id, salon_id, stars) values (a, s, 5);
    insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, status,
                                     attendance_marked_at, customer_name, customer_phone, created_at)
      values (s2, b2, svc2, now() - make_interval(days => i), now() - make_interval(days => i) + interval '30 min',
              'online', 'completed', now(), 'M48 Musteri', '+90599000490' || i, now() - make_interval(days => i + 3))
      returning id into a;
    insert into public.appointment_ratings (appointment_id, salon_id, stars) values (a, s2, 5);
  end loop;

  -- 1) sahip çağıramaz
  perform set_config('request.jwt.claims', json_build_object('sub', sahip, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.admin_rating_alerts();
    raise exception '1: sahip çağırabildi';
  exception when insufficient_privilege then null;
  end;

  -- 2) yönetici: A listede, B değil
  perform set_config('request.jwt.claims', json_build_object('sub', yonetici, 'role', 'authenticated')::text, true);
  select count(*) into n from public.admin_rating_alerts() x where x.salon_id = s and x.n = 6 and x.kisa = 6;
  if n <> 1 then raise exception '2: A uyarıda değil'; end if;
  select count(*) into n from public.admin_rating_alerts() x where x.salon_id = s2;
  if n <> 0 then raise exception '2b: B uyarıda'; end if;
  reset role;
  raise notice 'ok';
end
$t$;
select 'TEST m48 TAMAM' as sonuc;
rollback;
