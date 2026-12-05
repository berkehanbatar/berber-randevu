-- Migration 50 testi: giriş kilidi e-posta + IP. SQL Editor'da çalıştır; ROLLBACK.
-- Beklenen: "TEST m50 TAMAM".
begin;
do $t$
declare
  e text := 'm50-' || gen_random_uuid() || '@berber.test';
  i int;
  k int;
begin
  -- 1) aynı IP'den 5 deneme serbest, 6. kilitler
  for i in 1..5 loop
    if public.login_begin(e, '10.0.0.1') <> 0 then raise exception '1: % . deneme kilitli', i; end if;
  end loop;
  k := public.login_begin(e, '10.0.0.1');
  if k < 800 then raise exception '1b: 6. deneme kilitlemedi (%)', k; end if;
  if public.login_begin(e, '10.0.0.1') = 0 then raise exception '1c: kilit sürmüyor'; end if;

  -- 2) aynı e-posta başka IP'den girebilir (sahip kilitlenmez)
  if public.login_begin(e, '10.0.0.2') <> 0 then raise exception '2: başka IP kilitli'; end if;
  perform public.login_finish(e, '10.0.0.2', 'ok');

  -- 3) void deneme sayılmaz: aynı IP'den 20 void deneme kilitlemez
  for i in 1..20 loop
    if public.login_begin(e, '10.0.0.3') <> 0 then raise exception '3: void % kilitli', i; end if;
    perform public.login_finish(e, '10.0.0.3', 'void');
  end loop;

  -- 4) dağıtık: farklı IP'lerden toplam 30'dan fazla deneme e-postayı kilitler
  for i in 1..40 loop
    k := public.login_begin(e, '10.1.0.' || i);
    exit when k > 0;
  end loop;
  if k = 0 then raise exception '4: dağıtık deneme kilitlemedi'; end if;
  if public.login_begin(e, '10.9.9.9') = 0 then raise exception '4b: e-posta kilidi yeni IP''de yok'; end if;

  -- 5) başka e-posta etkilenmez
  if public.login_begin('baska-' || e, '10.0.0.1') <> 0 then raise exception '5: başka e-posta kilitli'; end if;

  -- 6) yetki: anon/authenticated çağıramaz
  if has_function_privilege('anon', 'public.login_begin(text,text)', 'execute')
     or has_function_privilege('authenticated', 'public.login_finish(text,text,text)', 'execute') then
    raise exception '6: yetki açık';
  end if;
  raise notice 'ok';
end
$t$;
select 'TEST m50 TAMAM' as sonuc;
rollback;
