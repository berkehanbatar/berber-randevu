-- Migration 45: güne özel ek çalışma saati (teknik denetim O8).
--
-- "Bu pazar bayram öncesi açığız", "bugün 21:00'e kadar" gibi tek günlük açılışlar haftalık düzeni
-- değiştirmeden girilir. Yalnız açma yönünde: o günün haftalık saatlerine eklenir (kapatma için
-- time_off zaten var). Saatler 30 dk ızgarasında (haftalık düzenle aynı baloncuklar).
-- _available_slots (randevu alma, panel ekleme/taşıma, berber seçimi) ve slot_grid, haftalık
-- saatler yerine _barber_day_ranges'i okur: haftalık aralıklar + o güne özel ek aralıklar.

create table if not exists public.hours_overrides (
  id         uuid primary key default gen_random_uuid(),
  barber_id  uuid not null references public.barbers (id),
  day        date not null,
  start_time time not null,
  end_time   time not null,
  created_at timestamptz not null default now(),
  constraint hours_overrides_range check (end_time > start_time and end_time <= '24:00'),
  constraint hours_overrides_grid check (
    extract(second from start_time) = 0 and extract(minute from start_time) in (0, 30)
    and extract(second from end_time) = 0 and extract(minute from end_time) in (0, 30)),
  constraint hours_overrides_unique unique (barber_id, day, start_time)
);
create index if not exists hours_overrides_day_idx on public.hours_overrides (barber_id, day);

alter table public.hours_overrides enable row level security;
-- Sahip (owns_salon) ya da berberin kendisi; time_off ile aynı. Geçmiş güne ve 400 günden
-- ileriye yazılmaz.
create policy hours_overrides_select on public.hours_overrides
  for select to authenticated
  using (exists (select 1 from public.barbers b where b.id = barber_id and public.owns_salon(b.salon_id))
         or (select public.is_my_barber(barber_id)));
create policy hours_overrides_insert on public.hours_overrides
  for insert to authenticated
  with check ((exists (select 1 from public.barbers b where b.id = barber_id and b.active and public.owns_salon(b.salon_id))
               or (select public.is_my_barber(barber_id)))
              and day >= current_date - 1 and day <= current_date + 400);
create policy hours_overrides_delete on public.hours_overrides
  for delete to authenticated
  using (exists (select 1 from public.barbers b where b.id = barber_id and public.owns_salon(b.salon_id))
         or (select public.is_my_barber(barber_id)));
revoke all on public.hours_overrides from anon, authenticated;
grant select, insert, delete on public.hours_overrides to authenticated;

-- Bir berberin o günkü çalışma aralıkları: haftalık + güne özel ek. Çakışan aralıklar aynı
-- saatleri iki kez üretir; çağıranlar distinct alır. Yalnız security definer fonksiyonlardan çağrılır.
create or replace function public._barber_day_ranges(p_barber_id uuid, p_date date)
returns table (start_time time, end_time time)
language sql stable set search_path = ''
as $$
  select wh.start_time, wh.end_time from public.working_hours wh
  where wh.barber_id = p_barber_id and wh.weekday = extract(isodow from p_date)
  union all
  select o.start_time, o.end_time from public.hours_overrides o
  where o.barber_id = p_barber_id and o.day = p_date;
$$;
revoke all on function public._barber_day_ranges(uuid, date) from public, anon, authenticated;

-- ------------------------------------------------------------------ boş saatler
create or replace function public._available_slots(
  p_service_id uuid, p_date date, p_barber_id uuid, p_ignore_appointment uuid)
returns table (barber_id uuid, starts_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  with svc as (
    select s.salon_id,
           make_interval(mins => s.duration_minutes)    as dur,
           make_interval(mins => sa.slot_step_minutes)  as step,
           sa.timezone                                  as tz,
           sa.booking_horizon_days                      as horizon
    from public.services s
    join public.salons sa on sa.id = s.salon_id
    where s.id = p_service_id and s.active and sa.active
  ),
  cand as (
    select b.id as barber_id, gs.t as starts_at, gs.t + svc.dur as ends_at
    from svc
    join public.barbers b
      on b.salon_id = svc.salon_id and b.active
    cross join lateral public._barber_day_ranges(b.id, p_date) wh
    cross join lateral generate_series(
      (p_date + wh.start_time) at time zone svc.tz,
      ((p_date + wh.end_time) at time zone svc.tz) - svc.dur,
      svc.step) as gs(t)
    where (p_barber_id is null or b.id = p_barber_id)
      and p_date <= ((now() at time zone svc.tz)::date + svc.horizon)
  )
  select distinct c.barber_id, c.starts_at
  from cand c
  where c.starts_at > now()
    and not exists (
      select 1 from public.time_off t
      where t.barber_id = c.barber_id
        and t.period && tstzrange(c.starts_at, c.ends_at, '[)'))
    and not exists (
      select 1 from public.appointments a
      where a.barber_id = c.barber_id
        and a.status <> 'cancelled'
        and (p_ignore_appointment is null or a.id <> p_ignore_appointment)
        and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(c.starts_at, c.ends_at, '[)'))
  order by c.starts_at, c.barber_id;
$$;


-- ------------------------------------------------------------------ saat ızgarası
create or replace function public.slot_grid(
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
           make_interval(mins => sa.min_notice_minutes) as min_notice,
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
    cross join lateral public._barber_day_ranges(b.id, p_date) wh
    cross join lateral generate_series(
      (p_date + wh.start_time) at time zone svc.tz,
      ((p_date + wh.end_time) at time zone svc.tz) - svc.dur,
      svc.step) as gs(t)
    where (p_barber_id is null or b.id = p_barber_id)
      and public._offers_all(b.id, v)
      and p_date <= ((now() at time zone svc.tz)::date + svc.horizon)
      and gs.t > now() + svc.min_notice
  ),
  bos as (
    select distinct a.starts_at from public._available_slots_multi(v, p_date, p_barber_id, null) a
  )
  select c.starts_at, exists (select 1 from bos where bos.starts_at = c.starts_at)
  from calisan c
  order by c.starts_at;
end;
$$;


revoke execute on function public.slot_grid(uuid[], date, uuid) from public;
grant execute on function public.slot_grid(uuid[], date, uuid) to anon, authenticated;
