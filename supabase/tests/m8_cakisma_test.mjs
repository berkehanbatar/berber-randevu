// Migration 8: hizmet çakışması kilidi. Çalıştır: node --env-file=.env.local supabase/tests/m8_cakisma_test.mjs
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY);

let hata = 0;
const kontrol = (ad, kosul) => {
  console.log((kosul ? "GEÇTİ " : "KALDI ") + ad);
  if (!kosul) hata++;
};

const { data: salon } = await anon.from("salons").select("id").eq("slug", "demo-berber").single();
const { data: hizmetler } = await anon.from("services").select("id, name").eq("salon_id", salon.id);
const id = (ad) => hizmetler.find((h) => h.name === ad).id;
const yarin = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

// 1) anon çakışma çiftlerini okuyabilir
const c = await anon.from("service_conflicts").select("service_a, service_b").eq("salon_id", salon.id);
kontrol("anon çakışmaları okur", !c.error && c.data.length >= 2);

// 2) anon yazamaz
const y = await anon.from("service_conflicts").insert({ salon_id: salon.id, service_a: id("Saç kesimi"), service_b: id("Buhar bakımı") });
kontrol("anon çakışma ekleyemez", !!y.error);

// 3) anon panel fonksiyonunu çağıramaz
const p = await anon.rpc("panel_set_service_conflicts", { p_service_id: id("Saç kesimi"), p_other_ids: [] });
kontrol("anon panel_set_service_conflicts çağıramaz", !!p.error);

// 4) çakışan seçim veritabanında reddedilir
const k = await anon.rpc("available_slots", { p_service_ids: [id("Saç kesimi"), id("Saç + sakal")], p_date: yarin, p_barber_id: null });
kontrol("Saç kesimi + Saç + sakal reddedilir (SERVICE_CONFLICT)", k.error?.message === "SERVICE_CONFLICT");
const k2 = await anon.rpc("available_slots", { p_service_ids: [id("Sakal tıraşı"), id("Saç + sakal")], p_date: yarin, p_barber_id: null });
kontrol("Sakal tıraşı + Saç + sakal reddedilir", k2.error?.message === "SERVICE_CONFLICT");

// 5) çakışmayan seçim çalışır
const u = await anon.rpc("available_slots", { p_service_ids: [id("Saç kesimi"), id("Sakal tıraşı")], p_date: yarin, p_barber_id: null });
kontrol("Saç kesimi + Sakal tıraşı serbest", !u.error);

// 6) randevu alma da reddeder (service_role, sunucu yolu)
const b = await admin.rpc("book_appointment", {
  p_service_ids: [id("Saç kesimi"), id("Saç + sakal")],
  p_barber_id: null,
  p_starts_at: `${yarin}T10:00:00+03:00`,
  p_customer_name: "Test Kişi",
  p_customer_phone: "05551112233",
  p_customer_email: "test@berber.test",
  p_consent_version: "test",
  p_notice_version: "test",
});
kontrol("book_appointment çakışmayı reddeder", b.error?.message === "SERVICE_CONFLICT");

console.log(hata ? `${hata} test kaldı` : "Hepsi geçti");
process.exit(hata ? 1 : 0);
