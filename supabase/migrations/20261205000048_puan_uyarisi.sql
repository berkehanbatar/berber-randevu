-- Migration 48: şüpheli puan uyarısı (denetim O2).
--
-- Risk: sahip farklı numaralarla internetten randevu alır, panelden "geldi" der ve jetonlarla 5
-- yıldız verir. Sayım süzgeci (randevu en az 1 saat önceden alınmış) bilerek 1 gün yapılmadı:
-- berberde aynı gün alınan randevu olağan, gerçek müşterilerin puanı sayılmaz olurdu.
-- Bunun yerine yönetici ekranında uyarı: son 30 günde en az 5 sayılan puan, bunların en az %80'i
-- 5 yıldız VE en az yarısı başlangıçtan 24 saatten kısa süre önce alınmış randevulardan. Uyarı
-- otomatik bir yaptırım değildir; yönetici inceler (gerekirse salonu kapatır). Telefon dönmez.
create or replace function public.admin_rating_alerts()
returns table (salon_id uuid, name text, slug text, n int, ortalama numeric, bes int, kisa int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  return query
    with p as (
      select r.salon_id, r.stars, a.starts_at - a.created_at as onceden
      from public.appointment_ratings r
      join public.appointments a on a.id = r.appointment_id and a.salon_id = r.salon_id
      where r.created_at > now() - interval '30 days'
        and a.status = 'completed' and a.source = 'online'
    )
    select s.id, s.name, s.slug, count(*)::int, round(avg(p.stars), 2),
           count(*) filter (where p.stars = 5)::int,
           count(*) filter (where p.onceden < interval '24 hours')::int
    from p join public.salons s on s.id = p.salon_id
    group by s.id, s.name, s.slug
    having count(*) >= 5
       and count(*) filter (where p.stars = 5) * 5 >= count(*) * 4
       and count(*) filter (where p.onceden < interval '24 hours') * 2 >= count(*)
    order by count(*) desc;
end;
$$;
revoke all on function public.admin_rating_alerts() from public, anon, authenticated, service_role;
grant execute on function public.admin_rating_alerts() to authenticated;
