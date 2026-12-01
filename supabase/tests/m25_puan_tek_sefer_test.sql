-- Migration 25: puan tek sefer. SQL Editor'da tek seferde çalıştır (postgres).
-- Davranış (ikinci puan ALREADY_RATED, ilk puan korunur, can_rate/edits_left) m20_puan_gecmis_test.sql
-- içinde sınanır; burada tanım ve yetkiler. Beklenen hata mesajı: "TEST 0 KALDI | hepsi gecti".
create or replace function pg_temp.k(p_ad text, p_ok boolean, p_ek text default null)
returns text language sql as $f$
  select case when coalesce(p_ok, false) then ''
              else ' KALDI ' || p_ad || coalesce('=' || p_ek, '') || ';' end;
$f$;

do $$
declare
  v_rate regprocedure := 'public.rate_appointment_by_token(text, smallint)'::regprocedure;
  v_get  regprocedure := 'public.get_appointment_by_token(text)'::regprocedure;
  v_src  text; v_rapor text := ''; v_kaldi int;
begin
  select p.prosrc into v_src from pg_proc p where p.oid = v_rate;
  v_rapor := v_rapor || pg_temp.k('rate: ALREADY_RATED var', v_src like '%ALREADY_RATED%');
  v_rapor := v_rapor || pg_temp.k('rate: EDIT_LIMIT/TOO_FAST yok',
    v_src not like '%EDIT_LIMIT%' and v_src not like '%TOO_FAST%');
  v_rapor := v_rapor || pg_temp.k('rate: UPDATE yolu yok', v_src not ilike '%update public.appointment_ratings%');

  v_rapor := v_rapor || pg_temp.k('ikisi de SECURITY DEFINER',
    (select bool_and(p.prosecdef) from pg_proc p where p.oid in (v_rate, v_get)));
  v_rapor := v_rapor || pg_temp.k('ikisinde search_path bos',
    (select bool_and('search_path=""' = any(p.proconfig)) from pg_proc p where p.oid in (v_rate, v_get)));

  v_rapor := v_rapor || pg_temp.k('yalniz service_role execute',
    has_function_privilege('service_role', v_rate, 'execute')
    and has_function_privilege('service_role', v_get, 'execute')
    and not has_function_privilege('anon', v_rate, 'execute')
    and not has_function_privilege('anon', v_get, 'execute')
    and not has_function_privilege('authenticated', v_rate, 'execute')
    and not has_function_privilege('authenticated', v_get, 'execute'));
  v_rapor := v_rapor || pg_temp.k('public yetkisi yok',
    not exists (select 1 from pg_proc p, aclexplode(p.proacl) a
                where p.oid in (v_rate, v_get) and a.grantee = 0));

  v_kaldi := (length(v_rapor) - length(replace(v_rapor, ' KALDI ', ''))) / length(' KALDI ');
  raise exception 'TEST % KALDI |%', v_kaldi, case when v_rapor = '' then ' hepsi gecti' else v_rapor end;
end $$;
