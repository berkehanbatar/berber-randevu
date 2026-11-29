-- Birlikte seçilemeyen hizmetler (ör. "Saç kesimi" ile "Saç + sakal").
-- Kural salon sahibinin panelden işaretlediği çiftlerdir; simetriktir (a < b olarak tek satır).
-- Kilit veritabanında: _valid_service_ids çakışan seçimi SERVICE_CONFLICT ile reddeder,
-- böylece book_appointment, panel_add_appointment ve available_slots aynı kuralı uygular.

create table public.service_conflicts (
  salon_id   uuid not null,
  service_a  uuid not null,
  service_b  uuid not null,
  primary key (service_a, service_b),
  check (service_a < service_b),
  foreign key (service_a, salon_id) references public.services (id, salon_id) on delete cascade,
  foreign key (service_b, salon_id) references public.services (id, salon_id) on delete cascade
);
create index service_conflicts_b_idx on public.service_conflicts (service_b);
create index service_conflicts_salon_idx on public.service_conflicts (salon_id);

-- ---------------------------------------------------------------- doğrulama
-- Bilinen, kabul edilen yan etki (db-guvenlik denetimi): panel_add_appointment bu fonksiyonu
-- DECLARE'da çağırdığı için yabancı salonun çakışan hizmetlerinde NOT_OWNER yerine
-- SERVICE_CONFLICT döner. Sızan bilgi (çakışma çiftleri) zaten herkese açık; yazma olmaz.
create or replace function public._valid_service_ids(p_service_ids uuid[])
returns uuid[]
language plpgsql stable security definer set search_path = ''
as $$
declare v uuid[];
begin
  select array_agg(distinct x) into v from unnest(p_service_ids) x where x is not null;
  if v is null or cardinality(v) not between 1 and 5 then return null; end if;
  if (select count(*) from public.services s join public.salons sa on sa.id = s.salon_id
      where s.id = any (v) and s.active and sa.active) <> cardinality(v)
     or (select count(distinct s.salon_id) from public.services s where s.id = any (v)) <> 1 then
    return null;
  end if;
  if exists (select 1 from public.service_conflicts c
             where c.service_a = any (v) and c.service_b = any (v)) then
    raise exception 'SERVICE_CONFLICT' using errcode = 'P0001';
  end if;
  return v;
end;
$$;

-- ---------------------------------------------------------------- panel
-- Bir hizmetin çakıştığı hizmetleri toptan değiştirir (tek işlemde sil + ekle).
-- security invoker: RLS (owner_all) geçerli; başka salonun hizmeti FK yüzünden eklenemez.
create function public.panel_set_service_conflicts(p_service_id uuid, p_other_ids uuid[])
returns void
language plpgsql volatile security invoker set search_path = ''
as $$
declare v_salon uuid;
begin
  if cardinality(coalesce(p_other_ids, '{}')) > 100 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  select s.salon_id into v_salon from public.services s where s.id = p_service_id;
  if v_salon is null or not public.owns_salon(v_salon) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;
  delete from public.service_conflicts
  where service_a = p_service_id or service_b = p_service_id;
  insert into public.service_conflicts (salon_id, service_a, service_b)
  select v_salon, least(p_service_id, o), greatest(p_service_id, o)
  from (select distinct unnest(coalesce(p_other_ids, '{}')) as o) x
  where o is not null and o <> p_service_id
  on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------- RLS
alter table public.service_conflicts enable row level security;

create policy service_conflicts_public_select on public.service_conflicts
  for select to anon, authenticated
  using (exists (select 1 from public.salons sa where sa.id = salon_id and sa.active));
create policy service_conflicts_owner_all on public.service_conflicts
  for all to authenticated
  using ((select public.owns_salon(salon_id))) with check ((select public.owns_salon(salon_id)));

-- ---------------------------------------------------------------- yetkiler
grant select on public.service_conflicts to anon;
grant select, insert, delete on public.service_conflicts to authenticated;
grant select on public.service_conflicts to service_role;

revoke execute on function public._valid_service_ids(uuid[]) from public, anon, authenticated;
revoke execute on function public.panel_set_service_conflicts(uuid, uuid[]) from public, anon;
grant execute on function public.panel_set_service_conflicts(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------- mevcut veri
-- Bilinen çiftler, yalnız tam ad eşleşmesiyle (src/lib/cakisma.ts HAZIR listesiyle aynı).
-- Bu migration anındaki salonlar için tek seferlik; sonrası panelden yönetilir.
insert into public.service_conflicts (salon_id, service_a, service_b)
select a.salon_id, least(a.id, b.id), greatest(a.id, b.id)
from (values
  ('Saç + sakal', 'Saç kesimi'),
  ('Saç + sakal', 'Sakal tıraşı'),
  ('Saç + sakal', 'Ustura tıraş'),
  ('Saç kesimi', 'Çocuk saç kesimi'),
  ('Sakal tıraşı', 'Ustura tıraş')
) as k(ad1, ad2)
join public.services a on a.name = k.ad1
join public.services b on b.name = k.ad2 and b.salon_id = a.salon_id
on conflict do nothing;
