-- Migration 6 denetimi (db-guvenlik) düzeltmeleri.

-- "Her hizmet 30 dk" kuralı veritabanında da geçerli olsun: salon sahibi PostgREST'ten
-- süreyi doğrudan değiştiremesin (çok hizmetli slot hesabı ilk hizmetin süresini kullanır).
alter table public.services add constraint services_sure_30 check (duration_minutes = 30);

-- Fiyat artık berber başına; eski salon fiyatı müşteriye yanıltıcı görünmesin.
revoke select (price) on public.services from anon;

-- appointment_services.service_id yabancı anahtarı için indeks.
create index if not exists appointment_services_service_idx on public.appointment_services (service_id);

-- Not: reschedule_appointment_by_token(p_new_barber_id) parametresi geriye uyumluluk için
-- duruyor ve yok sayılır; müşteri saat değiştirirken aynı berberde kalır.
