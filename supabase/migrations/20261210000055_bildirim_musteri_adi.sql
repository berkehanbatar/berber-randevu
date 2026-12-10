-- Migration 55: panel bildiriminde müşterinin adı soyadı (Berke isteği, 2026-12-10).
-- push_recipients artık müşteri adını ve aboneliğin rıza sürümünü döndürür. Ad yalnız rıza sürümü
-- güncel olan aboneliğe gönderilir (karar uygulamada: src/lib/bildirim-icerik.ts); eski sürüme rıza
-- vermiş cihaz yeniden onay verene kadar adsız bildirim alır.
-- Alıcı kuralı değişmedi: sahip her zaman; berber yalnız kendi randevusu ve hesabı aktifse. İkisi de
-- bu randevuyu panelde ad soyadıyla zaten görüyor; telefon yine dönmez.

drop function if exists public.push_recipients(uuid);
create function public.push_recipients(p_appointment_id uuid)
returns table (endpoint text, p256dh text, auth text, starts_at timestamptz, timezone text,
               barber_name text, service_name text, customer_name text, consent_version text)
language sql stable security definer set search_path = ''
as $$
  select p.endpoint, p.p256dh, p.auth, a.starts_at, s.timezone, b.name,
         (select string_agg(aps.name, ', ' order by aps.name)
            from public.appointment_services aps where aps.appointment_id = a.id),
         -- Ad yalnız müşteri bu değişikliği anlatan aydınlatma sürümüyle (ya da sonrasıyla) randevu
         -- aldıysa; önceki metinle alınmış randevularda ad bildirime girmez. Sürümler tarih biçimli
         -- ('aydinlatma-YYYY-MM-DD[harf]'), metin karşılaştırması sırayı korur.
         case when exists (select 1 from public.consents c
                            where c.appointment_id = a.id
                              and c.notice_version like 'aydinlatma-%'
                              and c.notice_version >= 'aydinlatma-2026-12-10')
              then a.customer_name end,
         p.consent_version
    from public.appointments a
    join public.salons s on s.id = a.salon_id
    join public.barbers b on b.id = a.barber_id
    join public.push_subscriptions p on p.salon_id = s.id
   where a.id = p_appointment_id
     and (p.user_id = s.owner_id or (b.active and p.user_id = b.user_id));
$$;
revoke execute on function public.push_recipients(uuid) from public, anon, authenticated;
grant execute on function public.push_recipients(uuid) to service_role;

-- Panel: bu cihaz abone mi? Sürüm verilirse yalnız o sürüme rıza verilmiş abonelik "açık" sayılır;
-- eski sürümde kalan cihaza panel bildirim sorusunu yeniden gösterir. Sürümsüz (eski kod) çağrı
-- önceki gibi çalışır.
drop function if exists public.push_is_subscribed(text);
drop function if exists public.push_is_subscribed(text, text);  -- yeniden çalıştırılabilsin
create function public.push_is_subscribed(p_endpoint text, p_consent_version text default null)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.push_subscriptions
                 where endpoint = p_endpoint and user_id = (select auth.uid())
                   and (p_consent_version is null or consent_version = p_consent_version));
$$;
revoke execute on function public.push_is_subscribed(text, text) from public, anon;
grant execute on function public.push_is_subscribed(text, text) to authenticated;

notify pgrst, 'reload schema';
