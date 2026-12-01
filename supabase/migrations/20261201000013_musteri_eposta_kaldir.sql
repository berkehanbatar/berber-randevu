-- Müşteriden artık e-posta alınmıyor (yalnız ad soyad + telefon). Kayıtlı müşteri e-postaları
-- silinir. Sütun ve RPC parametresi geriye dönük uyum için kalır; uygulama hep NULL gönderir.
-- Not: e-postası NULL olan randevuda panel değişikliği yönetim jetonunu yenilemez, böylece
-- müşterinin cihazındaki bağlantı geçerli kalır.
update public.appointments
   set customer_email = null
 where customer_email is not null;
