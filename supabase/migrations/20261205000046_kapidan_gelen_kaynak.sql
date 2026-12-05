-- Migration 46: randevu kaynağına "walk_in" (kapıdan gelen, randevusuz müşteri). Ayrı dosya:
-- yeni enum değeri, eklendiği işlem bitmeden kullanılamaz; kullanan fonksiyonlar migration 47'de.
alter type public.appointment_source add value if not exists 'walk_in';
