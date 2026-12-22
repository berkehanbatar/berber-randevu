-- Migration 59 testi: uygulamadan hesap açma, yayın onayı ve App Store üyeliği.
-- Migration'dan SONRA, AYRI bir çalıştırmada SQL Editor'da çalıştır; sonunda ROLLBACK, iz bırakmaz.
-- Beklenen: tek satır "TEST m59 TAMAM".
begin;
do $t$
declare
  u uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); y uuid := gen_random_uuid();
  s uuid; s2 uuid; b uuid; h uuid; k int;
  bugun date := (now() at time zone 'Europe/Istanbul')::date;
  d date; onceki date; v text; n int; r record;
begin
  insert into auth.users (id, email) values (u, 'm59-a@berber.test'), (u2, 'm59-b@berber.test'), (y, 'm59-y@berber.test');
  insert into public.profiles (id, full_name, role) values (y, 'M59 Yönetici', 'admin');

  -- 1) hesap açma: hazırlık modunda, adres çakışınca ve ayrılmış adda sıradaki adres
  s  := public.kayit_salon_ac(u,  'M59 Sahip', 'M59 Salon', 'm59-salon', 'İstanbul', '05320000000');
  s2 := public.kayit_salon_ac(u2, 'M59 Sahip', 'M59 Salon', 'm59-salon', 'İstanbul', null);
  select * into r from public.salons where id = s;
  if r.active or not r.setup or r.slug <> 'm59-salon' or r.owner_id <> u then raise exception '1: salon yanlış açıldı'; end if;
  if (select slug from public.salons where id = s2) <> 'm59-salon-2' then raise exception '1b: adres çakışması'; end if;
  if (select role from public.profiles where id = u) <> 'salon_owner' then raise exception '1c: rol'; end if;
  begin
    perform public.kayit_salon_ac(u, 'M59 Sahip', 'İkinci', 'm59-ikinci', 'İstanbul', null);
    raise exception '1d: ikinci salon açılabildi';
  exception when others then if sqlerrm <> 'ACCOUNT_EXISTS' then raise; end if; end;

  -- 2) yetki: sahip sunucu fonksiyonlarını ve tabloları kullanamaz
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.uyelik_apple_isle(s, s, 'x', 'x', 'x', 'Production', now());
    raise exception '2: sahip kendine üyelik ekleyebildi';
  exception when insufficient_privilege then null; end;
  begin
    perform public.kayit_salon_ac(u, 'a', 'b', 'c', 'd', null);
    raise exception '2b: kayıt fonksiyonu açık';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.apple_transactions;
    raise exception '2c: tablo okunabildi';
  exception when insufficient_privilege then null; end;
  begin
    update public.salons set paid_until = bugun + 900 where id = s;
    raise exception '2d: sahip süresini değiştirebildi';
  exception when insufficient_privilege then null; end;
  begin
    perform public.admin_yayin_karar(s, true);
    raise exception '2e: sahip kendini onayladı';
  exception when insufficient_privilege then null; end;

  -- 3) eksik salon yayına istenemez; tamamlanınca istenir
  begin
    perform public.panel_yayin_iste();
    raise exception '3: eksik salon istenebildi';
  exception when others then if sqlerrm <> 'NOT_READY' then raise; end if; end;
  reset role;
  select id into k from public.service_categories order by id limit 1;
  insert into public.barbers (salon_id, name) values (s, 'M59 Kuaför') returning id into b;
  insert into public.services (salon_id, name, category_id) values (s, 'M59 Kesim', k) returning id into h;
  insert into public.barber_services (barber_id, service_id, salon_id, price) values (b, h, s, 100);
  insert into public.working_hours (barber_id, weekday, start_time, end_time) values (b, 1, '09:00', '18:00');
  set local role authenticated;
  perform public.panel_yayin_iste();
  select * into r from public.panel_uyelik();
  if r.salon_id <> s or r.review_requested_at is null or not r.setup or r.on_trial then raise exception '3b: panel_uyelik'; end if;
  reset role;

  -- 4) yönetici onayı: 3 gün deneme, salon açılır; ikinci karar geçersiz
  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.admin_yayin_bekleyen() where id = s;
  if n <> 1 then raise exception '4: bekleyen listesi'; end if;
  d := public.admin_yayin_karar(s, true);
  if d <> bugun + 3 then raise exception '4b: deneme %', d; end if;
  begin
    perform public.admin_yayin_karar(s, true);
    raise exception '4c: iki kez onaylandı';
  exception when others then if sqlerrm <> 'INVALID_STATE' then raise; end if; end;
  reset role;
  select * into r from public.salons where id = s;
  if not r.active or r.setup then raise exception '4d: salon açılmadı'; end if;

  -- 5) ödeme 1 ay ekler; aynı işlem tekrar gelince eklemez; yenileme bir ay daha ekler
  onceki := bugun + 3;
  d := public.uyelik_apple_isle(s, s, 'm59-1', 'm59-1', 'aylik', 'Production', now() + interval '1 month', null, 999);
  if d <> (onceki + interval '1 month')::date then raise exception '5: % ', d; end if;
  if public.uyelik_apple_isle(s, s, 'm59-1', 'm59-1', 'aylik', 'Production', now() + interval '1 month', null, 999) <> d then raise exception '5b: çift sayıldı'; end if;
  onceki := d;
  d := public.uyelik_apple_isle(null, null, 'm59-2', 'm59-1', 'aylik', 'Production', now() + interval '2 month', null, 999); -- bildirim: salon ilk alımdan bulunur
  if d <> (onceki + interval '1 month')::date then raise exception '5c: yenileme %', d; end if;
  select count(*), sum(amount) into r from public.membership_payments where salon_id = s;
  if r.count <> 2 or r.sum <> 1998 then raise exception '5d: ödeme kaydı'; end if;

  -- 5e) bildirimdeki yenileme makbuzdaki salona gider, oturum gerekmez
  if public.uyelik_apple_isle(s, null, 'm59-2', 'm59-1', 'aylik', 'Production', now() + interval '2 month') <> d then raise exception '5e'; end if;

  -- 6) aynı abonelik başka salonda kullanılamaz
  begin
    perform public.uyelik_apple_isle(s, s2, 'm59-3', 'm59-1', 'aylik', 'Production', now() + interval '3 month');
    raise exception '6: abonelik iki salonda';
  exception when others then if sqlerrm <> 'APPLE_BASKA_SALON' then raise; end if; end;

  -- 7) iade günleri geri alır (bir kez); iade iptali geri verir
  if public.uyelik_apple_isle(null, null, 'm59-2', 'm59-1', 'aylik', 'Production', now() + interval '2 month', now()) <> onceki then raise exception '7: iade'; end if;
  if public.uyelik_apple_isle(null, null, 'm59-2', 'm59-1', 'aylik', 'Production', now() + interval '2 month', now()) <> onceki then raise exception '7b: iade iki kez'; end if;
  if public.uyelik_apple_isle(s, s, 'm59-2', 'm59-1', 'aylik', 'Production', now() + interval '2 month') <> onceki then raise exception '7c: eski makbuz iadeyi sildi'; end if;
  if public.uyelik_apple_isle(null, null, 'm59-2', 'm59-1', 'aylik', 'Production', now() + interval '2 month', null, null, true) <> d then raise exception '7d: iade iptali'; end if;

  -- 7e) az günü kalmışken iade + iade iptali gün üretmez; ödeme kaydı iade diye işaretlenir
  update public.salons set paid_until = bugun + 5 where id = s;
  if public.uyelik_apple_isle(null, null, 'm59-2', 'm59-1', 'aylik', 'Production', now() + interval '2 month', now()) <> bugun - 1 then raise exception '7e'; end if;
  if not exists (select 1 from public.membership_payments where salon_id = s and note = 'App Store (iade edildi)') then raise exception '7f: iade notu'; end if;
  if public.uyelik_apple_isle(null, null, 'm59-2', 'm59-1', 'aylik', 'Production', now() + interval '2 month', null, null, true) <> bugun + 5 then raise exception '7g: gün üretildi'; end if;
  -- 7h) iade ödemeden önce gelirse gün eklenmez; iade iptal olunca ay sayılır
  if public.uyelik_apple_isle(s, null, 'm59-7', 'm59-1', 'aylik', 'Production', now() + interval '1 month', now()) <> bugun + 5 then raise exception '7h'; end if;
  if public.uyelik_apple_isle(s, null, 'm59-7', 'm59-1', 'aylik', 'Production', now() + interval '1 month', null, 999, true) <> (bugun + 5 + interval '1 month')::date then raise exception '7i: iptal edilen iade sayılmadı'; end if;

  -- 8) süresi dolup kapanan salon ödemeyle bugünden açılır; elle kapatılan açılmaz
  update public.salons set paid_until = bugun - 20 where id = s;
  perform public.membership_sweep();
  if (select active from public.salons where id = s) then raise exception '8: kapanmadı'; end if;
  d := public.uyelik_apple_isle(s, s, 'm59-4', 'm59-1', 'aylik', 'Production', now() + interval '1 month', null, 999);
  select * into r from public.salons where id = s;
  if not r.active or r.lapsed or d < bugun + 27 or d > bugun + 32 then raise exception '8b: açılmadı %', d; end if;
  update public.salons set active = false where id = s;
  perform public.uyelik_apple_isle(s, s, 'm59-5', 'm59-1', 'aylik', 'Production', now() + interval '1 month', null, 999);
  if (select active from public.salons where id = s) then raise exception '8c: elle kapatılan salon açıldı'; end if;
  update public.salons set active = true where id = s;

  -- 9) deneme (Sandbox) alışverişi ay eklemez, ödeme kaydı yazmaz
  select paid_until into onceki from public.salons where id = s2;
  if public.uyelik_apple_isle(s2, s2, 'm59-s1', 'm59-s1', 'aylik', 'Sandbox', now() + interval '5 min') > bugun + 1 then raise exception '9: sandbox ay ekledi'; end if;
  if exists (select 1 from public.membership_payments where salon_id = s2) then raise exception '9b: sandbox ödeme yazdı'; end if;

  -- 10) silinmeyi bekleyen kapalı salon ödemeyle açılmaz, hata da vermez
  update public.salons set active = false, lapsed = true, paid_until = bugun - 20, delete_after = now() + interval '7 days', delete_prev_active = false, delete_prev_setup = false where id = s;
  perform public.uyelik_apple_isle(s, s, 'm59-6', 'm59-1', 'aylik', 'Production', now() + interval '1 month', null, 999);
  if (select active from public.salons where id = s) then raise exception '10: silinecek salon açıldı'; end if;

  -- 11) hesap açma sınırı: IP başına 3
  for i in 1..3 loop if not public.kayit_basla('203.0.113.59') then raise exception '11: erken engel (günlük toplam dolu olabilir)'; end if; end loop;
  if public.kayit_basla('203.0.113.59') then raise exception '11b: sınır yok'; end if;

  -- 13) salonunu silip yenisini açan sahip aynı Apple zinciriyle devam eder
  update public.salons set deleted_at = now(), owner_id = null where id = s;
  onceki := (select paid_until from public.salons where id = s2);
  d := public.uyelik_apple_isle(s2, s2, 'm59-8', 'm59-1', 'aylik', 'Production', now() + interval '1 month', null, 999);
  if d < (onceki + interval '1 month')::date then raise exception '13: yeni salona eklenmedi %', d; end if;
  -- eski salonun süren aboneliği (makbuzda silinmiş salon yazar): sahibin yeni salonuna geçer
  if public.uyelik_apple_isle(s, s2, 'm59-6', 'm59-1', 'aylik', 'Production', now() + interval '3 months') <> ((now() + interval '3 months') at time zone 'Europe/Istanbul')::date then raise exception '13b: kalan dönem geçmedi'; end if;
  if public.uyelik_apple_isle(s, null, 'm59-9', 'm59-1', 'aylik', 'Production', now() + interval '4 months', null, 999) < bugun + 110 then raise exception '13c: yenileme yeni salona gitmedi'; end if;
  delete from public.apple_transactions where salon_id = s2;
  delete from public.membership_payments where salon_id = s2;

  -- 14) geri çevrilen başvuruda 90 gün baştan sayılır
  update public.salons set self_registered_at = now() - interval '200 days', review_requested_at = now() where id = s2;
  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  perform public.admin_yayin_karar(s2, false);
  perform public.kayit_temizle();
  if (select delete_after from public.salons where id = s2) is not null then raise exception '14: geri çevrilen salon aynı gece silinecekti'; end if;

  -- 12) 90 gün bekleyen hazırlık silinmeye alınır, hesabıyla gider
  update public.salons set self_registered_at = now() - interval '91 days' where id = s2;
  perform public.kayit_temizle();
  perform public.purge_deleted_salons();
  if exists (select 1 from auth.users where id = u2) then raise exception '12: eski kayıt silinmedi'; end if;
  if (select deleted_at from public.salons where id = s2) is null then raise exception '12b: salon silinmedi'; end if;
end
$t$;
select 'TEST m59 TAMAM' as sonuc;
rollback;
