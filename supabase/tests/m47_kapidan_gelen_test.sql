-- Migration 46-47 testi: "Kapıdan geldi" ve erken "gelmedi". SQL Editor'da çalıştır; sonunda
-- ROLLBACK, iz bırakmaz. Beklenen: tek satır "TEST m47 TAMAM".
begin;
do $t$
declare
  s uuid;
  b1 uuid;
  b2 uuid;
  svc uuid;
  sahip uuid := gen_random_uuid();
  yabanci uuid := gen_random_uuid();
  a_suren uuid;
  a_biten uuid;
  a_gelecek uuid;
  r record;
  v text;
begin
  insert into auth.users (id, email) values (sahip, 'm47-sahip@berber.test'), (yabanci, 'm47-yab@berber.test');
  insert into public.profiles (id, full_name) values (sahip, 'M47 Sahip'), (yabanci, 'M47 Yabanci');
  insert into public.salons (slug, name, city, owner_id, active, phone, address)
    values ('m47-test', 'M47 Salon', 'M47 Il', sahip, true, '+905990004747', 'M47 Adres') returning id into s;
  insert into public.barbers (salon_id, name) values (s, 'M47 B1') returning id into b1;
  insert into public.barbers (salon_id, name) values (s, 'M47 B2') returning id into b2;
  insert into public.services (salon_id, name, duration_minutes) values (s, 'M47 Kesim', 30) returning id into svc;
  insert into public.barber_services (salon_id, barber_id, service_id, price) values (s, b1, svc, 100), (s, b2, svc, 100);
  -- b2: 10 dk önce başlamış (müşteri gelmedi), 1 saat önce bitmiş, yarın
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name)
    values (s, b2, svc, now() - interval '10 min', now() + interval '20 min', 'phone', 'Suren') returning id into a_suren;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name)
    values (s, b2, svc, now() - interval '90 min', now() - interval '60 min', 'phone', 'Biten') returning id into a_biten;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name)
    values (s, b2, svc, now() + interval '1 day', now() + interval '1 day 30 min', 'phone', 'Gelecek') returning id into a_gelecek;

  -- 1) yabancı kapıdan gelen yazamaz
  perform set_config('request.jwt.claims', json_build_object('sub', yabanci, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.panel_walk_in(array[svc], b1);
    raise exception '1: yabancı yazabildi';
  exception when others then
    if sqlerrm <> 'NOT_OWNER' then raise; end if;
  end;

  -- 2) sahip yazar: completed, walk_in, kişisel veri yok, rıza yok, şimdiki dakika
  perform set_config('request.jwt.claims', json_build_object('sub', sahip, 'role', 'authenticated')::text, true);
  select * into r from public.panel_walk_in(array[svc], b1);
  reset role;
  select a.status, a.source, a.customer_name, a.customer_phone, a.attendance_marked_at, a.price, a.starts_at, a.ends_at
    into r from public.appointments a where a.id = r.appointment_id;
  if r.status <> 'completed' or r.source <> 'walk_in' or r.customer_name is not null or r.customer_phone is not null
     or r.attendance_marked_at is null or r.price <> 100 or r.ends_at - r.starts_at <> interval '30 min'
     or r.starts_at > now() or r.starts_at < now() - interval '1 min' then
    raise exception '2: kayıt yanlış: %', r;
  end if;
  if exists (select 1 from public.consents c join public.appointments a on a.id = c.appointment_id
             where a.salon_id = s) then raise exception '2b: rıza kaydı yazıldı'; end if;

  -- 3) aynı berbere hemen ikinci: WALK_IN_BUSY
  set local role authenticated;
  begin
    perform public.panel_walk_in(array[svc], b1);
    raise exception '3: ikinci kayıt kabul edildi';
  exception when others then
    if sqlerrm <> 'WALK_IN_BUSY' then raise; end if;
  end;

  -- 4) b2'de süren randevu var: önce WALK_IN_BUSY; "geldi" erken; "gelmedi" olur; sonra kapıdan gelen yazılır
  begin
    perform public.panel_walk_in(array[svc], b2);
    raise exception '4: süren randevuya rağmen yazıldı';
  exception when others then
    if sqlerrm <> 'WALK_IN_BUSY' then raise; end if;
  end;
  begin
    perform public.panel_mark_attendance(a_suren, true);
    raise exception '4b: bitmeden geldi işaretlendi';
  exception when others then
    if sqlerrm <> 'NOT_STARTED' then raise; end if;
  end;
  v := public.panel_mark_attendance(a_suren, false);
  if v <> 'no_show' then raise exception '4c: gelmedi işaretlenmedi: %', v; end if;
  perform public.panel_walk_in(array[svc], b2);

  -- 5) başlamamış randevu "gelmedi" yapılamaz
  begin
    perform public.panel_mark_attendance(a_gelecek, false);
    raise exception '5: gelecek randevu gelmedi yapıldı';
  exception when others then
    if sqlerrm <> 'NOT_STARTED' then raise; end if;
  end;

  -- 6) bitmiş "gelmedi"nin dilimine kayıt varken "geldi"ye çevirme: ATTENDANCE_CONFLICT
  v := public.panel_mark_attendance(a_biten, false);
  reset role;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, status, attendance_marked_at)
    values (s, b2, svc, now() - interval '85 min', now() - interval '55 min', 'walk_in', 'completed', now());
  set local role authenticated;
  begin
    perform public.panel_mark_attendance(a_biten, true);
    raise exception '6: çakışmaya rağmen geldi yapıldı';
  exception when others then
    if sqlerrm <> 'ATTENDANCE_CONFLICT' then raise; end if;
  end;
  reset role;

  -- 7) onaylı iki randevu hâlâ çakışamaz (kısıt gevşemedi)
  begin
    insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name)
      values (s, b2, svc, now() + interval '1 day 10 min', now() + interval '1 day 40 min', 'phone', 'Cakisan');
    raise exception '7: çift rezervasyon kabul edildi';
  exception when exclusion_violation then null;
  end;

  -- 8) aylık sıralama fonksiyonu çalışır
  perform public.snapshot_monthly_ranking((date_trunc('month', now()) - interval '1 month')::date);

  raise notice 'ok';
end
$t$;
select 'TEST m47 TAMAM' as sonuc;
rollback;
