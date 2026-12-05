-- Migration 47: "Kapıdan geldi" (denetim D17). Randevusuz gelen müşteri panelden kaydedilebilir;
-- böylece kesim sayacı gerçek işi sayar. Önceden geçmiş/şimdiki saate ekleme PAST_TIME veriyordu.
--
-- panel_walk_in: şimdiki dakikadan başlayan, hizmet süresi kadar, doğrudan "completed" (geldi)
-- kayıt. Kaynak 'walk_in'. Ad ve telefon ALINMAZ: kayıt yalnız sayım içindir, kişisel veri yok,
-- bu yüzden rıza kaydı da yok. Berberin o an süren ya da birazdan başlayan bir randevusu varsa
-- çakışma kısıtı engeller (WALK_IN_BUSY): gelmeyen müşterinin randevusu önce iptal edilir.
-- Kayıt çalışma saati dışında da yapılabilir (berber saati kapattıktan sonra kesebilir).
-- Yanlış kayıt: başladıktan sonra "gelmedi" işaretlenir (sayaçtan düşer).
--
-- Gelmeyen müşterinin yerine kapıdan gelen: randevu başladıysa "gelmedi" artık bitişi beklemeden
-- işaretlenir ("geldi" eskisi gibi bitişten sonra: puan hakkı doğurur). "Gelmedi" kaydı berberi
-- meşgul saymaz: çakışma kısıtı no_show'u da dışarıda bırakır. Böylece aynı dilime kapıdan gelen
-- yazılabilir. Sonradan o randevu "geldi"ye çevrilmek istenirse ve dilim doluysa ATTENDANCE_CONFLICT.
--
-- Aylık sıralama: kapıdan gelen kayıt işaretleme oranına ve "aynı dakikada yığılma" süzgecine
-- girmez (yalnız salonun kendi beyanı; oranı şişirmesin). Puanlar zaten yalnız online randevudan.

-- Kapıdan gelen kaydında müşteri bilgisi yoktur (m5 kısıtına walk_in istisnası).
alter table public.appointments drop constraint appointments_customer_required;
alter table public.appointments add constraint appointments_customer_required check (
  anonymized_at is not null
  or source = 'walk_in'
  or (customer_name is not null and (customer_phone is not null or source = 'phone'))
);

create or replace function public.panel_walk_in(p_service_ids uuid[], p_barber_id uuid)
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
  select s.salon_id, s.duration_minutes into v_svc
  from public.services s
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
revoke all on function public.panel_walk_in(uuid[], uuid) from public, anon, authenticated, service_role;
grant execute on function public.panel_walk_in(uuid[], uuid) to authenticated;

-- ------------------------------------------------------------------ çakışma kısıtı
alter table public.appointments drop constraint appointments_no_overlap;
alter table public.appointments add constraint appointments_no_overlap exclude using gist (
  barber_id with =,
  tstzrange(starts_at, ends_at, '[)') with &&
) where (status not in ('cancelled', 'no_show'));

-- ------------------------------------------------------------------ panel_mark_attendance (m20'den)
create or replace function public.panel_mark_attendance(p_appointment_id uuid, p_attended boolean)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_appt record;
  v_new  public.appointment_status;
begin
  if p_appointment_id is null or p_attended is null then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  select a.id, a.status, a.starts_at, a.ends_at into v_appt
  from public.appointments a
  where a.id = p_appointment_id
    and (public.owns_salon(a.salon_id) or public.is_my_barber(a.barber_id))
  for update of a;
  if not found or v_appt.status not in ('confirmed', 'completed', 'no_show') then
    raise exception 'NOT_CHANGEABLE' using errcode = 'P0001';
  end if;
  -- "geldi" bitişten sonra; "gelmedi" başlangıçtan sonra (yerine kapıdan gelen yazılabilsin).
  if (p_attended and v_appt.ends_at > now()) or (not p_attended and v_appt.starts_at > now()) then
    raise exception 'NOT_STARTED' using errcode = 'P0001';
  end if;
  if v_appt.ends_at <= now() - interval '7 days' then
    raise exception 'TOO_OLD' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.appointment_ratings r where r.appointment_id = v_appt.id) then
    raise exception 'RATED_LOCKED' using errcode = 'P0001';
  end if;

  v_new := case when p_attended then 'completed'::public.appointment_status
                else 'no_show'::public.appointment_status end;
  if v_new = v_appt.status then
    return v_new::text;
  end if;

  begin
    update public.appointments a
       set status = v_new,
           attendance_marked_at = coalesce(a.attendance_marked_at, now()),
           attendance_marked_by = (select auth.uid())
     where a.id = v_appt.id;
  exception when exclusion_violation then
    -- no_show -> completed: dilime bu arada başka kayıt (kapıdan gelen) yazılmış.
    raise exception 'ATTENDANCE_CONFLICT' using errcode = 'P0001';
  end;

  return v_new::text;
end;
$$;
revoke all on function public.panel_mark_attendance(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.panel_mark_attendance(uuid, boolean) to authenticated;

-- ------------------------------------------------------------------ aylık sıralama (m22'den)
create or replace function public.snapshot_monthly_ranking(p_ay date default null)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_simdi_ay date := date_trunc('month', now() at time zone 'Europe/Istanbul')::date;
  v_ay   date := coalesce(date_trunc('month', p_ay::timestamp)::date,
                          (v_simdi_ay - interval '1 month')::date);
  v_bas  timestamptz := v_ay::timestamp at time zone 'Europe/Istanbul';
  v_son  timestamptz := (v_ay + interval '1 month') at time zone 'Europe/Istanbul';
  v_mbas timestamptz := (v_ay - interval '5 months') at time zone 'Europe/Istanbul';
  v_m    numeric;
  v_ids  uuid[];
begin
  if v_ay >= v_simdi_ay then
    raise exception 'MONTH_NOT_FINISHED' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('snapshot_monthly_ranking'), (v_ay - date '2000-01-01'));

  -- m: sıralanan ay dahil son 6 takvim ayının platform geneli ortalaması (aynı süzgeçler)
  select avg(x.stars) into v_m from public._sayilan_puanlar(v_mbas, v_son) x;
  v_m := coalesce(v_m, 4.0);

  with p as (
    select x.salon_id, count(*)::int as n, avg(x.stars) as ort, sum(x.stars) as toplam,
           min(x.puan_at) as ilk
    from public._sayilan_puanlar(v_bas, v_son) x
    group by x.salon_id
  ),
  ra as (   -- ay içinde bitmiş (son 7 gün hariç), iptal edilmemiş randevular ve işaretlenenler
    select a.salon_id, count(*)::int as toplam,
           count(*) filter (where a.status in ('completed', 'no_show'))::int as isaretli
    from public.appointments a
    where a.ends_at >= v_bas and a.ends_at < v_son - interval '7 days'
      and a.status <> 'cancelled'
      and a.source <> 'walk_in'
    group by a.salon_id
  ),
  sp as (   -- aynı dakikaya >= 10 "geldi" yığılması
    select distinct y.salon_id
    from (select a.salon_id
          from public.appointments a
          where a.status = 'completed'
            and a.source <> 'walk_in'
            and a.attendance_marked_at >= v_bas and a.attendance_marked_at < v_son
          group by a.salon_id, date_trunc('minute', a.attendance_marked_at)
          having count(*) >= 10) y
  ),
  h as (
    select s.id as salon_id, s.city, s.active,
           coalesce(p.n, 0) as n, p.ort, p.ilk,
           (10 * v_m + coalesce(p.toplam, 0)) / (10 + coalesce(p.n, 0)) as bayes,
           case when ra.toplam > 0 then ra.isaretli::numeric / ra.toplam end as oran,
           (sp.salon_id is not null) as supheli
    from public.salons s
    left join p  on p.salon_id = s.id
    left join ra on ra.salon_id = s.id
    left join sp on sp.salon_id = s.id
    where p.salon_id is not null or ra.salon_id is not null
  ),
  u as (
    select h.*, (h.active and h.n >= 5 and coalesce(h.oran, 0) >= 0.5) as uygun from h
  ),
  r as (
    select u.*,
           case when u.uygun then row_number() over (
             partition by u.uygun
             order by u.bayes desc, u.n desc, u.ort desc, u.ilk asc, u.salon_id asc) end as sg,
           case when u.uygun then row_number() over (
             partition by u.uygun, u.city
             order by u.bayes desc, u.n desc, u.ort desc, u.ilk asc, u.salon_id asc) end as si
    from u
  ),
  yaz as (
    insert into public.salon_monthly_rank as t
      (ay, salon_id, city, n_tekil, ortalama, bayes, sira_il, sira_genel, isaret_orani,
       uygun, supheli, olusturma)
    select v_ay, r.salon_id, r.city, r.n, round(r.ort, 3), round(r.bayes, 4),
           r.si::smallint, r.sg::smallint, round(r.oran, 3), r.uygun, r.supheli, now()
    from r
    on conflict (ay, salon_id) do update
      set city = excluded.city, n_tekil = excluded.n_tekil, ortalama = excluded.ortalama,
          bayes = excluded.bayes, sira_il = excluded.sira_il, sira_genel = excluded.sira_genel,
          isaret_orani = excluded.isaret_orani, uygun = excluded.uygun,
          supheli = excluded.supheli, olusturma = excluded.olusturma
    returning t.salon_id
  )
  select coalesce(array_agg(yaz.salon_id), '{}') into v_ids from yaz;

  delete from public.salon_monthly_rank t
   where t.ay = v_ay and not (t.salon_id = any (v_ids));

  return coalesce(array_length(v_ids, 1), 0);
end;
$$;
revoke all on function public.snapshot_monthly_ranking(date) from public, anon, authenticated;
grant execute on function public.snapshot_monthly_ranking(date) to service_role;
