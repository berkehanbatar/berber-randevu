// Migration 19: gelme işareti (panel_mark_attendance). Çalıştır:
// node --env-file=.env.local supabase/tests/m19_geldi_test.mjs .env.demo-hesaplar.json
// A = demo-berber sahibi, B = başka salonun sahibi, Mehmet = demo-berber'in berber hesabı.
//
// API geçmiş tarihli randevu yaratmaya izin vermez (panel_add_appointment ve book_appointment
// PAST_TIME verir; service_role'ün appointments üzerinde yazma yetkisi yok). Bu yüzden bu betik
// yaklaşan randevularla yetki, "başlamamış", iptal ve yetki (GRANT) maddelerini sınar.
// Geçmiş tarihli maddeler (sahip işaretler, düzeltme, berber kendi randevusu, 7 gün sınırı)
// tarih kaydırmalı satırlarla m19_geldi_gecmis_test.sql içinde (SQL Editor, sonunda geri alınır).
// Oluşan test randevuları sonunda iptal edilir.
import { testGirisi } from "./_oturum.mjs";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = createClient(url, anahtar, { auth: { persistSession: false } });
const hesap = JSON.parse(readFileSync(process.argv[2], "utf8"));

let hata = 0;
const kontrol = (ad, kosul, ek = "") => {
  console.log((kosul ? "GEÇTİ " : "KALDI ") + ad + (kosul || !ek ? "" : "  " + ek));
  if (!kosul) hata++;
};
async function giris(h) {
  const c = createClient(url, anahtar, { auth: { persistSession: false } });
  const { error } = await testGirisi(c, h.eposta);
  if (error) throw error;
  return c;
}
const isaretle = (c, id, geldi) => c.rpc("panel_mark_attendance", { p_appointment_id: id, p_attended: geldi });

const A = await giris(hesap.A);
const B = await giris(hesap.B);
const M = await giris(hesap.Mehmet);

const me = await M.rpc("panel_me");
const mehmetId = me.data?.[0]?.role === "barber" ? me.data[0].barber_id : null;
if (!mehmetId) throw new Error("Mehmet hesabı bir berbere bağlı değil; test atlandı");
const salonId = me.data[0].id;
const { data: berberler } = await admin.from("barbers").select("id").eq("salon_id", salonId).eq("active", true);
const ahmetId = berberler.find((b) => b.id !== mehmetId)?.id;
if (!ahmetId) throw new Error("İkinci aktif berber yok; test atlandı");
const hizmetBul = async (id) =>
  (await admin.from("barber_services").select("service_id").eq("barber_id", id).limit(1).single()).data.service_id;
const [hM, hA] = [await hizmetBul(mehmetId), await hizmetBul(ahmetId)];

// Yaklaşan telefon randevuları (çalışma saati dışı 05:00, panelde serbest)
const tarih = new Date(Date.now() + 21 * 864e5).toISOString().slice(0, 10);
const ekle = (c, berber, hizmet, saat) =>
  c.rpc("panel_add_appointment", {
    p_service_ids: [hizmet], p_barber_id: berber, p_date: tarih, p_time: saat,
    p_customer_name: "Geldi Test", p_customer_phone: "",
    p_consent_version: "t", p_notice_version: "t",
  });

const olusan = [];
try {
  // 1) Yetkiler: anon ve service_role çağıramaz
  const sahte = "00000000-0000-0000-0000-000000000000";
  const an = await isaretle(anon, sahte, true);
  kontrol("anon EXECUTE alamaz", !!an.error && an.error.code === "42501", JSON.stringify(an.error));
  const sr = await isaretle(admin, sahte, true);
  kontrol("service_role EXECUTE alamaz", !!sr.error && sr.error.code === "42501", JSON.stringify(sr.error));

  const rA = await ekle(A, ahmetId, hA, "05:00");
  kontrol("sahip Ahmet'e yaklaşan randevu ekler", !rA.error, JSON.stringify(rA.error));
  const rM = await ekle(M, mehmetId, hM, "05:00");
  kontrol("Mehmet kendine yaklaşan randevu ekler", !rM.error, JSON.stringify(rM.error));
  const idA = rA.data?.[0]?.appointment_id;
  const idM = rM.data?.[0]?.appointment_id;
  if (idA) olusan.push(idA);
  if (idM) olusan.push(idM);

  if (idA && idM) {
    // 2) Başlamamış randevu reddedilir (sahip ve berber)
    const s1 = await isaretle(A, idA, true);
    kontrol("sahip: başlamamış randevu NOT_STARTED", s1.error?.message === "NOT_STARTED", JSON.stringify(s1.error));
    const s2 = await isaretle(M, idM, false);
    kontrol("berber: kendi başlamamış randevusu NOT_STARTED", s2.error?.message === "NOT_STARTED", JSON.stringify(s2.error));

    // 3) Yetkisiz: başka salonun sahibi ve başka berberin randevusu (zaman kontrolünden önce reddedilir)
    const b1 = await isaretle(B, idA, true);
    kontrol("başka salonun sahibi işaretleyemez", b1.error?.message === "NOT_CHANGEABLE", JSON.stringify(b1.error));
    const m1 = await isaretle(M, idA, true);
    kontrol("berber başkasının randevusunu işaretleyemez", m1.error?.message === "NOT_CHANGEABLE", JSON.stringify(m1.error));
    const yok = await isaretle(A, sahte, true);
    kontrol("olmayan randevu NOT_CHANGEABLE", yok.error?.message === "NOT_CHANGEABLE", JSON.stringify(yok.error));
    const bos = await A.rpc("panel_mark_attendance", { p_appointment_id: idA, p_attended: null });
    kontrol("p_attended null INVALID_INPUT", bos.error?.message === "INVALID_INPUT", JSON.stringify(bos.error));

    // 4) İptal randevu reddedilir
    const ip = await A.rpc("panel_cancel_appointment", { p_appointment_id: idM });
    kontrol("test randevusu iptal edildi", !ip.error, JSON.stringify(ip.error));
    const c1 = await isaretle(A, idM, true);
    kontrol("iptal randevu NOT_CHANGEABLE", c1.error?.message === "NOT_CHANGEABLE", JSON.stringify(c1.error));

    // 5) Sütun yetkileri: işaret anı okunur, işaretleyen okunmaz, doğrudan yazılamaz
    const g1 = await A.from("appointments").select("id, status, attendance_marked_at").eq("id", idA);
    kontrol("sahip attendance_marked_at okur (işaretsiz NULL)", !g1.error && g1.data.length === 1 && g1.data[0].attendance_marked_at === null, JSON.stringify(g1.error));
    const g2 = await A.from("appointments").select("attendance_marked_by").eq("id", idA);
    kontrol("attendance_marked_by panele kapalı (42501)", g2.error?.code === "42501", JSON.stringify(g2.error));
    const g3 = await M.from("appointments").select("attendance_marked_by").eq("id", idA);
    kontrol("attendance_marked_by berbere kapalı (42501)", g3.error?.code === "42501", JSON.stringify(g3.error));
    const u1 = await A.from("appointments").update({ status: "completed" }).eq("id", idA).select("id");
    kontrol("durum doğrudan UPDATE ile yazılamaz (42501)", u1.error?.code === "42501", JSON.stringify(u1.error));
    const g4 = await anon.from("appointments").select("attendance_marked_at").limit(1);
    kontrol("anon attendance_marked_at okuyamaz (42501)", g4.error?.code === "42501", JSON.stringify(g4.error));
  }
} finally {
  for (const id of olusan) await A.rpc("panel_cancel_appointment", { p_appointment_id: id });
}

console.log(hata ? `${hata} test KALDI` : "Hepsi geçti");
console.log("Geçmiş tarihli maddeler için SQL Editor'da supabase/tests/m19_geldi_gecmis_test.sql çalıştır.");
process.exit(hata ? 1 : 0);
