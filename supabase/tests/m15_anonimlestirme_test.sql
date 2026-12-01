-- Migration 15: 2 yıldan eski randevu anonimleşir, yenisi kalmaz. SQL Editor'da çalıştır.
-- Sonuç hata mesajında: beklenen "TEST n=1 eski=NULL/NULL/true yeni=Yeni Musteri/false anon_exec=f"
-- (n, gerçekten eski kayıt varsa daha büyük olabilir). raise exception her şeyi geri alır, veri kalmaz.
do $$
declare v_eski uuid; v_yeni uuid; n int; ad_eski text; ad_yeni text; anon_ok boolean;
begin
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, status, source, customer_name, customer_phone)
  select salon_id, barber_id, service_id, now() - interval '2 years 1 day', now() - interval '2 years 1 day' + interval '30 minutes', 'completed', 'online', 'Eski Musteri', '+905321112299'
  from public.appointments limit 1 returning id into v_eski;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, status, source, customer_name, customer_phone)
  select salon_id, barber_id, service_id, now() - interval '700 days', now() - interval '700 days' + interval '30 minutes', 'completed', 'online', 'Yeni Musteri', '+905321112298'
  from public.appointments limit 1 returning id into v_yeni;
  n := public.anonymize_old_appointments();
  select coalesce(customer_name,'NULL') || '/' || coalesce(customer_phone,'NULL') || '/' || (anonymized_at is not null) into ad_eski from public.appointments where id = v_eski;
  select coalesce(customer_name,'NULL') || '/' || (anonymized_at is not null) into ad_yeni from public.appointments where id = v_yeni;
  anon_ok := has_function_privilege('anon','public.anonymize_old_appointments()','execute');
  raise exception 'TEST n=% eski=% yeni=% anon_exec=%', n, ad_eski, ad_yeni, anon_ok;
end $$;
