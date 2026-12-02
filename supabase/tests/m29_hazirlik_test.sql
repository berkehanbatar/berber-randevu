-- Migration 29 testi: hazırlık modu. SQL Editor'da çalıştır; sonunda ROLLBACK, iz bırakmaz.
-- Beklenen: tek satır "TEST m29 TAMAM".
begin;
do $t$
declare
  s uuid;
  u uuid := gen_random_uuid();
  v boolean;
  n int;
begin
  insert into auth.users (id, email) values (u, 'm29-test@berber.test');
  insert into public.profiles (id, full_name) values (u, 'M29 Sahip');
  insert into public.salons (slug, name, city, owner_id, active, setup)
    values ('m29-test', 'M29 Salon', 'M29 Il', u, false, true) returning id into s;

  -- 1) sahip hazırlıkta kendi salonunu yönetir
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if not public.owns_salon(s) then raise exception '1: owns_salon hazırlıkta false'; end if;
  select active into v from public.panel_me() where role = 'owner';
  if not v then raise exception '1b: panel_me active false'; end if;
  insert into public.barbers (salon_id, name) values (s, 'M29 Berber');
  reset role;

  -- 2) herkese kapalı: anon vitrinde görmez
  set local role anon;
  select count(*) into n from public.salons where id = s;
  if n <> 0 then raise exception '2: anon hazırlık salonunu görüyor'; end if;
  select count(*) into n from public.barbers where salon_id = s;
  if n <> 0 then raise exception '2b: anon hazırlık berberini görüyor'; end if;
  reset role;

  -- 3) yayına alınca setup kendiliğinden false
  update public.salons set active = true where id = s;
  select setup into v from public.salons where id = s;
  if v then raise exception '3: setup aktifleşince kalmış'; end if;

  -- 4) sonradan pasife alınan salon donar (m26 aynen)
  update public.salons set active = false where id = s;
  set local role authenticated;
  if public.owns_salon(s) then raise exception '4: pasif salon açık'; end if;
  reset role;

  -- 5) kısıt: aktif + setup olamaz
  begin
    update public.salons set setup = true, lapsed = true where id = s;
    raise exception '5: kısıt çalışmadı';
  exception when check_violation then null;
  end;

  raise notice 'ok';
end
$t$;
select 'TEST m29 TAMAM' as sonuc;
rollback;
