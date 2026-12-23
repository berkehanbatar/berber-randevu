-- Migration 32 testi: yönetici destek erişimi. SQL Editor'da çalıştır; sonunda ROLLBACK, iz bırakmaz.
-- Beklenen: tek satır "TEST m32 TAMAM".
begin;
do $t$
declare
  s1 uuid; s2 uuid;
  sahip uuid := gen_random_uuid();
  yon uuid := gen_random_uuid();
  yabanci uuid := gen_random_uuid();
  v_until timestamptz;
  n int;
  r record;
begin
  insert into auth.users (id, email) values
    (sahip, 'm32-sahip@berber.test'), (yon, 'm32-yon@berber.test'), (yabanci, 'm32-yab@berber.test');
  insert into public.profiles (id, full_name) values (sahip, 'M32 Sahip'), (yabanci, 'M32 Yabanci');
  insert into public.profiles (id, full_name, role) values (yon, 'M32 Yonetici', 'admin');
  insert into public.salons (slug, name, city, owner_id, active) values ('m32-a', 'M32 A', 'M32 Il', sahip, true)
    returning id into s1;
  -- s2: üyeliği dolmuş kapalı salon (pasif, hazırlıkta değil)
  insert into public.salons (slug, name, city, owner_id, active) values ('m32-b', 'M32 B', 'M32 Il', yabanci, false)
    returning id into s2;

  -- 1) erişimsiz yönetici hiçbir salonu yönetemez, panel_me boş
  perform set_config('request.jwt.claims', json_build_object('sub', yon, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if public.owns_salon(s1) or public.owns_salon(s2) then raise exception '1: erişimsiz owns_salon true'; end if;
  select count(*) into n from public.panel_me();
  if n <> 0 then raise exception '1b: erişimsiz panel_me dolu'; end if;
  -- 2) verilen gerekçe kısaysa ya da telefon içeriyorsa reddedilir (gerekçesiz giriş: m60 testi)
  begin
    perform public.admin_access_start(s1, 'kısa');
    raise exception '2: kısa gerekçe kabul edildi';
  exception when invalid_parameter_value then null;
  end;

  begin
    perform public.admin_access_start(s1, 'Müşteri 0532 123 45 67 aradı');
    raise exception '2b: telefonlu gerekçe kabul edildi';
  exception when invalid_parameter_value then null;
  end;

  -- 3) kapalı salona erişim: owns_salon true, panel_me aktif sahip + bitiş
  v_until := public.admin_access_start(s2, 'Destek talebi: fiyat düzeltme');
  if v_until < now() + interval '9 years' then raise exception '3: süre sınırı var (m60 kaldırdı)'; end if;
  if not public.owns_salon(s2) then raise exception '3b: erişimli owns_salon false'; end if;
  if public.owns_salon(s1) then raise exception '3c: başka salon açık'; end if;
  select * into r from public.panel_me();
  if r.id <> s2 or not r.active or r.role <> 'owner' or r.admin_until is null then
    raise exception '3d: panel_me yanlış %', row_to_json(r);
  end if;

  -- 4) yazma izi: berber ekle + güncelle = 2 kayıt; satır içeriği tutulmaz
  insert into public.barbers (salon_id, name) values (s2, 'M32 Berber');
  update public.barbers set name = 'M32 Berber 2' where salon_id = s2;
  reset role;
  select count(*) into n from public.admin_access_log l join public.admin_access a on a.id = l.access_id
    where a.salon_id = s2;
  if n <> 2 then raise exception '4: iz sayısı % (2 bekleniyor)', n; end if;

  -- 5) başka salona geçiş öncekini kapatır (aynı anda tek salon)
  set local role authenticated;
  perform public.admin_access_start(s1, 'Destek talebi: saat ayarı');
  if public.owns_salon(s2) then raise exception '5: önceki erişim açık kaldı'; end if;
  if not public.owns_salon(s1) then raise exception '5b: yeni erişim çalışmıyor'; end if;

  -- 6) bitir: erişim kapanır
  perform public.admin_access_end();
  if public.owns_salon(s1) then raise exception '6: bitirince açık'; end if;
  reset role;

  -- 7) süresi dolan erişim kendiliğinden kapanır
  update public.admin_access set started_at = now() - interval '61 minutes', expires_at = now() - interval '1 minute',
    ended_at = null where salon_id = s1;
  set local role authenticated;
  if public.owns_salon(s1) then raise exception '7: süresi dolan erişim açık'; end if;

  -- 8) admin olmayan kullanıcı erişim başlatamaz, tabloları okuyamaz
  perform set_config('request.jwt.claims', json_build_object('sub', yabanci, 'role', 'authenticated')::text, true);
  begin
    perform public.admin_access_start(s1, 'Yetkisiz deneme yapılıyor');
    raise exception '8: admin olmayan başlattı';
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into n from public.admin_access;
    raise exception '8b: admin_access okunabildi';
  exception when insufficient_privilege then null;
  end;
  if public.owns_salon(s1) then raise exception '8c: yabancı s1 sahibi'; end if;

  -- 9) sahip erişim kaydını göremez (m36: panel_admin_accesses kaldırıldı, tablolar kapalı)
  perform set_config('request.jwt.claims', json_build_object('sub', sahip, 'role', 'authenticated')::text, true);
  if to_regprocedure('public.panel_admin_accesses()') is not null then
    raise exception '9: panel_admin_accesses hâlâ var';
  end if;
  begin
    select count(*) into n from public.admin_access_log;
    raise exception '9a: sahip admin_access_log okuyabildi';
  exception when insufficient_privilege then null;
  end;
  -- sahibin kendi yazması iz bırakmaz
  insert into public.barbers (salon_id, name) values (s1, 'M32 Sahip Berber');
  reset role;
  select count(*) into n from public.admin_access_log l join public.admin_access a on a.id = l.access_id
    where a.salon_id = s1;
  if n <> 0 then raise exception '9b: sahip yazması izlendi'; end if;

  -- 10) eski kayıt temizliği
  update public.admin_access set started_at = now() - interval '25 months', expires_at = now() - interval '25 months' + interval '1 hour',
    ended_at = now() - interval '25 months' + interval '1 hour' where salon_id = s2;
  update public.admin_access_log set at = now() - interval '25 months' where access_id in (select id from public.admin_access where salon_id = s2);
  perform public.purge_admin_access();
  select count(*) into n from public.admin_access where salon_id = s2;
  if n <> 0 then raise exception '10: eski kayıt silinmedi'; end if;
  select count(*) into n from public.admin_access_log l where not exists (select 1 from public.admin_access a where a.id = l.access_id);
  if n <> 0 then raise exception '10b: sahipsiz iz kaldı'; end if;

  raise notice 'ok';
end
$t$;
select 'TEST m32 TAMAM' as sonuc;
rollback;
