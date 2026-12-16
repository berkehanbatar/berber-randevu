-- Migration 57: "gelmedi" (no_show) randevu boş saat hesabında da saati boşaltır (denetim 2026-12-16, D1).
-- m47'den beri çakışma kısıtı (appointments_no_overlap) no_show randevuyu yok sayar; panelde yerine
-- kapıdan gelen yazılabilir. Ama boş saat hesabı (_available_slots: online randevu, saat ızgarası,
-- müşterinin taşıması) ve berber seçimindeki günlük iş sayısı (_pick_barber_multi) no_show'u hâlâ
-- dolu sayıyordu. İkisi de kısıtla aynı kurala getirildi.
-- Gövdeler son tanımların (m45 _available_slots, m6 _pick_barber_multi) birebir kopyasıdır; yalnız
-- durum koşulu değişti: status <> 'cancelled'  ->  status not in ('cancelled', 'no_show').
-- Etki küçüktür: no_show yalnız randevu başladıktan sonra işaretlenebilir, boş saat yalnız ileri
-- başlangıçları listeler. Adımı 30 dk'dan kısa salonda (ör. 15 dk) 10:00 randevusu "gelmedi"
-- işaretlenince 10:15 online alınabilir olur; berber seçiminde gelmeyen randevu iş sayılmaz.
-- _pick_barber (m1, tek hizmet) artık hiçbir işlevden çağrılmıyor; dokunulmadı.
-- create or replace yetkileri korur; revoke satırları belgeleme için tekrarlandı.

-- ------------------------------------------------------------------ boş saatler (m45'ten)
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
        and a.status not in ('cancelled', 'no_show')
        and (p_ignore_appointment is null or a.id <> p_ignore_appointment)
        and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(c.starts_at, c.ends_at, '[)'))
  order by c.starts_at, c.barber_id;
$$;
revoke all on function public._available_slots(uuid, date, uuid, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ berber seçimi (m6'dan)
-- Berber seçimi: istenen berber, yoksa tercih edilen, yoksa o gün en az işi olan.
create or replace function public._pick_barber_multi(
  p_service_ids uuid[], p_starts_at timestamptz, p_barber_id uuid,
  p_ignore_appointment uuid, p_prefer_barber uuid)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_tz text;
  v_day date;
  v_barber uuid;
begin
  select sa.timezone into v_tz
  from public.services s join public.salons sa on sa.id = s.salon_id
  where s.id = p_service_ids[1];
  if v_tz is null then return null; end if;
  v_day := (p_starts_at at time zone v_tz)::date;

  select sl.barber_id into v_barber
  from public._available_slots_multi(p_service_ids, v_day, p_barber_id, p_ignore_appointment) sl
  where sl.starts_at = p_starts_at
  order by
    coalesce(sl.barber_id = p_prefer_barber, false) desc,
    (select count(*) from public.appointments a
      where a.barber_id = sl.barber_id and a.status not in ('cancelled', 'no_show')
        and a.starts_at >= (v_day::timestamp at time zone v_tz)
        and a.starts_at <  ((v_day + 1)::timestamp at time zone v_tz)),
    random()
  limit 1;
  return v_barber;
end;
$$;
revoke execute on function public._pick_barber_multi(uuid[], timestamptz, uuid, uuid, uuid) from public, anon, authenticated;
