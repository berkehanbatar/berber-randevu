-- Faz 2: randevu yazan/okuyan RPC'ler artık yalnız sunucudan (service_role) çağrılır.
-- Böylece Turnstile doğrulaması atlanarak doğrudan anon anahtarla toplu randevu
-- açılamaz. available_slots salt okunur olduğu için anon'a açık kalır.

revoke execute on function public.book_appointment(uuid, uuid, timestamptz, text, text, text, text, text)
  from public, anon, authenticated;
revoke execute on function public.get_appointment_by_token(text)
  from public, anon, authenticated;
revoke execute on function public.cancel_appointment_by_token(text)
  from public, anon, authenticated;
revoke execute on function public.reschedule_appointment_by_token(text, timestamptz, uuid)
  from public, anon, authenticated;

grant execute on function public.book_appointment(uuid, uuid, timestamptz, text, text, text, text, text)
  to service_role;
grant execute on function public.get_appointment_by_token(text) to service_role;
grant execute on function public.cancel_appointment_by_token(text) to service_role;
grant execute on function public.reschedule_appointment_by_token(text, timestamptz, uuid) to service_role;

-- Onay e-postası için salon adresi/telefonu ve berber adı da gerekir; get_appointment_by_token
-- bunları döndürmüyordu. Dönüş tipi değiştiği için önce düşürülür.
drop function public.get_appointment_by_token(text);
create function public.get_appointment_by_token(p_token text)
returns table (appointment_id uuid, salon_name text, salon_slug text, salon_address text,
               salon_phone text, salon_timezone text, service_id uuid, service_name text,
               barber_name text, starts_at timestamptz, ends_at timestamptz,
               status public.appointment_status, customer_name text, customer_email text,
               changeable boolean)
language sql stable security definer set search_path = ''
as $$
  select a.id, sa.name, sa.slug, sa.address, sa.phone, sa.timezone, sv.id, sv.name, b.name,
         a.starts_at, a.ends_at, a.status, a.customer_name, a.customer_email,
         (a.status = 'confirmed' and a.starts_at > now())
  from public.appointments a
  join public.salons sa  on sa.id = a.salon_id
  join public.services sv on sv.id = a.service_id
  join public.barbers b  on b.id = a.barber_id
  where p_token ~ '^[0-9a-f]{64}$'
    and a.manage_token_hash = sha256(convert_to(p_token, 'UTF8'));
$$;
revoke execute on function public.get_appointment_by_token(text) from public, anon, authenticated;
grant execute on function public.get_appointment_by_token(text) to service_role;
