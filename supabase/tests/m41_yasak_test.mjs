// Migration 41-42: yasaklı telefon ve yasakta ileri tarihli randevuların iptali. Çalıştır:
//   node --env-file=.env.local supabase/tests/m41_yasak_test.mjs .env.demo-hesaplar.json
// Geçici yönetici hesabı açılır ve silinir. Tetikleyici gerçek internet randevusu yoluyla (book_appointment,
// demo-berber) sınanır; oluşan randevu kendi yönetim jetonuyla hemen iptal edilir. service_role ne randevu ne
// yasak tablosuna doğrudan erişebilir (KVKK yetkileri), temizlik de RPC ile yapılır.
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
const oturum = async (eposta) => {
  const c = createClient(url, anonKey, { auth: { persistSession: false } });
  const { error } = await testGirisi(c, eposta);
  if (error) throw new Error(eposta + ": " + error.message);
  return c;
};
const { data: salon } = await anon.from("salons").select("id").eq("slug", "demo-berber").single();
const { data: hizmetler } = await anon.from("services").select("id, name").eq("salon_id", salon.id);
const sac = hizmetler.find((h) => h.name === "Saç kesimi").id;
const { data: bs } = await anon.from("barber_services").select("barber_id").eq("service_id", sac).limit(1);
const berber = bs[0].barber_id;
// Aynı berberde iki boş saat: biri internet, biri salonun telefonla girdiği randevu için.
let bosSaat, panelSaat;
for (let i = 1; i <= 7 && !panelSaat; i++) {
  const g = new Date(Date.now() + i * 864e5).toISOString().slice(0, 10);
  const r = await anon.rpc("slot_grid", { p_service_ids: [sac], p_date: g, p_barber_id: berber });
  const bos = (r.data ?? []).filter((x) => x.available);
  if (bos.length >= 4) [bosSaat, panelSaat] = [bos[0].starts_at, bos[bos.length - 1].starts_at];
}
if (!panelSaat) throw new Error("demo-berber: 7 günde boş saat yok");
const yerel = (iso) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { p_date: `${p.year}-${p.month}-${p.day}`, p_time: `${p.hour}:${p.minute}` };
};
// Randevu alınır; alınırsa hemen iptal. Dönen: hata iletisi ya da "" (başarılı).
const randevu = async (tel) => {
  const r = await servis.rpc("book_appointment", { p_service_ids: [sac], p_barber_id: berber, p_starts_at: bosSaat,
    p_customer_name: "Yasak Test", p_customer_phone: tel, p_consent_version: "test", p_notice_version: "test" });
  const jeton = r.data?.[0]?.manage_token;
  if (jeton) await servis.rpc("cancel_appointment_by_token", { p_token: jeton });
  return r.error ? r.error.message || "HATA" : "";
};

const NUMARA = "0599 000 41 41"; // geçerli biçim, gerçek olmayan test numarası

const adminEposta = `m41-admin-${Date.now()}@berber.test`;
const { data: yeni, error: ye } = await servis.auth.admin.createUser({
  email: adminEposta, password: "Gecici-" + Math.random().toString(36).slice(2) + "A1!", email_confirm: true });
if (ye) throw ye;
const adminId = yeni.user.id;
const jetonlar = [];
const panelIdler = [];

try {
  const { error: pe } = await servis.from("profiles").upsert({ id: adminId, full_name: "Test Yonetici", role: "admin" });
  if (pe) throw pe;
  const yonetici = await oturum(adminEposta);
  const sahip = await oturum(hesaplar.A.eposta);

  // Yetki
  kontrol("anon yasak ekleyemez", !!(await anon.rpc("admin_block_phone", { p_phone: NUMARA, p_reason: "test gerekcesi 123" })).error);
  kontrol("sahip yasak ekleyemez (NOT_ADMIN)", /NOT_ADMIN/.test((await sahip.rpc("admin_block_phone", { p_phone: NUMARA, p_reason: "test gerekcesi 123" })).error?.message ?? ""));
  kontrol("sahip listeyi göremez", !!(await sahip.rpc("admin_blocked_phones")).error);
  kontrol("anon tabloyu okuyamaz", !!(await anon.from("blocked_phones").select("id")).error);
  kontrol("sahip tabloyu okuyamaz", !!(await sahip.from("blocked_phones").select("id")).error);
  kontrol("anon _phone_hash çağıramaz", !!(await anon.rpc("_phone_hash", { p_phone: "+905990004141" })).error);

  // Girdi denetimi
  kontrol("geçersiz numara reddedilir", /INVALID_PHONE/.test((await yonetici.rpc("admin_block_phone", { p_phone: "123", p_reason: "test gerekcesi 123" })).error?.message ?? ""));
  kontrol("gerekçede telefon numarası reddedilir", !!(await yonetici.rpc("admin_block_phone", { p_phone: NUMARA, p_reason: "m41 test 05990004141 aradi" })).error);
  kontrol("kısa gerekçe reddedilir", !!(await yonetici.rpc("admin_block_phone", { p_phone: NUMARA, p_reason: "kisa" })).error);

  const once = await randevu(NUMARA);
  kontrol("yasaktan önce internet randevusu alınır", once === "", once);

  // Yasaktan önce alınmış ileri tarihli iki randevu (internet + salonun telefonla girdiği): yasakla iptal olmalı.
  const ri = await servis.rpc("book_appointment", { p_service_ids: [sac], p_barber_id: berber, p_starts_at: bosSaat,
    p_customer_name: "Yasak Test", p_customer_phone: NUMARA, p_consent_version: "test", p_notice_version: "test" });
  const internetId = ri.data?.[0]?.appointment_id;
  jetonlar.push(ri.data?.[0]?.manage_token);
  const rp = await sahip.rpc("panel_add_appointment", { p_service_ids: [sac], p_barber_id: berber, ...yerel(panelSaat),
    p_customer_name: "Yasak Test", p_customer_phone: NUMARA, p_consent_version: "test", p_notice_version: "test" });
  const panelId = rp.data?.[0]?.appointment_id;
  if (panelId) panelIdler.push(panelId);
  kontrol("yasak öncesi internet + telefon randevusu alındı", !!internetId && !!panelId, ri.error?.message ?? rp.error?.message);

  const r = await yonetici.rpc("admin_block_phone", { p_phone: NUMARA, p_reason: "m41 test: sahte randevu" });
  kontrol("yönetici yasaklar", !r.error, r.error?.message);
  const iptalIdler = (r.data ?? []).map((x) => x.appointment_id);
  kontrol("yasak iki ileri randevuyu iptal edip kimliklerini döndürür",
    iptalIdler.length === 2 && iptalIdler.includes(internetId) && iptalIdler.includes(panelId), JSON.stringify(r.data));
  const g = await servis.rpc("get_appointment_by_token", { p_token: jetonlar[0] });
  kontrol("müşteri bağlantısında randevu iptal görünür", g.data?.[0]?.status === "cancelled", JSON.stringify(g.data ?? g.error));
  const pa = await sahip.from("appointments").select("status, cancelled_by").eq("id", panelId).single();
  kontrol("telefon randevusu platform tarafından iptal", pa.data?.status === "cancelled" && pa.data?.cancelled_by === "platform",
    JSON.stringify(pa.data ?? pa.error));
  const r2 = await yonetici.rpc("admin_block_phone", { p_phone: "+90 599 000 4141", p_reason: "m41 test: ikinci kez" });
  kontrol("aynı numara farklı yazımla tekrar yasaklanınca tek kayıt", !r2.error, r2.error?.message);
  kontrol("ikinci yasakta iptal edilecek randevu kalmaz", (r2.data ?? []).length === 0, JSON.stringify(r2.data));

  const liste = await yonetici.rpc("admin_blocked_phones");
  const benim = (liste.data ?? []).filter((y) => y.reason.startsWith("m41 test"));
  kontrol("listede tek kayıt, son 2 hane 41", benim.length === 1 && benim[0].last2 === "41", JSON.stringify(liste.error ?? benim));
  kontrol("liste numarayı ya da özeti vermez", benim.length === 1 && !("phone_hash" in benim[0]) && !JSON.stringify(benim[0]).includes("599"));
  const sure = benim[0] ? (new Date(benim[0].expires_at) - new Date(benim[0].created_at)) / 864e5 : 0;
  kontrol("yasak 2 yıl", sure >= 729 && sure <= 731, String(sure));
  kontrol("gerekçe güncellendi", benim[0]?.reason === "m41 test: ikinci kez");

  const y = await randevu(NUMARA);
  kontrol("yasaklı numarayla internet randevusu PHONE_BLOCKED", /PHONE_BLOCKED/.test(y), y);
  const y2 = await randevu("+90 599 000 41 41");
  kontrol("farklı yazımla da PHONE_BLOCKED", /PHONE_BLOCKED/.test(y2), y2);
  const b = await randevu("0599 000 41 42");
  kontrol("başka numara engellenmez", b === "", b);

  const k = await yonetici.rpc("admin_unblock_phone", { p_id: benim[0]?.id });
  kontrol("yönetici yasağı kaldırır", !k.error, k.error?.message);
  const s = await randevu(NUMARA);
  kontrol("kaldırınca internet randevusu alınır", s === "", s);
} finally {
  // Testin açtığı randevular yarıda kaldıysa iptal edilir (iptal edilmişse hata döner, sorun değil).
  for (const j of jetonlar) if (j) await servis.rpc("cancel_appointment_by_token", { p_token: j });
  const sahipT = await oturum(hesaplar.A.eposta).catch(() => null);
  for (const id of panelIdler) await sahipT?.rpc("panel_cancel_appointment", { p_appointment_id: id });
  // Test yarıda kalırsa kalan yasak kaydı yöneticiyle silinir, ardından kalmadığı doğrulanır.
  const yonetici = await oturum(adminEposta).catch(() => null);
  if (yonetici) {
    for (const y of (await yonetici.rpc("admin_blocked_phones")).data ?? [])
      if (y.reason.startsWith("m41 test")) await yonetici.rpc("admin_unblock_phone", { p_id: y.id });
    const kalan = ((await yonetici.rpc("admin_blocked_phones")).data ?? []).filter((y) => y.reason.startsWith("m41 test"));
    kontrol("temizlik: test yasağı kalmadı", kalan.length === 0);
  }
  await servis.from("profiles").delete().eq("id", adminId);
  await servis.auth.admin.deleteUser(adminId);
}
console.log(hata ? `${hata} KALDI` : "HEPSİ GEÇTİ");
process.exit(hata ? 1 : 0);
