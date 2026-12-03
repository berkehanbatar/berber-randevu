-- Migration 33 testi: yasaklı salon adresleri. SQL Editor'da çalıştır; ROLLBACK, iz bırakmaz.
-- Beklenen: tek satır "TEST m33 TAMAM".
begin;
do $t$
declare
  u1 uuid := gen_random_uuid();
  ad text;
begin
  insert into auth.users (id, email) values (u1, 'm33-a@berber.test');
  insert into public.profiles (id, full_name) values (u1, 'M33 A');

  -- 1) yasaklı adlar reddedilir
  foreach ad in array array['panel', 'sss', 'aydinlatma', 'randevu', 'llms', 'sitemap', 'api'] loop
    begin
      insert into public.salons (slug, name, city, owner_id, active)
        values (ad, 'M33', 'M33 Il', u1, false);
      raise exception '1: yasaklı slug kabul edildi: %', ad;
    exception when check_violation then null;
    end;
  end loop;

  -- 2) yasaklı adı içeren normal ad geçer (sahip başına tek salon)
  insert into public.salons (slug, name, city, owner_id, active)
    values ('panel-berber', 'M33 B', 'M33 Il', u1, false);

  -- 3) var olan salon yasaklı ada çevrilemez
  begin
    update public.salons set slug = 'panel' where slug = 'panel-berber';
    raise exception '3: güncellemeyle yasaklı slug alındı';
  exception when check_violation then null;
  end;
end
$t$;
select 'TEST m33 TAMAM' as sonuc;
rollback;
