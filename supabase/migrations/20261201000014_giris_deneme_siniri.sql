-- Panel girişine deneme sınırı: aynı e-postayla 15 dakika içinde 5 hatalı denemede hesap
-- 15 dakika kilitlenir (kilitliyken doğru şifre de reddedilir). E-posta saklanmaz, yalnız
-- SHA-256 özeti tutulur; 1 günden eski satırlar her kayıtta silinir.
-- Yalnız sunucu (service_role) çağırır.

create table public.login_attempts (
  email_hash   text primary key check (email_hash ~ '^[0-9a-f]{64}$'),
  failures     int not null default 0 check (failures >= 0),
  window_start timestamptz not null default now(),
  locked_until timestamptz
);
alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from anon, authenticated;

create function public.login_lock_seconds(p_email text)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    greatest(0, ceil(extract(epoch from (l.locked_until - now()))))::int, 0)
  from (select 1) x
  left join public.login_attempts l
    on l.email_hash = encode(sha256(convert_to(lower(btrim(p_email)), 'UTF8')), 'hex');
$$;

create function public.login_record(p_email text, p_success boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text := encode(sha256(convert_to(lower(btrim(p_email)), 'UTF8')), 'hex');
begin
  delete from public.login_attempts
   where window_start < now() - interval '1 day'
     and (locked_until is null or locked_until < now());

  if p_success then
    delete from public.login_attempts where email_hash = v_hash;
    return;
  end if;

  insert into public.login_attempts as l (email_hash, failures, window_start)
  values (v_hash, 1, now())
  on conflict (email_hash) do update
    set failures = case when l.window_start < now() - interval '15 minutes' then 1 else l.failures + 1 end,
        window_start = case when l.window_start < now() - interval '15 minutes' then now() else l.window_start end;

  update public.login_attempts
     set locked_until = now() + interval '15 minutes', failures = 0, window_start = now()
   where email_hash = v_hash and failures >= 5;
end;
$$;

revoke execute on function public.login_lock_seconds(text) from public, anon, authenticated;
revoke execute on function public.login_record(text, boolean) from public, anon, authenticated;
grant execute on function public.login_lock_seconds(text) to service_role;
grant execute on function public.login_record(text, boolean) to service_role;
