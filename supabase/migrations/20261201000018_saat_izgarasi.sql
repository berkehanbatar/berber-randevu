-- Müşteri saat seçicisi dolu saatleri de görsün (üstü çizili, seçilemez): "08:00 neden yok?"
-- sorusu doğmasın. Yalnız saat ve boş/dolu bilgisi döner; kimin aldığı, kişisel veri dönmez.
-- Bir saat, seçilen hizmetlerin hepsini yapan (ya da istenen) berberlerden en az biri o saatte
-- çalışıyorsa ızgarada yer alır; içlerinden biri boşsa available = true.
-- Geçmiş saatler ve ufuk dışı günler dönmez (available_slots ile aynı kurallar).

create function public.slot_grid(
  p_service_ids uuid[], p_date date, p_barber_id uuid default null)
returns table (starts_at timestamptz, available boolean)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare v uuid[] := public._valid_service_ids(p_service_ids);
begin
  if v is null then return; end if;
  return query
  with svc as (
    select make_interval(mins => s.duration_minutes)    as dur,
           make_interval(mins => sa.slot_step_minutes)  as step,
           sa.timezone                                  as tz,
           sa.booking_horizon_days                      as horizon,
           s.salon_id
    from public.services s
    join public.salons sa on sa.id = s.salon_id
    where s.id = v[1] and s.active and sa.active
  ),
  calisan as (
    -- O gün çalışan, hizmetlerin hepsini yapan berberlerin aday saatleri
    select distinct gs.t as starts_at
    from svc
    join public.barbers b on b.salon_id = svc.salon_id and b.active
    join public.working_hours wh on wh.barber_id = b.id and wh.weekday = extract(isodow from p_date)
    cross join lateral generate_series(
      (p_date + wh.start_time) at time zone svc.tz,
      ((p_date + wh.end_time) at time zone svc.tz) - svc.dur,
      svc.step) as gs(t)
    where (p_barber_id is null or b.id = p_barber_id)
      and public._offers_all(b.id, v)
      and p_date <= ((now() at time zone svc.tz)::date + svc.horizon)
      and gs.t > now()
  ),
  bos as (
    select distinct a.starts_at from public._available_slots_multi(v, p_date, p_barber_id, null) a
  )
  select c.starts_at, exists (select 1 from bos where bos.starts_at = c.starts_at)
  from calisan c
  order by c.starts_at;
end;
$$;

-- Supabase varsayılan yetkileri: yalnız anon/authenticated çağırabilsin (available_slots gibi).
revoke execute on function public.slot_grid(uuid[], date, uuid) from public;
grant execute on function public.slot_grid(uuid[], date, uuid) to anon, authenticated;
