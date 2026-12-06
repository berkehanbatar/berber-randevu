-- Migration 53: Yönetici salon listesi kalıcı silinmiş salonları göstermez.
-- Satır veritabanında kalır (anonim iz, dosya temizliği deleted_at'e bakar); yalnız listeden çıkar.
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
    where s.deleted_at is null
    order by s.paid_until, s.name;
end;
$$;
revoke execute on function public.admin_salons() from public, anon;
grant execute on function public.admin_salons() to authenticated;

notify pgrst, 'reload schema';
