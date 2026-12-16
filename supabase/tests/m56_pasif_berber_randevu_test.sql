-- Migration 56 testi: ileri tarihli onaylı randevusu olan kuaför pasife alınamaz; geçmiş ya da iptal
-- randevu engel değil; salon silme temizliği engellenmez. SQL Editor'da migration'dan AYRI çalıştır;
-- ROLLBACK, iz bırakmaz. Beklenen: "TEST m56 TAMAM".
begin;
create or replace function pg_temp.olarak(p_uid uuid) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $f$;

do $t$
declare
  sahip uuid := gen_random_uuid();
  s1 uuid; ba uuid; bb uuid; bc uuid; sv uuid; apa uuid;
  n int;
begin
  insert into auth.users (id, email) values (sahip, 'm56-s@berber.test');
  insert into public.profiles (id, full_name) values (sahip, 'M56 S');
  insert into public.salons (slug, name, city, owner_id, active) values ('m56-a', 'M56 A', 'M56 Il', sahip, true) returning id into s1;
  insert into public.barbers (salon_id, name) values (s1, 'Berber A') returning id into ba;
  insert into public.barbers (salon_id, name) values (s1, 'Berber B') returning id into bb;
  insert into public.barbers (salon_id, name) values (s1, 'Berber C') returning id into bc;
  insert into public.services (salon_id, name, duration_minutes, price) values (s1, 'Kesim', 30, 300) returning id into sv;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, customer_name, customer_phone)
    values (s1, ba, sv, now() + interval '3 days', now() + interval '3 days 30 min', 'Musteri Bir', '+905000000001') returning id into apa;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, customer_name, customer_phone)
    values (s1, bb, sv, now() - interval '2 days', now() - interval '2 days' + interval '30 min', 'Musteri Iki', '+905000000002');
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, customer_name, customer_phone)
    values (s1, bc, sv, now() + interval '4 days', now() + interval '4 days 30 min', 'Musteri Uc', '+905000000003');

  perform pg_temp.olarak(sahip);
  -- 1) ileri tarihli onaylı randevusu olan kuaför pasife alınamaz
  begin
    update public.barbers set active = false where id = ba;
    raise exception '1a: ileri randevulu kuaför pasife alındı';
  exception when raise_exception then
    if sqlerrm <> 'BARBER_HAS_APPOINTMENTS' then raise; end if;
  end;
  -- ad değişikliği ve aktif→aktif tetiklemez
  update public.barbers set name = 'Berber A2' where id = ba;
  get diagnostics n = row_count;
  if n <> 1 then raise exception '1b: ad güncellenemedi'; end if;
  update public.barbers set active = true where id = ba;
  get diagnostics n = row_count;
  if n <> 1 then raise exception '1c: aktif→aktif güncellenemedi'; end if;

  -- 2) yalnız geçmiş randevusu olan kuaför pasife alınır
  update public.barbers set active = false where id = bb;
  get diagnostics n = row_count;
  if n <> 1 then raise exception '2: geçmiş randevulu kuaför pasife alınamadı'; end if;
  reset role;

  -- 3) randevu iptal edilince pasife alınır, sonra yeniden aktif yapılır
  update public.appointments set status = 'cancelled', cancelled_at = now(), cancelled_by = 'salon' where id = apa;
  perform pg_temp.olarak(sahip);
  update public.barbers set active = false where id = ba;
  get diagnostics n = row_count;
  if n <> 1 then raise exception '3a: iptal sonrası pasife alınamadı'; end if;
  update public.barbers set active = true where id = ba;
  get diagnostics n = row_count;
  if n <> 1 then raise exception '3b: yeniden aktif yapılamadı'; end if;
  reset role;

  -- 4) kural her rol için geçerli (postgres da engellenir); salon silme bekliyorsa (temizlik) geçer
  begin
    update public.barbers set active = false where id = bc;
    raise exception '4a: postgres ileri randevulu kuaförü pasife aldı';
  exception when raise_exception then
    if sqlerrm <> 'BARBER_HAS_APPOINTMENTS' then raise; end if;
  end;
  update public.salons set delete_after = now() + interval '7 days', active = false, setup = false where id = s1;
  update public.barbers set active = false where id = bc;
  get diagnostics n = row_count;
  if n <> 1 then raise exception '4b: silme bekleyen salonda kuaför pasife alınamadı'; end if;

  -- 5) tetikleyici işlevi doğrudan çağrılamaz
  if has_function_privilege('authenticated', 'public._barbers_deactivate_guard()', 'execute')
     or has_function_privilege('anon', 'public._barbers_deactivate_guard()', 'execute') then
    raise exception '5: tetikleyici işlevi çağrılabilir';
  end if;
end $t$;

select 'TEST m56 TAMAM' as sonuc;
rollback;
