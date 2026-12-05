-- Migration 42: numara yasaklanınca ileri tarihli randevuları da iptal edilir (Berke, 2026-12-05).
--
-- Salonun telefonla girdikleri dahil o numaranın tüm onaylı ileri tarihli randevuları iptal olur
-- (cancelled_by = 'platform'). Geçmiş randevulara dokunulmaz. İptal edilen randevu kimlikleri döner;
-- uygulama her biri için salon personeline "iptal" bildirimi gönderir. Müşteri randevu bağlantısında
-- randevuyu "iptal edildi" görür. Yasak kaldırılsa da iptaller geri alınmaz.

alter table public.appointments drop constraint appointments_cancelled_by_check;
alter table public.appointments add constraint appointments_cancelled_by_check
  check (cancelled_by in ('customer', 'salon', 'platform'));

-- Dönüş tipi değiştiği için yeniden oluşturulur (eski: returns void).
drop function public.admin_block_phone(text, text);
create function public.admin_block_phone(p_phone text, p_reason text)
returns table (appointment_id uuid)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_phone  text := public._normalize_tr_phone(p_phone);
  v_reason text := btrim(p_reason);
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  if v_phone is null then raise exception 'INVALID_PHONE' using errcode = 'P0001'; end if;
  -- 7+ ardışık rakam: gerekçeye telefon numarası yazılmasın.
  if v_reason is null or char_length(v_reason) not between 10 and 300 or v_reason ~ '[0-9]{7,}' then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  -- Yeniden yasaklamada süre baştan başlar.
  insert into public.blocked_phones (phone_hash, last2, reason, created_by)
  values (public._phone_hash(v_phone), right(v_phone, 2), v_reason, (select auth.uid()))
  on conflict (phone_hash) do update
    set reason = excluded.reason, created_by = excluded.created_by,
        created_at = now(), expires_at = now() + interval '2 years';

  return query
    with iptal as (
      update public.appointments a
         set status = 'cancelled', cancelled_at = now(), cancelled_by = 'platform'
       where a.customer_phone = v_phone and a.status = 'confirmed' and a.starts_at > now()
      returning a.id
    )
    select iptal.id from iptal;
end;
$$;

revoke all on function public.admin_block_phone(text, text) from public, anon;
grant execute on function public.admin_block_phone(text, text) to authenticated;
