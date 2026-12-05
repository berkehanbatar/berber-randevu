// Migration 41: yasaklı telefon. Çalıştır:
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
let bosSaat;
for (let i = 1; i <= 7 && !bosSaat; i++) {
  const g = new Date(Date.now() + i * 864e5).toISOString().slice(0, 10);
  const r = await anon.rpc("slot_grid", { p_service_ids: [sac], p_date: g, p_barber_id: null });
  bosSaat = r.data?.find((x) => x.available)?.starts_at;
}
if (!bosSaat) throw new Error("demo-berber: 7 günde boş saat yok");
// Randevu alınır; alınırsa hemen iptal. Dönen: hata iletisi ya da "" (başarılı).
const randevu = async (tel) => {
  const r = await servis.rpc("book_appointment", { p_service_ids: [sac], p_barber_id: null, p_starts_at: bosSaat,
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

  const r = await yonetici.rpc("admin_block_phone", { p_phone: NUMARA, p_reason: "m41 test: sahte randevu" });
  kontrol("yönetici yasaklar", !r.error, r.error?.message);
  const r2 = await yonetici.rpc("admin_block_phone", { p_phone: "+90 599 000 4141", p_reason: "m41 test: ikinci kez" });
  kontrol("aynı numara farklı yazımla tekrar yasaklanınca tek kayıt", !r2.error, r2.error?.message);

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
