-- Migration 31 testi: silinen salon fotoğrafının beyan izi. SQL Editor'da çalıştır; ROLLBACK,
-- iz bırakmaz. Beklenen: tek satır "TEST m31 TAMAM".
begin;
do $t$
declare
  u1 uuid := gen_random_uuid();
  s1 uuid;
  n int;
  r record;
begin
  insert into auth.users (id, email) values (u1, 'm31-a@berber.test');
  insert into public.profiles (id, full_name) values (u1, 'M31 A');
  insert into public.salons (slug, name, city, owner_id, active)
    values ('m31-a', 'M31 A', 'M31 Il', u1, true) returning id into s1;

  -- 1) sahip ekler ve siler
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.salon_photos (salon_id, path, sort_order, consent_version, consent_by)
    values (s1, s1 || '/bbbbbbbb1.webp', 0, 'v-test', u1);
  delete from public.salon_photos where salon_id = s1;
  get diagnostics n = row_count;
  if n <> 1 then raise exception '1: sahip silemedi'; end if;

  -- 2) sahip izi okuyamaz / silemez
  begin
    perform 1 from public.salon_photo_log;
    raise exception '2: authenticated izi okuyabildi';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.salon_photo_log;
    raise exception '2b: authenticated izi silebildi';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- 3) iz yazıldı: beyan alanları ve silen kişi doğru
  select * into r from public.salon_photo_log where salon_id = s1;
  if not found then raise exception '3: iz yazılmadı'; end if;
  if r.path <> s1 || '/bbbbbbbb1.webp' or r.consent_version <> 'v-test'
     or r.consent_by <> u1 or r.yapan is distinct from u1 then
    raise exception '3: iz alanları yanlış: %', row_to_json(r);
  end if;

  -- 4) anon da okuyamaz
  set local role anon;
  begin
    perform 1 from public.salon_photo_log;
    raise exception '4: anon izi okuyabildi';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- 5) temizlik: 2 yıldan eskisi gider, yenisi kalır
  insert into public.salon_photo_log (salon_id, path, consent_at, consent_version, zaman)
    values (s1, s1 || '/cccccccc1.webp', now() - interval '3 years', 'v-eski', now() - interval '25 months');
  perform public.purge_salon_photo_log();
  select count(*) into n from public.salon_photo_log where salon_id = s1;
  if n <> 1 then raise exception '5: temizlik yanlış, kalan %', n; end if;
  if exists (select 1 from public.salon_photo_log where salon_id = s1 and consent_version = 'v-eski') then
    raise exception '5: eski satır silinmedi';
  end if;

  -- 6) cron işi kayıtlı
  if not exists (select 1 from cron.job where jobname = 'salon-foto-iz-temizle') then
    raise exception '6: cron işi yok';
  end if;
end
$t$;
select 'TEST m31 TAMAM' as sonuc;
rollback;
