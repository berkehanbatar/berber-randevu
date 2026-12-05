-- Migration 44 testi: en az ön süre (O4) ve iptal kesimi (O3). SQL Editor'da çalıştır; sonunda
-- ROLLBACK, iz bırakmaz. Beklenen: tek satır "TEST m44 TAMAM".
begin;
do $t$
declare
  s uuid;
  b uuid;
  svc uuid;
  sahip uuid := gen_random_uuid();
  saatler timestamptz[];
  yakin timestamptz;
  uzak timestamptz;
  j_yakin text;
  j_uzak text;
  r record;
begin
  insert into auth.users (id, email) values (sahip, 'm44-sahip@berber.test');
  insert into public.profiles (id, full_name) values (sahip, 'M44 Sahip');
  insert into public.salons (slug, name, city, owner_id, active, phone, address, timezone)
    values ('m44-test', 'M44 Salon', 'M44 Il', sahip, true, '+905990004444', 'M44 Adres', 'Europe/Istanbul') returning id into s;
  insert into public.barbers (salon_id, name) values (s, 'M44 Berber') returning id into b;
  insert into public.services (salon_id, name, duration_minutes) values (s, 'M44 Kesim', 30) returning id into svc;
  insert into public.barber_services (barber_id, service_id, salon_id, price) values (b, svc, s, 100);
  insert into public.working_hours (barber_id, weekday, start_time, end_time)
    select b, d, '00:00', '23:30' from generate_series(1, 7) d;

  -- varsayılanlar
  select min_notice_minutes, cancel_cutoff_minutes into r from public.salons where id = s;
  if r.min_notice_minutes <> 30 or r.cancel_cutoff_minutes <> 60 then raise exception '0: varsayılan yanlış'; end if;

  -- 1) ızgarada 30 dakikadan yakın saat yok
  select array_agg(g.starts_at order by g.starts_at) into saatler
  from (select * from public.slot_grid(array[svc], (now() at time zone 'Europe/Istanbul')::date, null)
        union all
        select * from public.slot_grid(array[svc], (now() at time zone 'Europe/Istanbul')::date + 1, null)) g;
  if saatler[1] < now() + interval '30 min' then raise exception '1: ızgarada yakın saat: %', saatler[1]; end if;
  if saatler[1] > now() + interval '61 min' then raise exception '1b: ilk saat çok uzak: %', saatler[1]; end if;
  yakin := saatler[1];                       -- 30-60 dk arası: kesim içinde
  select x into uzak from unnest(saatler) x where x > now() + interval '3 hours' order by x limit 1;

  -- 2) ön süreden yakın saat alınamaz
  begin
    perform public.book_appointment(array[svc], b, yakin - interval '30 min', 'Test Musteri', '0599 044 00 01', 'test', 'test');
    raise exception '2: yakın saat kabul edildi';
  exception when raise_exception then
    if sqlerrm <> 'TOO_SOON' then raise; end if;
  end;

  -- 3) kesim içindeki randevu internetten iptal/değiştirilemez, changeable = false
  select manage_token into j_yakin from public.book_appointment(array[svc], b, yakin, 'Test Musteri', '0599 044 00 02', 'test', 'test');
  select manage_token into j_uzak from public.book_appointment(array[svc], b, uzak, 'Test Musteri', '0599 044 00 03', 'test', 'test');
  if yakin <= now() + interval '60 min' then
    if (select changeable from public.get_appointment_by_token(j_yakin)) then raise exception '3: kesim içinde changeable'; end if;
    begin
      perform public.cancel_appointment_by_token(j_yakin);
      raise exception '3b: kesim içinde iptal edildi';
    exception when raise_exception then
      if sqlerrm <> 'CANCEL_CUTOFF' then raise; end if;
    end;
    begin
      perform public.reschedule_appointment_by_token(j_yakin, uzak + interval '30 min', null);
      raise exception '3c: kesim içinde değiştirildi';
    exception when raise_exception then
      if sqlerrm <> 'CANCEL_CUTOFF' then raise; end if;
    end;
  end if;

  -- 4) uzak randevu: yakın saate taşınamaz (TOO_SOON), uzak saate taşınır, iptal edilir
  if not (select changeable from public.get_appointment_by_token(j_uzak)) then raise exception '4: uzak randevu değiştirilemez'; end if;
  begin
    perform public.reschedule_appointment_by_token(j_uzak, now() + interval '5 min', null);
    raise exception '4b: yakın saate taşındı';
  exception when raise_exception then
    if sqlerrm <> 'TOO_SOON' then raise; end if;
  end;
  select manage_token into j_uzak from public.reschedule_appointment_by_token(j_uzak, uzak + interval '30 min', null);
  if not public.cancel_appointment_by_token(j_uzak) then raise exception '4c: iptal olmadı'; end if;

  -- 5) kurallar 0 olunca kesim içindeki randevu da iptal edilir
  update public.salons set min_notice_minutes = 0, cancel_cutoff_minutes = 0 where id = s;
  if not (select changeable from public.get_appointment_by_token(j_yakin)) then raise exception '5: 0 iken changeable değil'; end if;
  if not public.cancel_appointment_by_token(j_yakin) then raise exception '5b: 0 iken iptal olmadı'; end if;

  -- 6) sınır dışı değer yazılamaz; sahip kendi salonunda değiştirebilir
  begin
    update public.salons set cancel_cutoff_minutes = 2000 where id = s;
    raise exception '6: 2000 kabul edildi';
  exception when check_violation then null;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', sahip, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.salons set min_notice_minutes = 15, cancel_cutoff_minutes = 120 where id = s;
  reset role;
  if (select cancel_cutoff_minutes from public.salons where id = s) <> 120 then raise exception '6b: sahip değiştiremedi'; end if;

  raise notice 'ok';
end
$t$;
select 'TEST m44 TAMAM' as sonuc;
rollback;
