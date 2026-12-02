-- Migration 30 testi: salon fotoğrafları. SQL Editor'da çalıştır; ROLLBACK, iz bırakmaz.
-- Beklenen: tek satır "TEST m30 TAMAM".
begin;
do $t$
declare
  u1 uuid := gen_random_uuid();
  u2 uuid := gen_random_uuid();
  s1 uuid; s2 uuid;
  n int;
  i int;
  ok boolean;
begin
  insert into auth.users (id, email) values (u1, 'm30-a@berber.test'), (u2, 'm30-b@berber.test');
  insert into public.profiles (id, full_name) values (u1, 'M30 A'), (u2, 'M30 B');
  insert into public.salons (slug, name, city, owner_id, active, setup)
    values ('m30-a', 'M30 A', 'M30 Il', u1, false, true) returning id into s1;
  insert into public.salons (slug, name, city, owner_id, active)
    values ('m30-b', 'M30 B', 'M30 Il', u2, true) returning id into s2;

  -- 1) hazırlıktaki sahip ekler (consent_by kendisi olmalı)
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.salon_photos (salon_id, path, sort_order, consent_version, consent_by)
    values (s1, s1 || '/aaaaaaaa1.webp', 0, 'v1', u1);
  -- 1b) başkası adına beyan reddedilir
  begin
    insert into public.salon_photos (salon_id, path, consent_version, consent_by)
      values (s1, s1 || '/aaaaaaaa2.webp', 'v1', u2);
    raise exception '1b: consent_by başkası kabul edildi';
  exception when insufficient_privilege then null;
  end;
  -- 1c) başka salona ekleyemez
  begin
    insert into public.salon_photos (salon_id, path, consent_version, consent_by)
      values (s2, s2 || '/aaaaaaaa3.webp', 'v1', u1);
    raise exception '1c: başka salona eklendi';
  exception when insufficient_privilege then null;
  end;
  -- 1d) yol biçimi: başka salonun klasörü reddedilir
  begin
    insert into public.salon_photos (salon_id, path, consent_version, consent_by)
      values (s1, s2 || '/aaaaaaaa4.webp', 'v1', u1);
    raise exception '1d: yanlış yol kabul edildi';
  exception when check_violation then null;
  end;
  -- 1e) storage: kendi klasörü evet, başkası hayır
  if not public._salon_photo_ok(s1 || '/abcdefgh1.webp') then raise exception '1e: kendi yolu reddedildi'; end if;
  if public._salon_photo_ok(s2 || '/abcdefgh1.webp') then raise exception '1e2: başka salon yolu kabul'; end if;
  if public._salon_photo_ok('../x/abcdefgh1.webp') then raise exception '1e3: bozuk yol kabul'; end if;
  -- 1f) consent alanlarını değiştiremez
  begin
    update public.salon_photos set consent_version = 'x' where salon_id = s1;
    raise exception '1f: consent güncellendi';
  exception when insufficient_privilege then null;
  end;
  update public.salon_photos set sort_order = 5 where salon_id = s1;
  reset role;

  -- 2) anon hazırlık salonunun fotoğrafını görmez
  set local role anon;
  select count(*) into n from public.salon_photos where salon_id = s1;
  if n <> 0 then raise exception '2: anon hazırlık fotoğrafını görüyor'; end if;
  begin
    perform consent_by from public.salon_photos limit 1;
    raise exception '2b: anon consent_by okuyabiliyor';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- 3) 8 sınırı
  for i in 2..8 loop
    insert into public.salon_photos (salon_id, path, consent_version, consent_by)
      values (s1, s1 || '/bbbbbbbb' || i || '.webp', 'v1', u1);
  end loop;
  begin
    insert into public.salon_photos (salon_id, path, consent_version, consent_by)
      values (s1, s1 || '/bbbbbbbb9.webp', 'v1', u1);
    raise exception '3: 9. fotoğraf eklendi';
  exception when raise_exception then
    if sqlerrm <> 'PHOTO_LIMIT' then raise; end if;
  end;

  -- 4) yayına alınca anon görür
  update public.salons set active = true where id = s1;
  set local role anon;
  select count(*) into n from public.salon_photos where salon_id = s1;
  if n <> 8 then raise exception '4: anon % fotoğraf görüyor', n; end if;
  reset role;

  -- 5) pasife alınan salonun sahibi yazamaz, anon görmez
  update public.salons set active = false where id = s1;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  set local role authenticated;
  delete from public.salon_photos where salon_id = s1;
  get diagnostics n = row_count;
  if n <> 0 then raise exception '5: pasif salonda silindi'; end if;
  reset role;
  set local role anon;
  select count(*) into n from public.salon_photos where salon_id = s1;
  if n <> 0 then raise exception '5b: anon pasif salon fotoğrafı görüyor'; end if;
  reset role;

  -- 6) berber hesabı (sahip değil) yazamaz: u2 s1'e yazamaz zaten 1c'de; aktif s2'de sahip silebilir
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.salon_photos (salon_id, path, consent_version, consent_by)
    values (s2, s2 || '/cccccccc1.webp', 'v1', u2);
  delete from public.salon_photos where salon_id = s2;
  get diagnostics n = row_count;
  if n <> 1 then raise exception '6: sahip silemedi'; end if;
  reset role;
end
$t$;
select 'TEST m30 TAMAM' as sonuc;
rollback;
