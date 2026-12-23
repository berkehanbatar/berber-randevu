-- Migration 61 testi. Migration'dan AYRI çalıştırılır; rollback ile biter. Beklenen: TEST m61 TAMAM
begin;
do $t$
declare
  s uuid; b uuid; svc uuid; r record; v time; bekle timestamptz;
  sahip uuid := gen_random_uuid(); yabanci uuid := gen_random_uuid();
begin
  insert into auth.users (id, email) values (sahip, 'm61-sahip@ornek.invalid'), (yabanci, 'm61-yabanci@ornek.invalid');
  insert into public.profiles (id, full_name) values (sahip, 'M61 Sahip'), (yabanci, 'M61 Yabanci');
  insert into public.salons (slug, name, city, owner_id, active, paid_until) values ('m61-test-salonu', 'M61', 'Test', sahip, true, current_date + 30) returning id into s;
  insert into public.barbers (salon_id, name) values (s, 'M61 Berber') returning id into b;
  insert into public.services (salon_id, name, duration_minutes, category_id) values (s, 'M61 Kesim', 30, 1) returning id into svc;
  insert into public.barber_services (salon_id, barber_id, service_id, price) values (s, b, svc, 100);
  perform set_config('request.jwt.claims', json_build_object('sub', sahip, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 1) 3 saat önce (gece yarısından sonra düne düşer)
  bekle := date_trunc('minute', now() - interval '3 hours');
  v := (bekle at time zone 'Europe/Istanbul')::time;
  select * into r from public.panel_walk_in(array[svc], b, v);
  if r.starts_at <> bekle or r.ends_at <> bekle + interval '30 min' then raise exception '1: saat yanlış % (beklenen %)', r.starts_at, bekle; end if;

  -- 2) aynı saat ikinci kez dolu
  begin perform public.panel_walk_in(array[svc], b, v); raise exception '2: çakışma geçti'; exception when others then if sqlerrm <> 'WALK_IN_BUSY' then raise; end if; end;

  -- 3) 1 saat sonrası (en yakın geçmişi 23 saat önce) reddedilir
  begin perform public.panel_walk_in(array[svc], b, ((now() + interval '1 hour') at time zone 'Europe/Istanbul')::time); raise exception '3: ileri saat geçti'; exception when others then if sqlerrm <> 'WALK_IN_TIME' then raise; end if; end;

  -- 4) saatsiz çağrı eskisi gibi şimdi
  select * into r from public.panel_walk_in(p_service_ids => array[svc], p_barber_id => b);
  if r.starts_at <> date_trunc('minute', now()) then raise exception '4: şimdi değil'; end if;

  -- 5) yabancı yazamaz, oturumsuz çağıramaz
  perform set_config('request.jwt.claims', json_build_object('sub', yabanci, 'role', 'authenticated')::text, true);
  begin perform public.panel_walk_in(array[svc], b, v); raise exception '5: yabancı yazdı'; exception when others then if sqlerrm <> 'NOT_OWNER' then raise; end if; end;
  reset role;
  if has_function_privilege('anon', 'public.panel_walk_in(uuid[], uuid, time)', 'execute') then raise exception '5b: anon yetkisi'; end if;
  if (select count(*) from pg_proc where proname = 'panel_walk_in') <> 1 then raise exception '5c: iki imza'; end if;
end
$t$;
select 'TEST m61 TAMAM' as sonuc;
rollback;
