-- Saklama süresi: randevu tarihinden 2 yıl sonra müşteri kişisel verileri silinir
-- (ad, telefon, e-posta, yönetim jetonu özeti); randevunun kendisi istatistik için kalır.
-- Her gece 03:17'de (UTC) pg_cron çalıştırır. Aydınlatma metni: "en çok 2 yıl".

create index if not exists appointments_anonimlestirme_idx
  on public.appointments (starts_at) where anonymized_at is null;

create or replace function public.anonymize_old_appointments()
returns int
language sql
security definer
set search_path = ''
as $$
  with g as (
    update public.appointments
       set customer_name = null,
           customer_phone = null,
           customer_email = null,
           manage_token_hash = null,
           anonymized_at = now()
     where anonymized_at is null
       and starts_at < now() - interval '2 years'
    returning 1
  )
  select count(*)::int from g;
$$;

revoke execute on function public.anonymize_old_appointments() from public, anon, authenticated;
grant execute on function public.anonymize_old_appointments() to service_role;

create extension if not exists pg_cron;

-- Aynı adla tekrar çalıştırılırsa iş güncellenir (cron.schedule adı benzersiz tutar).
select cron.schedule(
  'randevu-anonimlestir',
  '17 3 * * *',
  $$select public.anonymize_old_appointments()$$
);
