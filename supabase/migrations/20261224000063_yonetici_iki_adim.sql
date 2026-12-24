-- Migration 63: yönetici için 2 adımlı doğrulama (TOTP, Supabase Auth MFA).
-- Doğrulanmış kod uygulaması olan yönetici, oturumunda kodu girmeden (aal2) yönetici sayılmaz.
-- Bütün admin_* işlemleri ve destek erişimi (_admin_open_access) is_admin'den geçtiği için tek yer yeter.
-- Kod uygulaması kurulmamışsa hiçbir şey değişmez.
-- Telefon kaybolursa (SQL Editor): delete from auth.mfa_factors where user_id = '<yönetici kimliği>';
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'
  ) and (
    coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified'
    )
  );
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
