-- Migration 24: salon_cards puan eşiği (n >= 5). SQL Editor'da tek seferde çalıştır (postgres).
-- Beklenen hata mesajı: "TEST 0 KALDI | hepsi gecti". Sondaki raise exception her şeyi geri alır.
create or replace function pg_temp.k(p_ad text, p_ok boolean, p_ek text default null)
returns text language sql as $f$
  select case when coalesce(p_ok, false) then ''
              else ' KALDI ' || p_ad || coalesce('=' || p_ek, '') || ';' end;
$f$;

do $$
declare
  s4 uuid; s5 uuid; v text; v_rapor text := ''; v_kaldi int;
begin
  insert into public.salons (slug, name, city, phone) values ('m24-test-dort', 'M24 Dort', 'M24 Il', '+905320024004')
    returning id into s4;
  insert into public.salons (slug, name, city, phone) values ('m24-test-bes', 'M24 Bes', 'M24 Il', '+905320024005')
    returning id into s5;
  insert into public.salon_rating_stats (salon_id, n, ortalama) values (s4, 4, 4.25), (s5, 5, 4.64);

  set local role anon;
  select coalesce(avg_stars::text, 'null') || '|' || coalesce(n::text, 'null') into v
    from public.salon_cards() where id = s4;
  reset role;
  v_rapor := v_rapor || pg_temp.k('4 tekil -> ikisi de null', v = 'null|null', v);

  set local role anon;
  select coalesce(avg_stars::text, 'null') || '|' || coalesce(n::text, 'null') into v
    from public.salon_cards() where id = s5;
  reset role;
  v_rapor := v_rapor || pg_temp.k('5 tekil -> 4.6|5', v = '4.6|5', v);

  v_rapor := v_rapor || pg_temp.k('yetki: anon ve authenticated var, service_role yok',
    has_function_privilege('anon', 'public.salon_cards()', 'execute')
    and has_function_privilege('authenticated', 'public.salon_cards()', 'execute')
    and not has_function_privilege('service_role', 'public.salon_cards()', 'execute'));
  v_rapor := v_rapor || pg_temp.k('public yetkisi yok',
    not exists (select 1 from pg_proc p, aclexplode(p.proacl) a
                where p.oid = 'public.salon_cards()'::regprocedure and a.grantee = 0));

  v_kaldi := (length(v_rapor) - length(replace(v_rapor, 'KALDI', ''))) / 5;
  raise exception 'TEST % KALDI |%', v_kaldi, case when v_kaldi = 0 then ' hepsi gecti' else v_rapor end;
end $$;
