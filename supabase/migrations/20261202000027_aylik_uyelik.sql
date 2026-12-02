-- Migration 27: salonlara aylık üyelik (Berke 2026-12-02).
-- Kararlar: tahsilat elle (EFT/nakit; yönetici /yonetim'de "ödeme kaydet" der), tek paket,
-- deneme süresi yok, fiyat salon panelinde gösterilmez (tutar yalnız yönetici kaydında, isteğe bağlı).
-- Süre dolunca 7 gün ek süre (her şey çalışır, panelde uyarı), sonra salon kapanır:
-- listede görünmez, yeni randevu alınamaz, panel kapanır; sahip yalnız yaklaşan randevularını
-- salt-okunur görür (panel_lapsed_upcoming) ki verilmiş randevuları karşılayabilsin.
--
-- Kapatma yöntemi: günlük pg_cron (membership_sweep) süresi + 7 gün geçen salonu
-- active=false, lapsed=true yapar. Böylece m26'nın "pasif salon" kapanışı olduğu gibi kullanılır
-- (owns_salon, is_my_barber, herkese açık politikalar, slot/book RPC'leri hepsi s.active'e bakar).
-- lapsed, üyelik kapanışını yöneticinin elle pasife almasından ayırır: ödeme kaydı yalnız
-- lapsed salonu yeniden açar, elle kapatılmış salona dokunmaz.
--
-- paid_until: ödenmiş son gün (İstanbul takvim günü). Ek süre paid_until+1 .. paid_until+7,
-- kapanış paid_until+8'de (cron 00:05 İstanbul). Mevcut salonlar bugün+30 ile başlar (Berke).

alter table public.salons
  add column paid_until date,
  add column lapsed boolean not null default false;

update public.salons
set paid_until = (now() at time zone 'Europe/Istanbul')::date + 30
where paid_until is null;

alter table public.salons alter column paid_until set not null;
-- Yeni salon: deneme yok; yönetici ilk ödemeyi girer. Varsayılan bugün = 7 günlük ek süreyle başlar.
alter table public.salons alter column paid_until set default ((now() at time zone 'Europe/Istanbul')::date);

-- Ödeme geçmişi. RLS açık, politika YOK: yalnız security definer RPC'ler (yönetici) erişir.
create table public.membership_payments (
  id           uuid primary key default gen_random_uuid(),
  salon_id     uuid not null references public.salons (id),
  months       int  not null check (months between 1 and 12),
  amount       numeric(10, 2) check (amount >= 0),
  note         text check (char_length(note) <= 200),
  period_from  date not null,
  period_to    date not null check (period_to > period_from),
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index membership_payments_salon_idx on public.membership_payments (salon_id, created_at desc);
alter table public.membership_payments enable row level security;
revoke all on public.membership_payments from public, anon, authenticated;

-- Yönetici mi? (profiles.role = 'admin'; rol uygulamadan değiştirilemez, m1.)
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Günlük kapanış. İdempotent.
create or replace function public.membership_sweep()
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare n int;
begin
  update public.salons
  set active = false, lapsed = true
  where active and not lapsed
    and paid_until + 7 < (now() at time zone 'Europe/Istanbul')::date;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.membership_sweep() from public, anon, authenticated;
-- cron postgres olarak çalışır; service_role testler ve elle tetikleme için (m16 kalıbı: açıkça yazılır).
grant execute on function public.membership_sweep() to service_role;
grant select, insert, update, delete on public.membership_payments to service_role;

-- Yönetici: salon listesi + üyelik durumu.
create or replace function public.admin_salons()
returns table (id uuid, name text, slug text, city text, active boolean, lapsed boolean,
               paid_until date, last_payment_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  return query
    select s.id, s.name, s.slug, s.city, s.active, s.lapsed, s.paid_until,
           (select max(m.created_at) from public.membership_payments m where m.salon_id = s.id)
    from public.salons s
    order by s.paid_until, s.name;
end;
$$;
revoke execute on function public.admin_salons() from public, anon;
grant execute on function public.admin_salons() to authenticated;

-- Yönetici: ödeme kaydet. Süre paid_until'den uzar (ek süredeki gecikme bedava gün vermez);
-- kapanmış (lapsed) salonda bugünden başlar ve salon yeniden açılır.
create or replace function public.admin_record_payment(
  p_salon_id uuid, p_months int, p_amount numeric default null, p_note text default null)
returns date
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Istanbul')::date;
  v_salon public.salons;
  v_from  date;
  v_to    date;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  if p_months is null or p_months not between 1 and 12 then raise exception 'BAD_MONTHS'; end if;
  if p_amount is not null and p_amount < 0 then raise exception 'BAD_AMOUNT'; end if;

  select * into v_salon from public.salons where id = p_salon_id for update;
  if not found then raise exception 'NO_SALON'; end if;

  v_from := case when v_salon.lapsed then v_today - 1 else v_salon.paid_until end;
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

-- Yönetici: bir salonun ödeme geçmişi.
create or replace function public.admin_payments(p_salon_id uuid)
returns table (id uuid, months int, amount numeric, note text, period_from date, period_to date, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  return query
    select m.id, m.months, m.amount, m.note, m.period_from, m.period_to, m.created_at
    from public.membership_payments m
    where m.salon_id = p_salon_id
    order by m.created_at desc
    limit 50;
end;
$$;
revoke execute on function public.admin_payments(uuid) from public, anon;
grant execute on function public.admin_payments(uuid) to authenticated;

-- Panel: oturumdakinin salonunun üyelik durumu (sahip ya da berber; salon pasif olsa da döner,
-- panel bununla "üyelik doldu" ile "elle pasif" ayrımını yapar). Fiyat yok.
create or replace function public.panel_membership()
returns table (paid_until date, lapsed boolean, days_left int)
language sql stable security definer set search_path = ''
as $$
  select s.paid_until, s.lapsed,
         (s.paid_until - (now() at time zone 'Europe/Istanbul')::date)::int
  from public.salons s
  where s.owner_id = (select auth.uid())
     or s.id = (select b.salon_id from public.barbers b where b.user_id = (select auth.uid()) limit 1)
  order by (s.owner_id = (select auth.uid())) desc, s.created_at
  limit 1;
$$;
revoke execute on function public.panel_membership() from public, anon;
grant execute on function public.panel_membership() to authenticated;

-- Üyeliği dolmuş salonun SAHİBİ: yaklaşan (iptal edilmemiş) randevular, salt-okunur.
-- Yalnız lapsed salonda çalışır; aktif salonda normal panel kullanılır.
create or replace function public.panel_lapsed_upcoming()
returns table (starts_at timestamptz, barber_name text, service_name text,
               customer_name text, customer_phone text)
language sql stable security definer set search_path = ''
as $$
  select a.starts_at, b.name, sv.name, a.customer_name, a.customer_phone
  from public.salons s
  join public.appointments a on a.salon_id = s.id
  join public.barbers b on b.id = a.barber_id
  join public.services sv on sv.id = a.service_id
  where s.owner_id = (select auth.uid()) and s.lapsed and not s.active
    and a.status = 'confirmed' and a.starts_at >= now() and a.anonymized_at is null
  order by a.starts_at
  limit 200;
$$;
revoke execute on function public.panel_lapsed_upcoming() from public, anon;
grant execute on function public.panel_lapsed_upcoming() to authenticated;

-- 21:05 UTC = 00:05 İstanbul. İdempotent (m15 kalıbı).
create extension if not exists pg_cron;
select cron.schedule('uyelik-kapat', '5 21 * * *', $$select public.membership_sweep()$$);
