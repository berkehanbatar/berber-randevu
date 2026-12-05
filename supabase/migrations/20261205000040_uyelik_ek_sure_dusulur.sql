-- Migration 40: kapanmış (lapsed) salonun yenilemesinde kullanılan ek süre düşülür (Berke, 2026-12-05).
--
-- Önce: ek süre içinde (paid_until+1 .. +3) ödeme zaten paid_until'den uzuyordu (gecikilen günler düşer).
-- Ama ek süre bitip salon kapandıktan sonra ödeme bugünden tam süre başlatıyordu: sahip 3 gün ek
-- süreyi bedava kullanıp kapanmayı bekleyerek her dönem 3 gün kazanabiliyordu.
-- Şimdi: kapanmış salonda yeni dönem bugün-1-3'ten başlar (ek sürede çalışan 3 gün düşülür).
-- Kapalı kalınan günler düşülmez (o günlerde salon kullanılamıyordu).
-- Kapanış yalnız ek süre bitince olur (membership_sweep, m28), yani lapsed salon 3 günü mutlaka kullanmıştır.
-- Ek süre m28'deki membership_sweep ile aynı sabittir (3); biri değişirse diğeri de değişmeli.

create or replace function public.admin_record_payment(
  p_salon_id uuid, p_months int, p_amount numeric default null, p_note text default null)
returns date
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Istanbul')::date;
  v_grace constant int := 3;
  v_salon public.salons;
  v_from  date;
  v_to    date;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  if p_months is null or p_months not between 1 and 12 then raise exception 'BAD_MONTHS'; end if;
  if p_amount is not null and p_amount < 0 then raise exception 'BAD_AMOUNT'; end if;

  select * into v_salon from public.salons where id = p_salon_id for update;
  if not found then raise exception 'NO_SALON'; end if;

  -- greatest: lapsed bayrağı elle konmuş ve paid_until daha ilerideyse oradan uzar (gün kaybettirmez).
  v_from := case when v_salon.lapsed then greatest(v_salon.paid_until, v_today - 1 - v_grace)
                 else v_salon.paid_until end;
  v_to   := (v_from + make_interval(months => p_months))::date;

  insert into public.membership_payments (salon_id, months, amount, note, period_from, period_to, created_by)
  values (p_salon_id, p_months, p_amount, nullif(btrim(p_note), ''), v_from, v_to, (select auth.uid()));

  update public.salons
  set paid_until = v_to,
      active = case when lapsed then true else active end,
      lapsed = false
  where id = p_salon_id;
  return v_to;
end;
$$;
revoke execute on function public.admin_record_payment(uuid, int, numeric, text) from public, anon;
grant execute on function public.admin_record_payment(uuid, int, numeric, text) to authenticated;
