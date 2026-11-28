-- Yarım saatlik saat düzeni.
-- Randevular yarım saatte bir başlar; berber haftalık düzenini 30 dakikalık baloncuklarla
-- seçer, panel bunları birleştirip working_hours aralıklarına çevirir. Güne özel kapatılan
-- saatler time_off'a 30 dakikalık kayıt olarak yazılır (şema değişmez).

alter table public.salons alter column slot_step_minutes set default 30;
update public.salons set slot_step_minutes = 30 where slot_step_minutes <> 30;

-- Bir berberin haftalık düzenini tek işlemde değiştirir (yarım kalmış düzen oluşmasın).
-- p_ranges: [{"weekday":1,"start":"08:00","end":"12:30"}, ...]; "end" en çok "24:00".
create function public.panel_set_working_hours(p_barber_id uuid, p_ranges jsonb)
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_salon uuid;
  v_r     jsonb;
  v_n     integer := 0;
begin
  select b.salon_id into v_salon from public.barbers b where b.id = p_barber_id;
  if v_salon is null or not public.owns_salon(v_salon) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;
  if p_ranges is null or jsonb_typeof(p_ranges) <> 'array' or jsonb_array_length(p_ranges) > 7 * 48 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  delete from public.working_hours w where w.barber_id = p_barber_id;

  for v_r in select * from jsonb_array_elements(p_ranges) loop
    if (v_r->>'start') !~ '^([01]\d|2[0-3]):(00|30)$'
       or (v_r->>'end') !~ '^(([01]\d|2[0-3]):(00|30)|24:00)$' then
      raise exception 'INVALID_INPUT' using errcode = 'P0001';
    end if;
    insert into public.working_hours (barber_id, weekday, start_time, end_time)
    values (p_barber_id, (v_r->>'weekday')::smallint, (v_r->>'start')::time, (v_r->>'end')::time);
    v_n := v_n + 1;
  end loop;
  return v_n;
exception
  when check_violation or invalid_text_representation or numeric_value_out_of_range then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  when exclusion_violation then
    raise exception 'OVERLAP' using errcode = 'P0001';
end;
$$;

revoke execute on function public.panel_set_working_hours(uuid, jsonb) from public, anon;
grant execute on function public.panel_set_working_hours(uuid, jsonb) to authenticated;

-- Bütün hizmetler 30 dakika (bir baloncuk). Panel süre sormaz; geçmiş randevuların
-- kendi bitiş saatleri değişmez.
update public.services set duration_minutes = 30 where duration_minutes <> 30;
alter table public.services alter column duration_minutes set default 30;
