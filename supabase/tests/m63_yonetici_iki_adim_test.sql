-- Migration 63 testi: yönetici 2 adımlı doğrulama. SQL Editor'da AYRI çalıştır; sonunda ROLLBACK, iz bırakmaz.
-- Beklenen: tek satır "TEST m63 TAMAM".
begin;
do $t$
declare
  yon uuid := gen_random_uuid();
  sahip uuid := gen_random_uuid();
  s1 uuid;
  f uuid := gen_random_uuid();
begin
  insert into auth.users (id, email) values (yon, 'm63-yon@berber.test'), (sahip, 'm63-sahip@berber.test');
  insert into public.profiles (id, full_name, role) values (yon, 'M63 Yonetici', 'admin');
  insert into public.profiles (id, full_name) values (sahip, 'M63 Sahip');
  insert into public.salons (slug, name, city, owner_id, active) values ('m63-a', 'M63 A', 'M63 Il', sahip, true) returning id into s1;

  -- 1) kurulum yokken eskisi gibi
  perform set_config('request.jwt.claims', json_build_object('sub', yon, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  if not public.is_admin() then raise exception '1: kurulum yokken yönetici reddedildi'; end if;

  -- 2) yarım kalan kurulum kilitlemez
  insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values (f, yon, 'totp', 'unverified', now(), now());
  if not public.is_admin() then raise exception '2: yarım kurulum kilitledi'; end if;
  perform public.admin_access_start(s1);
  if not public.owns_salon(s1) then raise exception '2b: destek erişimi açılmadı'; end if;

  -- 3) kurulu ve kod girilmemiş: yönetici değil, açık destek erişimi de çalışmaz
  update auth.mfa_factors set status = 'verified' where id = f;
  if public.is_admin() then raise exception '3: kodsuz yönetici'; end if;
  if public.owns_salon(s1) then raise exception '3b: kodsuz destek erişimi'; end if;
  begin
    perform public.admin_access_start(s1);
    raise exception '3c: kodsuz erişim başladı';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', yon, 'role', 'authenticated')::text, true);
  if public.is_admin() then raise exception '3d: aal bilgisi olmayan jeton geçti'; end if;

  -- 4) kod girilince yönetici
  perform set_config('request.jwt.claims', json_build_object('sub', yon, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  if not public.is_admin() or not public.owns_salon(s1) then raise exception '4: kodla da reddedildi'; end if;

  -- 5) aal2 tek başına yönetici yapmaz
  perform set_config('request.jwt.claims', json_build_object('sub', sahip, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  if public.is_admin() then raise exception '5: salon sahibi yönetici oldu'; end if;
end
$t$;
select 'TEST m63 TAMAM' as sonuc;
rollback;
