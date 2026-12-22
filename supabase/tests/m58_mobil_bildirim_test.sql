-- Migration 58 testi: iPhone uygulaması bildirimleri. Kapsam (yabancı kayıt olamaz, kuaför yalnız
-- kendi randevusunu alır), müşteri adının sızmaması, oturumu kapanan telefona gönderim yapılmaması,
-- geri sayımın başlaması ve tabloların kapalı olması.
-- SQL Editor'da migration'dan AYRI çalıştır; ROLLBACK, iz bırakmaz. Gerçek bildirim gitmez.
-- Beklenen: "TEST m58 TAMAM".
begin;

do $t$
declare
  sahip uuid := gen_random_uuid(); kuafor uuid := gen_random_uuid(); yabanci uuid := gen_random_uuid();
  o_sahip uuid := gen_random_uuid(); o_kuafor uuid := gen_random_uuid();
  s1 uuid; ba uuid; bb uuid; sv uuid; r1 uuid;
  t_sahip text := repeat('a', 64); t_kuafor text := repeat('b', 64);
  j jsonb; n int;
  -- Geri sayım "aynı gün" kuralına bakar: salonun yerel saati hep öğle civarı olsun, test gece de geçsin.
  fark int := 12 - extract(hour from now() at time zone 'UTC')::int;
begin
  insert into auth.users (id, email) values (sahip, 'm58-s@berber.test'), (kuafor, 'm58-k@berber.test'), (yabanci, 'm58-y@berber.test');
  insert into auth.sessions (id, user_id) values (o_sahip, sahip), (o_kuafor, kuafor);
  insert into public.profiles (id, full_name) values (sahip, 'M58 S');
  insert into public.salons (slug, name, city, owner_id, active, timezone)
    values ('m58-a', 'M58 A', 'M58 Il', sahip, true, 'Etc/GMT' || case when fark > 0 then '-' || fark when fark < 0 then '+' || -fark else '' end) returning id into s1;
  insert into public.barbers (salon_id, name, user_id) values (s1, 'Berber A', kuafor) returning id into ba;
  insert into public.barbers (salon_id, name) values (s1, 'Berber B') returning id into bb;
  insert into public.services (salon_id, name, duration_minutes, price) values (s1, 'Kesim', 30, 300) returning id into sv;

  -- 1) kayıt: yabancı reddedilir, sahip ve kuaför kaydolur
  perform set_config('request.jwt.claims', jsonb_build_object('sub', yabanci, 'role', 'authenticated')::text, true);
  begin
    perform public.mobil_cihaz_kaydet(s1, repeat('9', 64), repeat('c', 64), 'production', 'test', '{}');
    raise exception '1a: yabancı kayıt olabildi';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'NOT_OWNER' then raise; end if;
  end;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', sahip, 'role', 'authenticated', 'session_id', o_sahip)::text, true);
  perform public.mobil_cihaz_kaydet(s1, repeat('1', 64), t_sahip, 'production', 'test', '{}');
  perform set_config('request.jwt.claims', jsonb_build_object('sub', kuafor, 'role', 'authenticated', 'session_id', o_kuafor)::text, true);
  perform public.mobil_cihaz_kaydet(s1, repeat('2', 64), t_kuafor, 'production', 'test', '{}');
  perform public.mobil_canli_bildir(repeat('2', 64), 'baslat', repeat('d', 64));
  perform set_config('request.jwt.claims', '', true);

  -- 2) A'nın randevusu ikisine de gider, müşteri adı gitmez; geri sayım kuaförün telefonunda başlar
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
    values (s1, ba, sv, now() + interval '30 min', now() + interval '60 min', 'phone', 'Gizli Musteri', '+905000000001') returning id into r1;
  j := public.mobil_isler_al();
  select count(*) into n from jsonb_array_elements(j -> 'bildirimler') x where x ->> 'token' in (t_sahip, t_kuafor) and x ->> 'tur' = 'yeni';
  if n <> 2 then raise exception '2a: yeni randevu % cihaza gitti (2 olmalı)', n; end if;
  if j::text like '%Gizli%' or j::text like '%905000000001%' then raise exception '2b: müşteri bilgisi sızdı'; end if;
  if not exists (select 1 from jsonb_array_elements(j -> 'canli') x where x ->> 'token' = repeat('d', 64) and x ->> 'eylem' = 'start') then
    raise exception '2c: geri sayım başlamadı';
  end if;
  perform public.mobil_isler_bitir(jsonb_build_object('tamam', j -> 'kutu'));

  -- 3) B'nin randevusu kuaföre gitmez
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name, customer_phone)
    values (s1, bb, sv, now() + interval '90 min', now() + interval '120 min', 'phone', 'Gizli Musteri', '+905000000002');
  j := public.mobil_isler_al();
  if exists (select 1 from jsonb_array_elements(j -> 'bildirimler') x where x ->> 'token' = t_kuafor) then
    raise exception '3a: kuaför başkasının randevusunu aldı';
  end if;
  if not exists (select 1 from jsonb_array_elements(j -> 'bildirimler') x where x ->> 'token' = t_sahip) then
    raise exception '3b: sahip almadı';
  end if;
  perform public.mobil_isler_bitir(jsonb_build_object('tamam', j -> 'kutu'));

  -- 4) kuaförün oturumu kapanınca (şifre değişti, çıkış) o telefona gitmez
  delete from auth.sessions where id = o_kuafor;
  update public.appointments set status = 'cancelled' where id = r1;
  j := public.mobil_isler_al();
  if exists (select 1 from jsonb_array_elements(j -> 'bildirimler') x where x ->> 'token' = t_kuafor) then
    raise exception '4a: oturumu kapalı telefona gönderildi';
  end if;

  -- 5) tablolar ve gönderici fonksiyonlar panel kullanıcısına kapalı
  if has_table_privilege('authenticated', 'public.mobile_devices', 'select')
     or has_table_privilege('anon', 'public.mobile_devices', 'select')
     or has_function_privilege('authenticated', 'public.mobil_isler_al()', 'execute')
     or has_function_privilege('anon', 'public.mobil_cihaz_kaydet(uuid, text, text, text, text, jsonb)', 'execute') then
    raise exception '5: fazla yetki';
  end if;
end;
$t$;

select 'TEST m58 TAMAM' as sonuc;
rollback;
