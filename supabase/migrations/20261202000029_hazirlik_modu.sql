-- Migration 29: yeni salon için hazırlık modu (Berke 2026-12-02).
-- Sorun: yönetici yeni salonu pasif açar (onay verene kadar ana sayfada görünmesin). Ama m26 pasif
-- salonun panelini tamamen dondurur; sahip hizmet/fiyat/saat/berber/fotoğraf giremez.
--
-- Çözüm: salons.setup. setup=true salon:
--   * herkese KAPALI kalır: active=false olduğu için vitrin politikaları, slot/book RPC'leri,
--     kartlar, sıralama hiç değişmeden onu dışarıda tutar (hepsi s.active'e bakar);
--   * sahibine AÇIK olur: owns_salon (active or setup) ister; sahip RLS politikaları, panel_*
--     RPC'leri ve fotoğraf kovası politikası bu tek fonksiyona bağlı.
-- Kasıtlı kapalı kalanlar: panelden telefon randevusu (RPC salonun active'ine ayrıca bakar —
-- yayın öncesi randevu olmaz), berber hesapları (is_my_barber s.active ister).
-- Üyelik süpürmesi yalnız active salona bakar; paid_until NULL olan hazırlık salonu etkilenmez.
-- Kapanan (lapsed) ya da sonradan pasife alınan salon setup=false'tur → m26 dondurması aynen sürer.
-- Yayına alma: yönetici active=true yapar; tetikleyici setup'ı kendiliğinden false yapar.

alter table public.salons add column if not exists setup boolean not null default false;

alter table public.salons drop constraint if exists salons_setup_chk;
alter table public.salons add constraint salons_setup_chk check (not (setup and (active or lapsed)));

create or replace function public.salons_setup_off()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.active then
    new.setup := false;
  end if;
  return new;
end;
$$;
revoke execute on function public.salons_setup_off() from public, anon, authenticated;

drop trigger if exists salons_setup_off on public.salons;
create trigger salons_setup_off
  before insert or update of active on public.salons
  for each row execute function public.salons_setup_off();

create or replace function public.owns_salon(p_salon_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.salons s
    where s.id = p_salon_id and s.owner_id = (select auth.uid()) and (s.active or s.setup)
  );
$$;
revoke execute on function public.owns_salon(uuid) from public, anon;
grant execute on function public.owns_salon(uuid) to authenticated;

-- Dönüş tipi değişiyor (setup sütunu): drop + create. Bağımlı nesne yok (yalnız uygulama çağırır).
drop function if exists public.panel_me();
create function public.panel_me()
returns table (id uuid, slug text, name text, timezone text, active boolean, role text, barber_id uuid, setup boolean)
language sql stable security definer set search_path = ''
as $$
  (select s.id, s.slug, s.name, s.timezone, (s.active or s.setup), 'owner'::text, null::uuid, s.setup
   from public.salons s where s.owner_id = (select auth.uid())
   order by s.created_at limit 1)
  union all
  (select s.id, s.slug, s.name, s.timezone, (b.active and s.active), 'barber'::text, b.id, false
   from public.barbers b join public.salons s on s.id = b.salon_id
   where b.user_id = (select auth.uid())
     and not exists (select 1 from public.salons o where o.owner_id = (select auth.uid()))
   limit 1);
$$;
revoke execute on function public.panel_me() from public, anon;
grant execute on function public.panel_me() to authenticated;
