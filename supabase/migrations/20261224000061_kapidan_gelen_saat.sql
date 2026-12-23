-- Migration 61: "Kapıdan geldi" için saat seçimi (Berke, 2026-12-24).
-- p_time boşsa eskisi gibi şimdiki dakika yazılır; doluysa son 12 saat içindeki o saat. İleri saat yazılmaz
-- (o iş "Randevu ekle"). Eski site ve uygulama iki parametreyle çağırmaya devam eder; iki imza yan yana
-- kalırsa çağrı belirsiz olur, bu yüzden eskisi kaldırılır.
drop function if exists public.panel_walk_in(uuid[], uuid);
create function public.panel_walk_in(p_service_ids uuid[], p_barber_id uuid, p_time time default null)
returns table (appointment_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_ids    uuid[] := public._valid_service_ids(p_service_ids);
  v_svc    record;
  v_price  numeric(10, 2);
  v_starts timestamptz := date_trunc('minute', now());
  v_ends   timestamptz;
  v_id     uuid;
begin
  select s.salon_id, s.duration_minutes, sa.timezone into v_svc
  from public.services s join public.salons sa on sa.id = s.salon_id
  where s.id = p_service_ids[1];
  if not found or not (public.owns_salon(v_svc.salon_id) or public.is_my_barber(p_barber_id)) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;
  if v_ids is null then
    raise exception 'SERVICE_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.barbers b
                 where b.id = p_barber_id and b.salon_id = v_svc.salon_id and b.active) then
    raise exception 'BARBER_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not public._offers_all(p_barber_id, v_ids) then
    raise exception 'BARBER_NOT_OFFERING' using errcode = 'P0001';
  end if;

  -- Saat verildiyse salonun saatiyle son gerçekleşen o saattir (gece yarısından sonra düne düşebilir).
  if p_time is not null then
    v_starts := ((now() at time zone v_svc.timezone)::date + date_trunc('minute', p_time)::time) at time zone v_svc.timezone;
    if v_starts > now() then
      v_starts := ((now() at time zone v_svc.timezone)::date - 1 + date_trunc('minute', p_time)::time) at time zone v_svc.timezone;
    end if;
    if v_starts < now() - interval '12 hours' then
      raise exception 'WALK_IN_TIME' using errcode = 'P0001';
    end if;
  end if;

  v_ends := v_starts + make_interval(mins => v_svc.duration_minutes);
  select sum(bs.price) into v_price from public.barber_services bs
  where bs.barber_id = p_barber_id and bs.service_id = any (v_ids);

  begin
    insert into public.appointments
      (salon_id, barber_id, service_id, starts_at, ends_at, source, price, status,
       attendance_marked_at, attendance_marked_by)
    values
      (v_svc.salon_id, p_barber_id, v_ids[1], v_starts, v_ends, 'walk_in', v_price, 'completed',
       now(), (select auth.uid()))
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'WALK_IN_BUSY' using errcode = 'P0001';
  end;

  insert into public.appointment_services (appointment_id, service_id, name, price)
  select v_id, s.id, s.name, bs.price
  from public.services s join public.barber_services bs on bs.service_id = s.id and bs.barber_id = p_barber_id
  where s.id = any (v_ids);

  return query select v_id, v_starts, v_ends;
end;
$$;
revoke all on function public.panel_walk_in(uuid[], uuid, time) from public, anon, authenticated, service_role;
grant execute on function public.panel_walk_in(uuid[], uuid, time) to authenticated;

notify pgrst, 'reload schema';
