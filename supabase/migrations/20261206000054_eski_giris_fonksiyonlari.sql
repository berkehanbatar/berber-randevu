-- Migration 54: eski giriş kilidi fonksiyonları kaldırılır (m14). Yerlerine m50'deki
-- login_begin/login_finish (e-posta + IP) geçti; uygulama kodu eskileri artık çağırmıyor.
-- login_attempts tablosu yeni fonksiyonlarca kullanılmaya devam eder, dokunulmaz.
drop function if exists public.login_lock_seconds(text);
drop function if exists public.login_record(text, boolean);

notify pgrst, 'reload schema';
