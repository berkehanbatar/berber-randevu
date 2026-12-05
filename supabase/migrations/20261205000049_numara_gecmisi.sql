-- Migration 49: yasaklamadan önce numaranın son randevuları (denetim D21).
--
-- Telefonla/panelden girilen randevuda numara doğrulanmaz (salon ne yazdıysa o). Yönetici bir
-- numarayı yasaklamadan önce o numaranın son 10 randevusunu görür: salon, zaman, kaynak (online /
-- telefon / kapıdan), durum. Böylece yalnız salonun elle yazdığı bir numarayı (belki yanlış
-- yazılmış, başkasına ait) yasaklamadan önce fark eder. Müşteri adı dönmez (gerekmez).
create or replace function public.admin_phone_history(p_phone text)
returns table (salon text, starts_at timestamptz, source text, status text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_phone text := public._normalize_tr_phone(p_phone);
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  if v_phone is null then raise exception 'INVALID_PHONE' using errcode = 'P0001'; end if;
  return query
    select s.name, a.starts_at, a.source::text, a.status::text
    from public.appointments a join public.salons s on s.id = a.salon_id
    where a.customer_phone = v_phone
    order by a.starts_at desc
    limit 10;
end;
$$;
revoke all on function public.admin_phone_history(text) from public, anon, authenticated, service_role;
grant execute on function public.admin_phone_history(text) to authenticated;
