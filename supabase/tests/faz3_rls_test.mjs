// Faz 3 RLS / panel RPC testi. A = demo-berber sahibi, B = başka salonun sahibi.
// Çalıştırma: node supabase/tests/faz3_rls_test.mjs <hesaplar.json>
// hesaplar.json: {"A":{"eposta","sifre"},"B":{"eposta","sifre"}} (repoya koyma).
// Not: demo salona test randevusu yazar ve iptal eder.
import { testGirisi } from "./_oturum.mjs";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const PROJE = fileURLToPath(new URL("../../", import.meta.url));
process.loadEnvFile(PROJE + ".env.local");
const { createClient } = createRequire(PROJE + "package.json")("@supabase/supabase-js");
const hesap = JSON.parse(readFileSync(process.argv[2], "utf8"));
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const yeni = () => createClient(URL_, ANON, { auth: { persistSession: false } });

let basarisiz = 0;
const kontrol = (ad, kosul, ek = "") => {
  console.log(`${kosul ? "GEÇTİ " : "KALDI "} ${ad}${kosul ? "" : "  " + ek}`);
  if (!kosul) basarisiz++;
};

async function giris(h) {
  const c = yeni();
  const { error } = await testGirisi(c, h.eposta);
  if (error) throw error;
  return c;
}
const A = await giris(hesap.A);
const B = await giris(hesap.B);
const anon = yeni();

// A'nın salon verisi
const { data: sA } = await A.rpc("panel_my_salons");
kontrol("A kendi salonunu görür", sA?.length === 1 && sA[0].slug === "demo-berber");
const salonId = sA[0].id;
const { data: berberler } = await A.from("barbers").select("id").eq("salon_id", salonId).eq("active", true).order("name");
const { data: hizmetler } = await A.from("services").select("id").eq("salon_id", salonId).eq("active", true);
const berber = berberler[0].id;
const hizmet = hizmetler[0].id;

const { data: sB } = await B.rpc("panel_my_salons");
kontrol("B demo salonu kendi salonu olarak görmez", sB?.length === 1 && sB[0].slug === "test-salon-b");

let r = await anon.rpc("panel_my_salons");
kontrol("anon panel_my_salons çağıramaz", !!r.error, JSON.stringify(r));

// A telefon randevusu ekler (20 gün sonra 22:00, çalışma saati dışı da serbest)
const gun = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
const ekle = (c, ek = {}) =>
  c.rpc("panel_add_appointment", {
    p_service_ids: [hizmet],
    p_barber_id: berber,
    p_date: gun,
    p_time: "22:00",
    p_customer_name: "Test Müşteri",
    p_customer_phone: "0532 000 00 00",
    p_consent_version: "test",
    p_notice_version: "test",
    ...ek,
  });
r = await ekle(A);
kontrol("A telefon randevusu ekler", !r.error && r.data?.length === 1, JSON.stringify(r.error));
const randevuId = r.data?.[0]?.appointment_id;

r = await ekle(A);
kontrol("aynı berber aynı saat: SLOT_TAKEN", r.error?.message === "SLOT_TAKEN", JSON.stringify(r.error));

r = await ekle(A, { p_date: "2020-01-01" });
kontrol("geçmiş saat: PAST_TIME", r.error?.message === "PAST_TIME", JSON.stringify(r.error));

r = await ekle(A, { p_consent_version: "" });
kontrol("bilgilendirme onayı zorunlu", r.error?.message === "CONSENT_REQUIRED", JSON.stringify(r.error));

r = await ekle(B, { p_time: "23:00" });
kontrol("B demo salona randevu ekleyemez: NOT_OWNER", r.error?.message === "NOT_OWNER", JSON.stringify(r.error));

r = await A.from("consents").select("method").eq("appointment_id", randevuId).single();
kontrol("sözlü onay kaydı yazıldı", r.data?.method === "verbal_phone", JSON.stringify(r));

// B, A'nın verisini okuyamaz / değiştiremez
r = await B.from("appointments").select("id").eq("salon_id", salonId);
kontrol("B demo salonun randevularını göremez", !r.error && r.data.length === 0, JSON.stringify(r));
r = await B.from("consents").select("id").eq("appointment_id", randevuId);
kontrol("B rıza kayıtlarını göremez", !r.error && r.data.length === 0, JSON.stringify(r));
r = await B.from("working_hours").select("id").eq("barber_id", berber);
kontrol("B çalışma saatlerini göremez", !r.error && r.data.length === 0, JSON.stringify(r));
r = await B.from("barbers").update({ name: "Ele Geçirildi" }).eq("id", berber).select("id");
kontrol("B demo berberini değiştiremez", !r.error && r.data.length === 0, JSON.stringify(r));
r = await B.from("services").update({ price: 1 }).eq("id", hizmet).select("id");
kontrol("B demo hizmet fiyatını değiştiremez", !r.error && r.data.length === 0, JSON.stringify(r));
r = await B.from("barbers").insert({ salon_id: salonId, name: "Sızma" }).select("id");
kontrol("B demo salona berber ekleyemez", !!r.error, JSON.stringify(r));
r = await B.from("working_hours").insert({ barber_id: berber, weekday: 1, start_time: "01:00", end_time: "02:00" });
kontrol("B demo berbere çalışma saati ekleyemez", !!r.error, JSON.stringify(r));
r = await B.from("time_off").insert({ barber_id: berber, period: "[2030-01-01,2030-01-02)" });
kontrol("B demo berbere izin ekleyemez", !!r.error, JSON.stringify(r));
r = await B.from("working_hours").delete().eq("barber_id", berber).select("id");
kontrol("B demo çalışma saatlerini silemez", !!r.error || r.data.length === 0, JSON.stringify(r)); // m43: yazma yetkisi yok
r = await B.rpc("panel_cancel_appointment", { p_appointment_id: randevuId });
kontrol("B demo randevuyu iptal edemez", r.error?.message === "NOT_CHANGEABLE", JSON.stringify(r.error));
r = await B.rpc("panel_reschedule_appointment", {
  p_appointment_id: randevuId, p_barber_id: berber, p_date: gun, p_time: "23:30",
});
kontrol("B demo randevuyu taşıyamaz", r.error?.message === "NOT_CHANGEABLE", JSON.stringify(r.error));

// Doğrudan tablo yazımı artık kapalı (RPC zorunlu)
r = await A.from("appointments").update({ price: 0 }).eq("id", randevuId).select("id");
kontrol("A bile randevuyu doğrudan güncelleyemez", !!r.error, JSON.stringify(r));
r = await A.from("appointments").insert({
  salon_id: salonId, barber_id: berber, service_id: hizmet, source: "phone",
  starts_at: "2030-01-01T10:00:00Z", ends_at: "2030-01-01T10:30:00Z",
  customer_name: "X Y", customer_phone: "+905320000000",
});
kontrol("A doğrudan randevu ekleyemez", !!r.error, JSON.stringify(r));

// anon hiçbir panel verisini göremez
r = await anon.from("appointments").select("id").limit(1);
kontrol("anon randevu okuyamaz", !!r.error || r.data.length === 0, JSON.stringify(r));
r = await anon.rpc("panel_cancel_appointment", { p_appointment_id: randevuId });
kontrol("anon iptal RPC'sini çağıramaz", !!r.error && r.error.message !== "NOT_CHANGEABLE", JSON.stringify(r.error));

// A taşır ve iptal eder
r = await A.rpc("panel_reschedule_appointment", {
  p_appointment_id: randevuId, p_barber_id: berber, p_date: gun, p_time: "21:00",
});
kontrol("A randevuyu taşır", !r.error && r.data?.[0]?.starts_at, JSON.stringify(r.error));
r = await A.from("appointments").select("starts_at, ends_at").eq("id", randevuId).single();
kontrol("süre korunur", Date.parse(r.data.ends_at) - Date.parse(r.data.starts_at) > 0);
r = await A.rpc("panel_cancel_appointment", { p_appointment_id: randevuId });
kontrol("A randevuyu iptal eder", !r.error && r.data === true, JSON.stringify(r.error));
r = await A.from("appointments").select("status, cancelled_by").eq("id", randevuId).single();
kontrol("iptal kaydı: cancelled / salon", r.data?.status === "cancelled" && r.data?.cancelled_by === "salon");
r = await A.rpc("panel_cancel_appointment", { p_appointment_id: randevuId });
kontrol("ikinci iptal: NOT_CHANGEABLE", r.error?.message === "NOT_CHANGEABLE");

// İptal edilen saat tekrar dolabilir
r = await ekle(A, { p_time: "21:00" });
kontrol("iptal sonrası aynı saat yeniden alınır", !r.error, JSON.stringify(r.error));
if (r.data?.[0]) await A.rpc("panel_cancel_appointment", { p_appointment_id: r.data[0].appointment_id });

// Haftalık düzen RPC'si (migration 4)
r = await B.rpc("panel_set_working_hours", { p_barber_id: berber, p_ranges: [] });
kontrol("B demo berberin haftalık düzenini değiştiremez", r.error?.message === "NOT_OWNER", JSON.stringify(r.error));
r = await anon.rpc("panel_set_working_hours", { p_barber_id: berber, p_ranges: [] });
kontrol("anon haftalık düzen RPC'sini çağıramaz", !!r.error && r.error.message !== "NOT_OWNER", JSON.stringify(r.error));
r = await A.rpc("panel_set_working_hours", {
  p_barber_id: berber, p_ranges: [{ weekday: 1, start: "08:15", end: "09:00" }],
});
kontrol("yarım saate oturmayan saat reddedilir", r.error?.message === "INVALID_INPUT", JSON.stringify(r.error));
const { data: onceki } = await A.from("working_hours").select("id").eq("barber_id", berber);
kontrol("hatalı kayıt eski düzeni silmez", (onceki?.length ?? 0) > 0);

console.log(basarisiz === 0 ? "\nHEPSİ GEÇTİ" : `\n${basarisiz} TEST KALDI`);
process.exit(basarisiz ? 1 : 0);
