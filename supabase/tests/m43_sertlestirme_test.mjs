// Migration 43: denetim sertleştirmeleri + eşzamanlılık (C01). Çalıştır:
//   node --env-file=.env.local supabase/tests/m43_sertlestirme_test.mjs .env.demo-hesaplar.json
// Canlı demo-berber üzerinde gerçek internet randevusu alınır ve hemen kendi jetonuyla iptal edilir.
// Oluşan satır sayısı küçüktür (saatlik 30 sınırını doldurmaz). Test numaraları 0599 ile başlar (gerçek değil).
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
const { data: salon } = await anon.from("salons").select("id").eq("slug", "demo-berber").single();
const { data: hizmetler } = await anon.from("services").select("id, name").eq("salon_id", salon.id);
const sac = hizmetler.find((h) => h.name === "Saç kesimi").id;
const { data: bs } = await anon.from("barber_services").select("barber_id").eq("service_id", sac);
const berber = bs[0].barber_id;

// Salonda en az 6 boş saat olan ilk gün (fark etmez ızgarası).
let saatler = [];
for (let i = 1; i <= 7 && saatler.length < 6; i++) {
  const g = new Date(Date.now() + i * 864e5).toISOString().slice(0, 10);
  const r = await anon.rpc("slot_grid", { p_service_ids: [sac], p_date: g, p_barber_id: berber });
  saatler = (r.data ?? []).filter((x) => x.available).map((x) => x.starts_at);
}
if (saatler.length < 6) throw new Error("demo-berber: 7 günde 6 boş saat yok");

const jetonlar = [];
const al = async (tel, an, berberId = berber) => {
  const r = await servis.rpc("book_appointment", { p_service_ids: [sac], p_barber_id: berberId, p_starts_at: an,
    p_customer_name: "Denetim Test", p_customer_phone: tel, p_consent_version: "test", p_notice_version: "test" });
  const d = r.data?.[0];
  if (d?.manage_token) jetonlar.push(d.manage_token);
  return r.error ? { hata: r.error.message } : { berber: d.assigned_barber_id };
};

try {
  // C01: aynı berber + aynı saat için 20 eşzamanlı istek: yalnız biri alır, kalanı SLOT_TAKEN.
  const c01 = await Promise.all(Array.from({ length: 20 }, (_, i) => al(`0599 043 00 ${String(10 + i)}`, saatler[0])));
  const basari = c01.filter((x) => !x.hata).length;
  const diger = c01.filter((x) => x.hata && x.hata !== "SLOT_TAKEN").map((x) => x.hata);
  kontrol("C01: 20 eşzamanlı istekten tam 1 randevu", basari === 1, `başarılı ${basari}`);
  kontrol("C01: diğerleri yalnız SLOT_TAKEN", diger.length === 0, diger.join(","));

  // Fark etmez + eşzamanlı: her berbere en çok bir randevu, hata yalnız SLOT_TAKEN (D11 yeniden deneme).
  const fe = await Promise.all(Array.from({ length: 10 }, (_, i) => al(`0599 043 01 ${String(10 + i)}`, saatler[1], null)));
  const atanan = fe.filter((x) => !x.hata).map((x) => x.berber);
  kontrol("fark etmez: aynı berbere iki randevu yok", new Set(atanan).size === atanan.length, atanan.join(","));
  kontrol("fark etmez: en az bir randevu", atanan.length >= 1);
  kontrol("fark etmez: hata yalnız SLOT_TAKEN", fe.every((x) => !x.hata || x.hata === "SLOT_TAKEN"), fe.map((x) => x.hata).join(","));

  // O1: aynı telefonla 5 eşzamanlı istek (farklı saatler): en çok 3 yaklaşan randevu.
  const tel = await Promise.all(saatler.slice(2, 7).map((an) => al("0599 043 02 22", an)));
  const telBasari = tel.filter((x) => !x.hata).length;
  kontrol("O1: aynı numaraya eşzamanlı en çok 3 randevu", telBasari === 3, `başarılı ${telBasari}`);
  kontrol("O1: fazlası TOO_MANY_APPOINTMENTS", tel.filter((x) => x.hata).every((x) => x.hata === "TOO_MANY_APPOINTMENTS"), tel.map((x) => x.hata).join(","));

  const sahip = createClient(url, anonKey, { auth: { persistSession: false } });
  const { error: ge } = await testGirisi(sahip, hesaplar.A.eposta);
  if (ge) throw ge;

  // O12: 400 günden ileri tarih panelden de yazılamaz.
  const uzak = new Date(Date.now() + 500 * 864e5).toISOString().slice(0, 10);
  const pu = await sahip.rpc("panel_add_appointment", { p_service_ids: [sac], p_barber_id: berber, p_date: uzak, p_time: "12:00",
    p_customer_name: "Denetim Test", p_customer_phone: "0599 043 03 33", p_consent_version: "test", p_notice_version: "test" });
  if (pu.data?.[0]?.appointment_id) await sahip.rpc("panel_cancel_appointment", { p_appointment_id: pu.data[0].appointment_id });
  kontrol("O12: panelden 500 gün sonrası TOO_FAR", pu.error?.message === "TOO_FAR", pu.error?.message ?? "kabul edildi");

  // D2: çalışma saatleri ve ızgara adımı doğrudan değiştirilemez.
  const wh = await sahip.from("working_hours").insert({ barber_id: berber, weekday: 1, start_time: "05:00", end_time: "05:30" }).select("id");
  if (wh.data?.length) await servis.from("working_hours").delete().eq("id", wh.data[0].id);
  kontrol("D2: sahip working_hours'a doğrudan yazamaz", !!wh.error);
  const ss = await sahip.from("salons").update({ slot_step_minutes: 5 }).eq("id", salon.id).select("id");
  kontrol("D2: sahip slot_step_minutes değiştiremez", !!ss.error);
  const { data: mevcut } = await sahip.from("salons").select("phone").eq("id", salon.id).single();
  const ad = await sahip.from("salons").update({ phone: mevcut.phone }).eq("id", salon.id).select("name");
  kontrol("D2: diğer salon alanları hâlâ güncellenebilir", !ad.error, ad.error?.message);

  // D3: push adresi yalnız bilinen servisler.
  const pb = { p_salon_id: salon.id, p_p256dh: "x".repeat(60), p_auth: "y".repeat(20), p_consent_version: "test" };
  for (const adres of ["https://evil.example.com/x", "https://fcm.googleapis.com:8443/x", "https://user@fcm.googleapis.com/x", "https://169.254.169.254/x"]) {
    const r = await sahip.rpc("push_subscribe", { ...pb, p_endpoint: adres });
    kontrol(`D3: ${adres} reddedilir`, !!r.error);
  }

  // D6: rıza izi okunmaz, fotoğraf listesi okunur.
  kontrol("D6: sahip consent_by okuyamaz", !!(await sahip.from("salon_photos").select("consent_by").limit(1)).error);
  kontrol("D6: sahip foto listesini okur", !(await sahip.from("salon_photos").select("id, path, created_at").limit(1)).error);
} finally {
  for (const j of jetonlar) await servis.rpc("cancel_appointment_by_token", { p_token: j });
  console.log(`temizlendi: ${jetonlar.length} randevu iptal`);
}

console.log(hata ? `\n${hata} KONTROL KALDI` : "\nHEPSİ GEÇTİ");
process.exit(hata ? 1 : 0);
