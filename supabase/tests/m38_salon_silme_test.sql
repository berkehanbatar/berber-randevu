-- Migration 38-39 testi: salon silme (istek, geri alma, 7 gün sonra kalıcı silme). SQL Editor'da
-- çalıştır; sonunda ROLLBACK, iz bırakmaz. Beklenen: tek satır "TEST m38 TAMAM".
begin;
do $t$
declare
  s uuid;
  b uuid;
  svc uuid;
  sahip uuid := gen_random_uuid();
  berber_kul uuid := gen_random_uuid();
  yabanci uuid := gen_random_uuid();
  a_gelecek uuid;
  a_gecmis uuid;
  v_until timestamptz;
  r record;
  n int;
begin
  insert into auth.users (id, email) values
    (sahip, 'm38-sahip@berber.test'), (berber_kul, 'm38-berber@berber.test'), (yabanci, 'm38-yab@berber.test');
  insert into public.profiles (id, full_name) values (sahip, 'M38 Sahip'), (berber_kul, 'M38 Berber'), (yabanci, 'M38 Yabanci');
  insert into public.salons (slug, name, city, owner_id, active, phone, address)
    values ('m38-test', 'M38 Salon', 'M38 Il', sahip, true, '+905990003838', 'M38 Adres') returning id into s;
  insert into public.barbers (salon_id, name, user_id) values (s, 'M38 Berber', berber_kul) returning id into b;
  insert into public.services (salon_id, name, duration_minutes) values (s, 'M38 Kesim', 30) returning id into svc;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
    values (s, b, svc, now() + interval '2 days', now() + interval '2 days 30 min', 'phone', 'Gelecek Musteri', '+905990003801')
    returning id into a_gelecek;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
    values (s, b, svc, now() - interval '2 days', now() - interval '2 days' + interval '30 min', 'phone', 'Gecmis Musteri', '+905990003802')
    returning id into a_gecmis;

  -- 1) yabancı (salonu olmayan) silme isteyemez
  perform set_config('request.jwt.claims', json_build_object('sub', yabanci, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.salon_delete_request();
    raise exception '1: yabancı silme isteyebildi';
  exception when insufficient_privilege then null;
  end;

  -- 2) sahip önizlemede gelecekteki randevuyu görür, geçmişi görmez
  perform set_config('request.jwt.claims', json_build_object('sub', sahip, 'role', 'authenticated')::text, true);
  select count(*) into n from public.salon_delete_preview();
  if n <> 1 then raise exception '2: önizleme % satır (beklenen 1)', n; end if;

  -- 3) istek: salon kapanır, 7 gün sonrası, gelecekteki randevu iptal; ikinci istek reddedilir
  v_until := public.salon_delete_request();
  if v_until < now() + interval '6 days 23 hours' or v_until > now() + interval '7 days 1 hour' then
    raise exception '3: bitiş tarihi yanlış: %', v_until;
  end if;
  if public.panel_deletion() is distinct from v_until then raise exception '3b: panel_deletion uyuşmuyor'; end if;
  begin
    perform public.salon_delete_request();
    raise exception '3c: ikinci istek kabul edildi';
  exception when invalid_parameter_value then null;
  end;

  reset role;
  select active, setup into r from public.salons where id = s;
  if r.active or r.setup then raise exception '3d: salon hâlâ açık'; end if;
  if (select status from public.appointments where id = a_gelecek) <> 'cancelled' then raise exception '3e: gelecek randevu iptal edilmedi'; end if;
  if (select status from public.appointments where id = a_gecmis) <> 'confirmed' then raise exception '3f: geçmiş randevu değişti'; end if;

  -- 4) geri al: salon eski durumuna döner (iptal edilen randevu geri gelmez)
  perform set_config('request.jwt.claims', json_build_object('sub', sahip, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.salon_delete_cancel();
  reset role;
  select active, delete_after into r from public.salons where id = s;
  if not r.active or r.delete_after is not null then raise exception '4: geri alma salonu açmadı'; end if;

  -- 5) süre dolmamışken kalıcı silme yapılmaz
  perform set_config('request.jwt.claims', json_build_object('sub', sahip, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.salon_delete_request();
  reset role;
  perform public.purge_deleted_salons();
  if (select deleted_at from public.salons where id = s) is not null then raise exception '5: süre dolmadan silindi'; end if;

  -- 6) süre dolunca: kişisel veri silinir, kayıtlar (randevu satırları) kalır, hesaplar silinir
  update public.salons set delete_after = now() - interval '1 second' where id = s;
  perform public.purge_deleted_salons();
  select * into r from public.salons where id = s;
  if r.deleted_at is null then raise exception '6: salon silinmedi'; end if;
  if r.name <> 'Silinmiş salon' or r.owner_id is not null or r.phone is not null or r.address is not null then
    raise exception '6b: salon bilgisi kaldı';
  end if;
  if exists (select 1 from public.appointments where salon_id = s and (customer_name is not null or customer_phone is not null)) then
    raise exception '6c: müşteri bilgisi kaldı';
  end if;
  if (select count(*) from public.appointments where salon_id = s) <> 2 then raise exception '6d: randevu satırı silindi'; end if;
  if exists (select 1 from public.barbers where salon_id = s and (name <> 'Silinmiş berber' or user_id is not null or active)) then
    raise exception '6e: berber bilgisi kaldı';
  end if;
  if exists (select 1 from auth.users where id in (sahip, berber_kul)) then raise exception '6f: hesap silinmedi'; end if;
  if not exists (select 1 from auth.users where id = yabanci) then raise exception '6g: ilgisiz hesap silindi'; end if;

  -- 7) silinmiş salon geri alınamaz, anon göremez
  set local role anon;
  if exists (select 1 from public.salons where id = s) then raise exception '7: anon silinmiş salonu görüyor'; end if;
  reset role;

  raise notice 'ok';
end
$t$;
select 'TEST m38 TAMAM' as sonuc;
rollback;
