-- Migration 14 denetim ekleri: service_role yetkisi açıkça yazılır; temizlik sorgusu için index.
grant select, insert, update, delete on public.login_attempts to service_role;
create index if not exists login_attempts_window_idx on public.login_attempts (window_start);
