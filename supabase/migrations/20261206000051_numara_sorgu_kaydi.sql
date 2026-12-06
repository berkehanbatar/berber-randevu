-- Migration 51: yöneticinin numara geçmişi sorgusu kayıt altına alınır (KVKK denetimi, 2026-12-06).
--
-- admin_phone_history (m49) bir telefonun bütün salonlardaki randevularını gösterir; bu, kişisel
-- veriye erişimdir. Her sorgu admin_lookup_log'a yazılır: kim, ne zaman, kaç kayıt döndü.
-- Numaranın kendisi değil, Vault anahtarıyla HMAC özeti saklanır (blocked_phones ile aynı yöntem;
-- yasaklı bir numaranın sorgularını eşleştirmeye yeter, numarayı geri vermez).
-- Saklama: 2 yıl (yönetici erişim kayıtlarıyla aynı); süresi dolan satır her gece silinir.
-- Tabloya doğrudan erişim yok; yalnız security definer fonksiyon yazar.
create table if not exists public.admin_lookup_log (
  id          bigint generated always as identity primary key,
  admin_id    uuid not null references auth.users (id) on delete restrict,
  phone_hash  bytea not null,
  found       int not null,
  at          timestamptz not null default now()
);
create index if not exists admin_lookup_log_at_idx on public.admin_lookup_log (at);
alter table public.admin_lookup_log enable row level security;
revoke all on public.admin_lookup_log from public, anon, authenticated;

create or replace function public.admin_phone_history(p_phone text)
returns table (salon text, starts_at timestamptz, source text, status text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_phone text := public._normalize_tr_phone(p_phone);
  v_n     int;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  if v_phone is null then raise exception 'INVALID_PHONE' using errcode = 'P0001'; end if;
  return query
    select s.name, a.starts_at, a.source::text, a.status::text
    from public.appointments a join public.salons s on s.id = a.salon_id
    where a.customer_phone = v_phone
    order by a.starts_at desc
    limit 10;
  get diagnostics v_n = row_count;
  insert into public.admin_lookup_log (admin_id, phone_hash, found)
    values ((select auth.uid()), public._phone_hash(v_phone), v_n);
end;
$$;
revoke all on function public.admin_phone_history(text) from public, anon, authenticated, service_role;
grant execute on function public.admin_phone_history(text) to authenticated;

select cron.unschedule('yonetici-sorgu-temizle')
  where exists (select 1 from cron.job where jobname = 'yonetici-sorgu-temizle');
select cron.schedule('yonetici-sorgu-temizle', '52 3 * * *',
  $$delete from public.admin_lookup_log where at < now() - interval '2 years'$$);
