-- Migration 60 testi: yönetim paneli. SQL Editor'da AYRI çalıştır; sonunda ROLLBACK, iz bırakmaz.
-- Beklenen: tek satır "TEST m60 TAMAM".
begin;
do $t$
declare
  s1 uuid; s2 uuid; b1 uuid; b2 uuid;
  sahip uuid := gen_random_uuid();
  yon uuid := gen_random_uuid();
  v_until timestamptz;
  n int;
  j jsonb;
  r record;
begin
  insert into auth.users (id, email) values (sahip, 'm60-sahip@berber.test'), (yon, 'm60-yon@berber.test');
  insert into public.profiles (id, full_name) values (sahip, 'M60 Sahip');
  insert into public.profiles (id, full_name, role) values (yon, 'M60 Yonetici', 'admin');
  insert into public.salons (slug, name, city, owner_id, active) values ('m60-a', 'M60 A', 'M60 Il', sahip, true) returning id into s1;
  insert into public.salons (slug, name, city, owner_id, active) values ('m60-b', 'M60 B', 'M60 Il', yon, false) returning id into s2;
  insert into public.barbers (salon_id, name) values (s1, 'M60 Berber A') returning id into b1;
  insert into public.barbers (salon_id, name) values (s2, 'M60 Berber B') returning id into b2;

  -- 1) girmeden yetki yok; liste bütün salonları ve kendi salonunu gösterir
  perform set_config('request.jwt.claims', json_build_object('sub', yon, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if public.owns_salon(s1) then raise exception '1: girmeden owns_salon true'; end if;
  select count(*) into n from public.admin_salon_listesi() l where l.id in (s1, s2);
  if n <> 2 then raise exception '1b: listede % salon', n; end if;
  select * into r from public.admin_salon_listesi() l where l.id = s1;
  if r.mine or r.owner_name <> 'M60 Sahip' or r.barbers <> 1 then raise exception '1c: liste satırı yanlış %', row_to_json(r); end if;
  if not (select l.mine from public.admin_salon_listesi() l where l.id = s2) then raise exception '1d: kendi salonu işaretsiz'; end if;
  begin
    perform public.admin_hesap_izi(b1, 'insert');
    raise exception '1e: girmeden hesap izi yazıldı';
  exception when insufficient_privilege then null;
  end;

  -- 2) gerekçesiz, süresiz giriş; panel_me salonu sahip yetkisiyle verir
  v_until := public.admin_access_start(s1);
  if v_until < now() + interval '9 years' then raise exception '2: süre sınırlı %', v_until; end if;
  if not public.owns_salon(s1) then raise exception '2b: giriş çalışmadı'; end if;
  select * into r from public.panel_me();
  if r.id <> s1 or r.role <> 'owner' or r.admin_until is null then raise exception '2c: panel_me yanlış %', row_to_json(r); end if;

  -- 3) her yazma sessizce kaydedilir (güne özel saat dahil); hesap işlemi de
  update public.barbers set title = 'Usta' where id = b1;
  insert into public.hours_overrides (barber_id, day, start_time, end_time) values (b1, current_date + 3, '10:00', '12:00');
  perform public.admin_hesap_izi(b1, 'insert');
  begin
    perform public.admin_hesap_izi(b2, 'delete');
    raise exception '3: başka salonun kuaförüne iz yazıldı';
  exception when insufficient_privilege then null;
  end;
  select k.changes into j from public.admin_erisim_kayitlari() k where k.salon = 'M60 A' and k.ended_at is null;
  if jsonb_array_length(coalesce(j, '[]'::jsonb)) <> 3 then raise exception '3b: kayıt eksik %', j; end if;

  -- 4) başka salona geçince önceki kapanır; bitirince ikisi de kapalı
  perform public.admin_access_start(s2, 'Eski site gerekçe gönderir');
  if public.owns_salon(s1) then raise exception '4: önceki giriş açık kaldı'; end if;
  perform public.admin_access_end();
  if public.owns_salon(s1) then raise exception '4b: bitirince açık'; end if;
  begin
    perform public.admin_access_start(s1, 'Müşteri 0532 123 45 67 aradı');
    raise exception '4c: telefonlu gerekçe kabul edildi';
  exception when invalid_parameter_value then null;
  end;

  -- 5) salon sahibi: giremez, listeyi ve kaydı okuyamaz, kendi yazması iz bırakmaz
  perform set_config('request.jwt.claims', json_build_object('sub', sahip, 'role', 'authenticated')::text, true);
  begin perform public.admin_access_start(s2); raise exception '5: sahip girdi'; exception when insufficient_privilege then null; end;
  begin perform count(*) from public.admin_salon_listesi(); raise exception '5b: sahip listeyi okudu'; exception when insufficient_privilege then null; end;
  begin perform count(*) from public.admin_erisim_kayitlari(); raise exception '5c: sahip kaydı okudu'; exception when insufficient_privilege then null; end;
  begin perform public.admin_hesap_izi(b1, 'insert'); raise exception '5d: sahip iz yazdı'; exception when insufficient_privilege then null; end;
  if public.owns_salon(s2) then raise exception '5e: sahip başka salonda yetkili'; end if;
  update public.barbers set title = 'Kalfa' where id = b1;
  reset role;
  select count(*) into n from public.admin_access_log l join public.admin_access a on a.id = l.access_id where a.salon_id = s1;
  if n <> 3 then raise exception '5f: iz sayısı % (3 bekleniyor)', n; end if;

  -- 6) oturumsuz hiçbirini çağıramaz
  if has_function_privilege('anon', 'public.admin_access_start(uuid, text)', 'execute')
     or has_function_privilege('anon', 'public.admin_salon_listesi()', 'execute')
     or has_function_privilege('anon', 'public.admin_erisim_kayitlari()', 'execute')
     or has_function_privilege('anon', 'public.admin_hesap_izi(uuid, text)', 'execute') then
    raise exception '6: anon yetkisi var';
  end if;

  -- 7) 2 yıllık temizlik: eski iz gider; taze izi olan giriş kalır ama açıksa kapanır; izi kalmayan giriş
  -- (açık unutulmuş olsa da) gider; 2 yılı dolmamış açık erişim sürer
  delete from public.admin_access;
  insert into public.admin_access (admin_id, salon_id, reason, started_at, expires_at, ended_at) values
    (yon, s1, 'Temizlik: açık', now() - interval '3 years', now() + interval '1 year', null),
    (yon, s1, 'Temizlik: taze izli', now() - interval '3 years', now() - interval '1 day', now() - interval '1 day'),
    (yon, s1, 'Temizlik: eski', now() - interval '3 years', now() - interval '1 day', now() - interval '1 day'),
    (yon, s1, 'Temizlik: açık eski', now() - interval '3 years', now() + interval '7 years', null),
    (yon, s1, 'Temizlik: yeni açık', now() - interval '1 year', now() + interval '9 years', null);
  insert into public.admin_access_log (access_id, at, tbl, op)
    select a.id, now() - (case when a.reason like '%eski' then interval '25 months' else interval '1 day' end), 'barbers', 'update' from public.admin_access a;
  perform public.purge_admin_access();
  if (select count(*) from public.admin_access) <> 3 or exists (select 1 from public.admin_access where reason like '%eski')
     or (select count(*) from public.admin_access_log) <> 3 then
    raise exception '7: temizlik yanlış';
  end if;
  if (select a.ended_at from public.admin_access a where a.reason = 'Temizlik: açık') is null
     or (select a.ended_at from public.admin_access a where a.reason = 'Temizlik: yeni açık') is not null then
    raise exception '7b: açık unutulan giriş kapanmadı ya da süren giriş kapandı';
  end if;

  -- 8) salon silinince açık erişim geçersiz
  perform set_config('request.jwt.claims', json_build_object('sub', yon, 'role', 'authenticated')::text, true);
  if not public.owns_salon(s1) then raise exception '8: açık erişim görünmüyor'; end if;
  update public.salons set deleted_at = now(), delete_after = now(), active = false, setup = false where id = s1;
  if public.owns_salon(s1) then raise exception '8b: silinmiş salonda yetki sürüyor'; end if;
end
$t$;
select 'TEST m60 TAMAM' as sonuc;
rollback;
