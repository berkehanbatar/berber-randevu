// Migration 27: aylık üyelik. Çalıştır:
//   node --env-file=.env.local supabase/tests/m27_uyelik_test.mjs .env.demo-hesaplar.json
// test-salon-b (B sahibinin, normalde pasif) üzerinde çalışır; sonunda eski haline döner.
// Geçici yönetici hesabı açılır ve silinir.
import { testGirisi } from "./_oturum.mjs";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const anon = createClient(url, anonKey);
const servis = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const hesaplar = JSON.parse(readFileSync(process.argv[2], "utf8"));

let hata = 0;
const kontrol = (ad, kosul, ek = "") => {
  console.log((kosul ? "GEÇTİ " : "KALDI ") + ad + (kosul || !ek ? "" : "  -> " + ek));
  if (!kosul) hata++;
};
const oturum = async (eposta, sifre) => {
  const c = createClient(url, anonKey, { auth: { persistSession: false } });
  const { error } = await testGirisi(c, eposta);
  if (error) throw new Error(eposta + ": " + error.message);
  return c;
};
const bugun = () => new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Istanbul" }));
const gun = (fark) => { const d = bugun(); d.setDate(d.getDate() + fark); return d.toLocaleDateString("sv-SE"); };
const ayEkle = (iso, ay) => { const [y, m, d] = iso.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1 + ay, d));
  // Postgres date + interval: ay sonu taşmasında ayın son gününe kırpar
  if (t.getUTCDate() !== d) t.setUTCDate(0); return t.toISOString().slice(0, 10); };

const { data: bSalon } = await servis.from("salons").select("id, active, lapsed, paid_until").eq("slug", "test-salon-b").single();
const { data: demo } = await servis.from("salons").select("id, active, lapsed, paid_until").eq("slug", "demo-berber").single();
const salonAyarla = (alan) => servis.from("salons").update(alan).eq("id", bSalon.id);
const salonOku = async () => (await servis.from("salons").select("active, lapsed, paid_until").eq("id", bSalon.id).single()).data;

const adminEposta = `m27-admin-${Date.now()}@berber.test`;
const adminSifre = "Gecici-" + Math.random().toString(36).slice(2) + "A1!";
const { data: yeni, error: ye } = await servis.auth.admin.createUser({ email: adminEposta, password: adminSifre, email_confirm: true });
if (ye) throw ye;
const adminId = yeni.user.id;

try {
  const { error: pe } = await servis.from("profiles").upsert({ id: adminId, full_name: "Test Yonetici", role: "admin" });
  if (pe) throw pe;
  const yonetici = await oturum(adminEposta, adminSifre);
  const sahipA = await oturum(hesaplar.A.eposta, hesaplar.A.sifre);
  const sahipB = await oturum(hesaplar.B.eposta, hesaplar.B.sifre);

  // Yetki
  kontrol("anon admin_salons çağıramaz", !!(await anon.rpc("admin_salons")).error);
  kontrol("sahip admin_salons çağıramaz (NOT_ADMIN)", /NOT_ADMIN/.test((await sahipA.rpc("admin_salons")).error?.message ?? ""));
  kontrol("sahip ödeme kaydedemez", !!(await sahipA.rpc("admin_record_payment", { p_salon_id: demo.id, p_months: 1 })).error);
  kontrol("anon membership_sweep çağıramaz", !!(await anon.rpc("membership_sweep")).error);
  kontrol("sahip membership_sweep çağıramaz", !!(await sahipA.rpc("membership_sweep")).error);
  kontrol("sahip membership_payments okuyamaz", !!(await sahipA.from("membership_payments").select("id")).error);
  kontrol("anon salons.paid_until okuyamaz", !!(await anon.from("salons").select("paid_until")).error);
  const liste = await yonetici.rpc("admin_salons");
  kontrol("yönetici salon listesini görür", !liste.error && liste.data.some((s) => s.id === demo.id), liste.error?.message);

  // panel_membership
  const pm = await sahipA.rpc("panel_membership");
  kontrol("sahip kendi üyelik tarihini görür", pm.data?.[0]?.paid_until === demo.paid_until, JSON.stringify(pm));
  const pmB = await sahipB.rpc("panel_membership");
  kontrol("B sahibi kendi (test-salon-b) tarihini görür", pmB.data?.[0]?.paid_until === bSalon.paid_until, JSON.stringify(pmB));

  // Ek süre bitti -> kapanış
  await salonAyarla({ active: true, lapsed: false, paid_until: gun(-4) });
  await servis.rpc("membership_sweep");
  let s = await salonOku();
  kontrol("paid_until+3 geçti (m28): salon kapandı (active=false, lapsed=true)", !s.active && s.lapsed, JSON.stringify(s));
  const d = (await servis.from("salons").select("active, lapsed").eq("id", demo.id).single()).data;
  kontrol("demo salon etkilenmedi", d.active && !d.lapsed);
  kontrol("kapalı salon herkese açık listede yok", !((await anon.from("salons").select("id").eq("id", bSalon.id)).data ?? []).length);
  kontrol("kapalı salonun sahibi lapsed randevu listesini çağırabilir", !(await sahipB.rpc("panel_lapsed_upcoming")).error);
  kontrol("başka sahip o listeyi göremez (boş)", ((await sahipA.rpc("panel_lapsed_upcoming")).data ?? []).length === 0);

  // Ek süre içindeki salon kapanmaz
  await salonAyarla({ active: true, lapsed: false, paid_until: gun(-3) });
  await servis.rpc("membership_sweep");
  s = await salonOku();
  kontrol("3. (son) ek süre gününde salon açık", s.active && !s.lapsed, JSON.stringify(s));

  // Kapalı salona ödeme: kullanılan 3 gün ek süre düşülür (m40), kapalı günler düşülmez; yeniden açılır
  await salonAyarla({ active: false, lapsed: true, paid_until: gun(-20) });
  let r = await yonetici.rpc("admin_record_payment", { p_salon_id: bSalon.id, p_months: 1, p_amount: 500, p_note: "m27 test" });
  s = await salonOku();
  kontrol("kapalı salona ödeme: açıldı", s.active && !s.lapsed, JSON.stringify(s));
  kontrol("kapalı salona ödeme (m40): bugün-1-3 + 1 ay", r.data === ayEkle(gun(-4), 1) && s.paid_until === r.data, `${r.data} ${r.error?.message}`);

  // Ek süredeki salona ödeme: eski bitişten uzar
  await salonAyarla({ active: true, lapsed: false, paid_until: gun(-3) });
  r = await yonetici.rpc("admin_record_payment", { p_salon_id: bSalon.id, p_months: 2 });
  kontrol("ek süredeki salona ödeme: eski bitiş + 2 ay", r.data === ayEkle(gun(-3), 2), `${r.data} ${r.error?.message}`);

  // Elle pasif salon (lapsed değil) ödemeyle açılmaz
  await salonAyarla({ active: false, lapsed: false, paid_until: gun(5) });
  r = await yonetici.rpc("admin_record_payment", { p_salon_id: bSalon.id, p_months: 1 });
  s = await salonOku();
  kontrol("elle pasif salon ödemeyle açılmaz", !s.active && !s.lapsed && s.paid_until === ayEkle(gun(5), 1), JSON.stringify(s));

  // Geçersiz giriş
  kontrol("0 ay reddedilir", !!(await yonetici.rpc("admin_record_payment", { p_salon_id: bSalon.id, p_months: 0 })).error);
  kontrol("13 ay reddedilir", !!(await yonetici.rpc("admin_record_payment", { p_salon_id: bSalon.id, p_months: 13 })).error);
  kontrol("negatif tutar reddedilir", !!(await yonetici.rpc("admin_record_payment", { p_salon_id: bSalon.id, p_months: 1, p_amount: -1 })).error);

  const gecmis = await yonetici.rpc("admin_payments", { p_salon_id: bSalon.id });
  kontrol("ödeme geçmişi 3 kayıt", gecmis.data?.length === 3, JSON.stringify(gecmis.error ?? gecmis.data?.length));
  kontrol("sahip ödeme geçmişini göremez", !!(await sahipB.rpc("admin_payments", { p_salon_id: bSalon.id })).error);
} finally {
  await servis.from("membership_payments").delete().eq("salon_id", bSalon.id);
  await salonAyarla({ active: bSalon.active, lapsed: bSalon.lapsed, paid_until: bSalon.paid_until });
  await servis.from("profiles").delete().eq("id", adminId);
  await servis.auth.admin.deleteUser(adminId);
}
const son = await salonOku();
kontrol("temizlik: test-salon-b eski haline döndü", son.active === bSalon.active && son.lapsed === bSalon.lapsed && son.paid_until === bSalon.paid_until);
console.log(hata ? `${hata} KALDI` : "HEPSİ GEÇTİ");
process.exit(hata ? 1 : 0);
