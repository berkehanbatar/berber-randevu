-- Migration 28: üyelik ek süresi 7 günden 3 güne (Berke 2026-12-02).
-- Ek süre paid_until+1 .. paid_until+3; kapanış paid_until+4 günü 00:05 İstanbul (cron m27).
-- Yalnız membership_sweep değişir; imza aynı, yetkiler create or replace ile korunur.

create or replace function public.membership_sweep()
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare n int;
begin
  update public.salons
  set active = false, lapsed = true
  where active and not lapsed
    and paid_until + 3 < (now() at time zone 'Europe/Istanbul')::date;
  get diagnostics n = row_count;
  return n;
end;
$$;
