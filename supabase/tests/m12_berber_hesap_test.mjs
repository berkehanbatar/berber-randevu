// Migration 12: berber hesapları. Berber yalnız kendi takvimini görür ve değiştirir.
// Çalıştır: node --env-file=.env.local supabase/tests/m12_berber_hesap_test.mjs .env.demo-hesaplar.json
// Geçici bir berber hesabı açar (hesabı olmayan bir berbere bağlar), sonunda siler. Oluşan test randevuları iptal edilir.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const hesap = JSON.parse(readFileSync(process.argv[2], "utf8"));

let hata = 0;
const kontrol = (ad, kosul) => {
  console.log((kosul ? "GEÇTİ " : "KALDI ") + ad);
  if (!kosul) hata++;
};
async function giris(eposta, sifre) {
  const c = createClient(url, anahtar, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email: eposta, password: sifre });
  if (error) throw error;
  return c;
}

const A = await giris(hesap.A.eposta, hesap.A.sifre);
const { data: salon } = await admin.from("salons").select("id").eq("slug", "demo-berber").single();
const { data: berberler } = await admin.from("barbers").select("id, name, user_id").eq("salon_id", salon.id).eq("active", true);
// Test hesabı, hesabı olmayan bir berbere bağlanır; diğer berber "başkası" olur.
const mehmet = berberler.find((b) => !b.user_id);
const ahmet = berberler.find((b) => b.id !== mehmet?.id);
if (!mehmet || !ahmet) throw new Error("Hesabı olmayan berber bulunamadı; test atlandı");
const hizmetBul = async (id) =>
  (await admin.from("barber_services").select("service_id").eq("barber_id", id).limit(1).single()).data.service_id;
const [hM, hA] = [await hizmetBul(mehmet.id), await hizmetBul(ahmet.id)];

const eposta = `test-berber-${randomBytes(4).toString("hex")}@berber.test`;
const sifre = randomBytes(12).toString("base64url");
const { data: k, error: ke } = await admin.auth.admin.createUser({ email: eposta, password: sifre, email_confirm: true });
if (ke) throw ke;
const olusan = [];
try {
  const bag = await admin.from("barbers").update({ user_id: k.user.id }).eq("id", mehmet.id).select("id");
  kontrol("service role user_id yazar", !bag.error && bag.data.length === 1);
  const M = await giris(eposta, sifre);

  const me = await M.rpc("panel_me");
  kontrol("panel_me: rol barber, kendi berberi", me.data?.[0]?.role === "barber" && me.data[0].barber_id === mehmet.id);
  const meA = await A.rpc("panel_me");
  kontrol("panel_me: sahip owner", meA.data?.[0]?.role === "owner" && meA.data[0].barber_id === null);

  // Randevular: sahip Ahmet'e, berber kendine telefon randevusu ekler
  const tarih = "2026-12-21";
  const ekle = (c, berber, hizmet, saat) =>
    c.rpc("panel_add_appointment", {
      p_service_ids: [hizmet], p_barber_id: berber, p_date: tarih, p_time: saat,
      p_customer_name: "Test Kişi", p_customer_phone: "", p_customer_email: "",
      p_consent_version: "t", p_notice_version: "t",
    });
  const rA = await ekle(A, ahmet.id, hA, "06:00");
  kontrol("sahip diğer berbere randevu ekler", !rA.error);
  if (!rA.error) olusan.push(rA.data[0].appointment_id);
  const rM = await ekle(M, mehmet.id, hM, "06:00");
  kontrol("berber kendine randevu ekler", !rM.error);
  if (!rM.error) olusan.push(rM.data[0].appointment_id);
  const rX = await ekle(M, ahmet.id, hA, "07:00");
  kontrol("berber başkasına randevu ekleyemez", rX.error?.message === "NOT_OWNER");

  // Görünürlük
  const g = await M.from("appointments").select("id, barber_id, customer_phone");
  kontrol("berber yalnız kendi randevularını görür", !g.error && g.data.length > 0 && g.data.every((r) => r.barber_id === mehmet.id));
  const gs = await M.from("appointment_services").select("appointment_id");
  const kendi = new Set(g.data.map((r) => r.id));
  kontrol("appointment_services yalnız kendi", !gs.error && gs.data.every((r) => kendi.has(r.appointment_id)));
  const c = await M.from("consents").select("id");
  kontrol("consents göremez", !!c.error || c.data.length === 0);
  const wh = await M.from("working_hours").select("barber_id");
  kontrol("yalnız kendi çalışma saatleri", !wh.error && wh.data.every((r) => r.barber_id === mehmet.id));
  const u = await M.from("barbers").select("user_id");
  kontrol("berber user_id okuyamaz", !!u.error);
  const uA = await A.from("barbers").select("user_id");
  kontrol("sahip user_id okuyamaz", !!uA.error);
  const pc = await M.from("barbers").select("photo_consent_by");
  kontrol("fotoğraf onay kaydı okunamaz", !!pc.error);
  const ce = await M.from("appointments").select("customer_email");
  const ceA = await A.from("appointments").select("customer_email");
  kontrol("müşteri e-postası panel oturumlarına kapalı", !!ce.error && !!ceA.error);
  const ad = await admin.from("appointments").select("customer_email").limit(1);
  kontrol("sunucu (service role) e-postayı okur", !ad.error);

  // Değiştirme yetkisi
  if (!rA.error) {
    const i = await M.rpc("panel_cancel_appointment", { p_appointment_id: rA.data[0].appointment_id });
    kontrol("berber başkasının randevusunu iptal edemez", i.error?.message === "NOT_CHANGEABLE");
  }
  if (!rM.error) {
    const id = rM.data[0].appointment_id;
    const t1 = await M.rpc("panel_reschedule_appointment", { p_appointment_id: id, p_barber_id: ahmet.id, p_date: tarih, p_time: "08:00" });
    kontrol("berber randevuyu başka berbere taşıyamaz", t1.error?.message === "NOT_OWNER");
    const t2 = await M.rpc("panel_reschedule_appointment", { p_appointment_id: id, p_barber_id: mehmet.id, p_date: tarih, p_time: "06:30" });
    kontrol("berber kendi randevusunun saatini değiştirir", !t2.error);
    const i2 = await M.rpc("panel_cancel_appointment", { p_appointment_id: id });
    kontrol("berber kendi randevusunu iptal eder", !i2.error);
  }
  const w1 = await M.rpc("panel_set_working_hours", { p_barber_id: ahmet.id, p_ranges: [] });
  kontrol("başkasının çalışma saatini değiştiremez", w1.error?.message === "NOT_OWNER");
  const w2 = await M.from("working_hours").insert({ barber_id: mehmet.id, weekday: 1, start_time: "05:07", end_time: "05:37" }).select("id");
  kontrol("çalışma saatine doğrudan yazamaz", !!w2.error || w2.data.length === 0);
  const w3 = await M.rpc("panel_set_working_hours", { p_barber_id: mehmet.id, p_ranges: [{ weekday: 1 }] });
  kontrol("eksik alan INVALID_INPUT", w3.error?.message === "INVALID_INPUT");

  const donem = "[2026-12-22 03:00:00+00,2026-12-22 03:30:00+00)";
  const iz1 = await M.from("time_off").insert({ barber_id: ahmet.id, period: donem }).select("id");
  kontrol("başkasına izin yazamaz", !!iz1.error || iz1.data.length === 0);
  const iz2 = await M.from("time_off").insert({ barber_id: mehmet.id, period: donem }).select("id");
  kontrol("kendine izin yazar", !iz2.error && iz2.data.length === 1);
  if (!iz2.error) {
    const sil = await M.from("time_off").delete().eq("id", iz2.data[0].id).select("id");
    kontrol("kendi iznini siler", !sil.error && sil.data.length === 1);
  }

  const b1 = await M.from("barbers").update({ name: "Değişti" }).eq("id", mehmet.id).select("id");
  kontrol("berber berber kaydını değiştiremez", !!b1.error || b1.data.length === 0);
  const s1 = await M.from("services").update({ name: "Değişti" }).eq("id", hM).select("id");
  kontrol("berber hizmet değiştiremez", !!s1.error || s1.data.length === 0);
  const s2 = await M.from("salons").update({ notice: "Değişti" }).eq("id", salon.id).select("id");
  kontrol("berber salon bilgisini değiştiremez", !!s2.error || s2.data.length === 0);
  const f1 = await M.from("barber_services").update({ price: 1 }).eq("barber_id", mehmet.id).select("barber_id");
  kontrol("berber fiyat değiştiremez", !!f1.error || f1.data.length === 0);

  // Berber pasife alınınca erişim kesilir
  const pa = await A.from("barbers").update({ active: false }).eq("id", mehmet.id).select("id");
  kontrol("sahip berberi pasife alır", !pa.error && pa.data.length === 1);
  const g2 = await M.from("appointments").select("id");
  const me2 = await M.rpc("panel_me");
  kontrol("pasif berber hiçbir randevu görmez", !g2.error && g2.data.length === 0);
  kontrol("pasif berberin paneli yok", !me2.error && me2.data.length === 0);
  await A.from("barbers").update({ active: true }).eq("id", mehmet.id);
} finally {
  for (const id of olusan) await A.rpc("panel_cancel_appointment", { p_appointment_id: id });
  await admin.auth.admin.deleteUser(k.user.id);
  const { data: son } = await admin.from("barbers").select("user_id, active").eq("id", mehmet.id).single();
  kontrol("hesap silinince user_id NULL, berber aktif", son.user_id === null && son.active === true);
}

console.log(hata ? `${hata} test KALDI` : "Hepsi geçti");
process.exit(hata ? 1 : 0);
