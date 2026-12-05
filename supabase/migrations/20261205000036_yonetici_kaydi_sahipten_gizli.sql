-- Yönetici destek erişimi kaydı artık salon sahibine gösterilmez (Berke, 2026-12-05).
-- Kayıt (admin_access, admin_access_log) aynen tutulur ve 2 yıl saklanır; yalnız sahibin okuduğu
-- RPC kaldırılır. Aydınlatma metni: "her erişim ve yapılan değişiklik kayıt altına alınır".
drop function if exists public.panel_admin_accesses();
