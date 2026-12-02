// Migration 20: randevu puanı (rate_appointment_by_token, appointment_ratings, get_appointment_by_token
// genişlemesi, panel_mark_attendance RATED_LOCKED). Çalıştır:
// node --env-file=.env.local supabase/tests/m20_puan_test.mjs .env.demo-hesaplar.json
// A = demo-berber sahibi.
//
// API geçmiş ya da "geldi" işaretli randevu yaratamaz (book_appointment/panel_add_appointment PAST_TIME,
// service_role'ün appointments üzerinde yazma yetkisi yok). Bu yüzden bu betik yaklaşan randevularla
// yetkileri (GRANT), girdi doğrulamasını, işaretsiz/iptal reddini ve get_appointment_by_token'ın
// yeni alanlarını sınar. Puan verme, tek sefer kuralı (m25: ikinci gönderim ALREADY_RATED, ilk puan
// korunur, can_rate=false, edits_left=0), 14 gün, RATED_LOCKED, no_show, telefon ve anonimleşmiş
// maddeleri m20_puan_gecmis_test.sql içinde (SQL Editor, sonunda geri alınır).
// Oluşan test randevuları sonunda iptal edilir.
import { testGirisi } from "./_oturum.mjs";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = createClient(url, anahtar, { auth: { persistSession: false } });
const hesap = JSON.parse(readFileSync(process.argv[2], "utf8"));

let hata = 0;
const kontrol = (ad, kosul, ek = "") => {
  console.log((kosul ? "GEÇTİ " : "KALDI ") + ad + (kosul || !ek ? "" : "  " + ek));
  if (!kosul) hata++;
};
const yetkisiz = (r) => !!r.error && r.error.code === "42501";
async function giris(h) {
  const c = createClient(url, anahtar, { auth: { persistSession: false } });
  const { error } = await testGirisi(c, h.eposta);
  if (error) throw error;
  return c;
}
const puanla = (c, jeton, yildiz) => c.rpc("rate_appointment_by_token", { p_token: jeton, p_stars: yildiz });

const A = await giris(hesap.A);

const { data: salon } = await anon.from("salons").select("id").eq("slug", "demo-berber").single();
const { data: hizmetler } = await anon.from("services").select("id, name").eq("salon_id", salon.id);
const sac = hizmetler.find((h) => h.name === "Saç kesimi")?.id ?? hizmetler[0].id;

// Önümüzdeki 14 günde boş saati olan ilk gün
let hedef;
for (let i = 2; i <= 14 && !hedef; i++) {
  const g = new Date(Date.now() + i * 864e5).toISOString().slice(0, 10);
  const r = await anon.rpc("slot_grid", { p_service_ids: [sac], p_date: g, p_barber_id: null });
  if (!r.error) hedef = r.data.find((x) => x.available);
}
if (!hedef) throw new Error("Boş saat bulunamadı; test atlandı");

const sahteJeton = "0".repeat(64);
const olusan = []; // { jeton } ya da { id } (telefon)
try {
  // 1) Tablo: anon, authenticated ve service_role doğrudan erişemez
  const t1 = await anon.from("appointment_ratings").select("*").limit(1);
  kontrol("anon tabloyu okuyamaz (42501)", yetkisiz(t1), JSON.stringify(t1.error));
  const t2 = await A.from("appointment_ratings").select("*").limit(1);
  kontrol("sahip (authenticated) tabloyu okuyamaz (42501)", yetkisiz(t2), JSON.stringify(t2.error));
  const t3 = await admin.from("appointment_ratings").select("*").limit(1);
  kontrol("service_role tabloyu doğrudan okuyamaz (42501)", yetkisiz(t3), JSON.stringify(t3.error));
  const t4 = await A.from("appointment_ratings")
    .insert({ appointment_id: "00000000-0000-0000-0000-000000000000", salon_id: salon.id, stars: 5 });
  kontrol("sahip tabloya yazamaz (42501)", yetkisiz(t4), JSON.stringify(t4.error));
  const t5 = await anon.from("appointment_ratings")
    .insert({ appointment_id: "00000000-0000-0000-0000-000000000000", salon_id: salon.id, stars: 5 });
  kontrol("anon tabloya yazamaz (42501)", yetkisiz(t5), JSON.stringify(t5.error));

  // 2) RPC'ler: anon ve authenticated çağıramaz
  const r1 = await puanla(anon, sahteJeton, 5);
  kontrol("anon rate_appointment_by_token çağıramaz (42501)", yetkisiz(r1), JSON.stringify(r1.error));
  const r2 = await puanla(A, sahteJeton, 5);
  kontrol("authenticated rate_appointment_by_token çağıramaz (42501)", yetkisiz(r2), JSON.stringify(r2.error));
  const g1 = await anon.rpc("get_appointment_by_token", { p_token: sahteJeton });
  kontrol("anon get_appointment_by_token çağıramaz (42501)", yetkisiz(g1), JSON.stringify(g1.error));
  const g2 = await A.rpc("get_appointment_by_token", { p_token: sahteJeton });
  kontrol("authenticated get_appointment_by_token çağıramaz (42501)", yetkisiz(g2), JSON.stringify(g2.error));

  // 3) Girdi doğrulama (service_role)
  const v1 = await puanla(admin, sahteJeton, 5);
  kontrol("bilinmeyen jeton NOT_FOUND", v1.error?.message === "NOT_FOUND", JSON.stringify(v1.error));
  const v2 = await puanla(admin, "abc", 5);
  kontrol("biçimsiz jeton NOT_FOUND", v2.error?.message === "NOT_FOUND", JSON.stringify(v2.error));
  const v3 = await puanla(admin, sahteJeton, 0);
  kontrol("0 yıldız INVALID_INPUT", v3.error?.message === "INVALID_INPUT", JSON.stringify(v3.error));
  const v4 = await puanla(admin, sahteJeton, 6);
  kontrol("6 yıldız INVALID_INPUT", v4.error?.message === "INVALID_INPUT", JSON.stringify(v4.error));

  // 4) Yaklaşan online randevu: işaretsiz, puanlanamaz
  const b = await admin.rpc("book_appointment", {
    p_service_ids: [sac], p_barber_id: null, p_starts_at: hedef.starts_at,
    p_customer_name: "Puan Test", p_customer_phone: "0532 777 66 20",
    p_consent_version: "test", p_notice_version: "test",
  });
  kontrol("yaklaşan online test randevusu alındı", !b.error, JSON.stringify(b.error));
  const jeton = b.data?.[0]?.manage_token;
  if (jeton) {
    olusan.push({ jeton });
    const p1 = await puanla(admin, jeton, 5);
    kontrol("işaretsiz (yaklaşan) randevu NOT_ATTENDED", p1.error?.message === "NOT_ATTENDED", JSON.stringify(p1.error));

    const d = await admin.rpc("get_appointment_by_token", { p_token: jeton });
    const x = d.data?.[0];
    kontrol("get: eski alanlar duruyor",
      !d.error && !!x && x.salon_slug === "demo-berber" && x.status === "confirmed" && x.changeable === true,
      JSON.stringify(d.error));
    kontrol("get: puan alanları (işaretsiz -> puanlanamaz)",
      !!x && x.attendance_marked_at === null && x.my_stars === null && x.rate_until === null &&
      x.edits_left === null && x.can_rate === false, JSON.stringify(x));

    // 5) İptal randevu puanlanamaz
    const c = await admin.rpc("cancel_appointment_by_token", { p_token: jeton });
    kontrol("test randevusu iptal edildi", !c.error, JSON.stringify(c.error));
    const p2 = await puanla(admin, jeton, 5);
    kontrol("iptal randevu NOT_ATTENDED", p2.error?.message === "NOT_ATTENDED", JSON.stringify(p2.error));
    const d2 = await admin.rpc("get_appointment_by_token", { p_token: jeton });
    kontrol("get: iptal randevu puanlanamaz",
      d2.data?.[0]?.rate_until === null && d2.data?.[0]?.can_rate === false, JSON.stringify(d2.error));
  }

  // 6) Telefon randevusu jeton döndürmez (puanlanamaz); panel_mark_attendance davranışı bozulmadı
  const tarih = new Date(Date.now() + 21 * 864e5).toISOString().slice(0, 10);
  const { data: fiyat } = await admin.from("barber_services").select("barber_id").eq("service_id", sac).limit(1);
  const t = await A.rpc("panel_add_appointment", {
    p_service_ids: [sac], p_barber_id: fiyat[0].barber_id, p_date: tarih, p_time: "05:00",
    p_customer_name: "Puan Telefon", p_customer_phone: "",
    p_consent_version: "t", p_notice_version: "t",
  });
  kontrol("telefon randevusu eklendi", !t.error, JSON.stringify(t.error));
  const tel = t.data?.[0];
  if (tel?.appointment_id) {
    olusan.push({ id: tel.appointment_id });
    kontrol("telefon randevusu jeton döndürmez", !("manage_token" in tel));
    const m = await A.rpc("panel_mark_attendance", { p_appointment_id: tel.appointment_id, p_attended: true });
    kontrol("panel_mark_attendance: başlamamış NOT_STARTED (m19 davranışı korunur)",
      m.error?.message === "NOT_STARTED", JSON.stringify(m.error));
  }
} finally {
  for (const o of olusan) {
    if (o.jeton) await admin.rpc("cancel_appointment_by_token", { p_token: o.jeton });
    if (o.id) await A.rpc("panel_cancel_appointment", { p_appointment_id: o.id });
  }
}

console.log(hata ? `${hata} test KALDI` : "Hepsi geçti");
console.log("Geçmiş tarihli maddeler için SQL Editor'da supabase/tests/m20_puan_gecmis_test.sql çalıştır.");
process.exit(hata ? 1 : 0);
