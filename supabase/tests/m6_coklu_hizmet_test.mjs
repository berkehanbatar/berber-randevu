// Migration 6 testi: çoklu hizmet + berber fiyatı (DB düzeyi)
// Çalıştırma: node supabase/tests/m6_coklu_hizmet_test.mjs <hesaplar.json>
// Demo salonda fiyatları geçici değiştirir ve geri koyar; bir test randevusu alıp iptal eder.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const PROJE = fileURLToPath(new URL("../../", import.meta.url));
process.loadEnvFile(PROJE + ".env.local");
const { createClient } = createRequire(PROJE + "package.json")("@supabase/supabase-js");
const hesap = JSON.parse(readFileSync(process.argv[2], "utf8"));
const yeni = (k) => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, k, { auth: { persistSession: false } });
const anon = yeni(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const servis = yeni(process.env.SUPABASE_SERVICE_ROLE_KEY);
const A = yeni(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
await A.auth.signInWithPassword({ email: hesap.A.eposta, password: hesap.A.sifre });
const B = yeni(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
await B.auth.signInWithPassword({ email: hesap.B.eposta, password: hesap.B.sifre });

let hata = 0;
const k = (ad, kosul, ek = "") => { console.log((kosul ? "GEÇTİ " : "KALDI ") + ad + (kosul ? "" : "  " + ek)); if (!kosul) hata++; };

const { data: s } = await anon.from("salons").select("id").eq("slug", "demo-berber").single();
const { data: hz } = await anon.from("services").select("id, name, category_id").eq("salon_id", s.id).eq("active", true);
const { data: br } = await anon.from("barbers").select("id, name").eq("salon_id", s.id).eq("active", true);
const sac = hz.find((x) => x.name === "Saç kesimi").id;
const sakal = hz.find((x) => x.name === "Sakal tıraşı").id;
const ahmet = br.find((x) => x.name === "Ahmet").id;
const mehmet = br.find((x) => x.name === "Mehmet").id;
k("anon kategori okur", (await anon.from("service_categories").select("id")).data?.length === 6); // 5 + Paket (migration 9)
k("anon hizmet kategorisini okur", hz.every((x) => x.category_id));
const f = await anon.from("barber_services").select("barber_id, service_id, price");
k("anon berber fiyatlarını okur", f.data?.length >= 6, JSON.stringify(f.error));

// A: Ahmet sakala 250, Mehmet sakal yapmıyor
let r = await A.from("barber_services").update({ price: 250 }).eq("barber_id", ahmet).eq("service_id", sakal).select("price");
k("A berber fiyatını değiştirir", r.data?.length === 1, JSON.stringify(r.error));
r = await A.from("barber_services").delete().eq("barber_id", mehmet).eq("service_id", sakal).select("service_id");
k("A berberin hizmetini kapatır", r.data?.length === 1, JSON.stringify(r.error));
r = await B.from("barber_services").update({ price: 1 }).eq("barber_id", ahmet).select("price");
k("B demo fiyatını değiştiremez", !r.error && r.data.length === 0, JSON.stringify(r));
r = await anon.from("barber_services").update({ price: 1 }).eq("barber_id", ahmet).select("price");
k("anon fiyat yazamaz", !!r.error || r.data.length === 0, JSON.stringify(r));

const gun = "2026-12-02";
r = await anon.rpc("available_slots", { p_service_ids: [sac, sakal], p_date: gun });
const berberler = new Set((r.data ?? []).map((x) => x.barber_id));
k("saç+sakal: yalnız Ahmet çıkar", berberler.has(ahmet) && !berberler.has(mehmet), JSON.stringify([...berberler]));
r = await anon.rpc("available_slots", { p_service_ids: [sac], p_date: gun });
k("yalnız saç: Mehmet de çıkar", (r.data ?? []).some((x) => x.barber_id === mehmet));
r = await anon.rpc("available_slots", { p_service_ids: [sac, sac, sac, sac, sac, sakal], p_date: gun });
k("tekrarlar tekilleşir", (r.data ?? []).length > 0);
r = await anon.rpc("available_slots", { p_service_ids: [], p_date: gun });
k("boş liste boş döner", !r.error && r.data.length === 0);

// Online randevu (service_role ile, Turnstile sunucuda)
const saat = (await anon.rpc("available_slots", { p_service_ids: [sac, sakal], p_date: gun })).data[3].starts_at;
r = await servis.rpc("book_appointment", {
  p_service_ids: [sac, sakal], p_barber_id: null, p_starts_at: saat, p_customer_name: "Pilot Çoklu",
  p_customer_phone: "0532 999 88 77", p_customer_email: "", p_consent_version: "t", p_notice_version: "t",
});
k("çoklu hizmet randevusu alınır", !r.error && r.data?.[0]?.assigned_barber_id === ahmet, JSON.stringify(r.error ?? r.data));
const jeton = r.data?.[0]?.manage_token;
const d = (await servis.rpc("get_appointment_by_token", { p_token: jeton })).data?.[0];
k("detayda hizmetler ve toplam fiyat", d?.service_name?.includes("Sakal") && Number(d?.price) === 550, JSON.stringify(d));
k("bitiş 30 dk", Date.parse(d.ends_at) - Date.parse(d.starts_at) === 30 * 60000);
const as = await A.from("appointment_services").select("name, price").eq("appointment_id", d.appointment_id);
k("A randevu hizmetlerini görür", as.data?.length === 2, JSON.stringify(as));
const asB = await B.from("appointment_services").select("name").eq("appointment_id", d.appointment_id);
k("B randevu hizmetlerini göremez", !asB.error && asB.data.length === 0);

// Fiyat sonradan değişince eski randevu etkilenmez
await A.from("barber_services").update({ price: 999 }).eq("barber_id", ahmet).eq("service_id", sakal);
const d2 = (await servis.rpc("get_appointment_by_token", { p_token: jeton })).data?.[0];
k("fiyat değişikliği eski randevuyu etkilemez", Number(d2.price) === 550);

// Panel: Mehmet'e saç+sakal yazılamaz
r = await A.rpc("panel_add_appointment", {
  p_service_ids: [sac, sakal], p_barber_id: mehmet, p_date: gun, p_time: "21:30",
  p_customer_name: "Panel Çoklu", p_customer_phone: "", p_customer_email: "", p_consent_version: "t", p_notice_version: "t",
});
k("hizmeti yapmayan berbere yazılmaz", r.error?.message === "BARBER_NOT_OFFERING", JSON.stringify(r.error));
r = await B.rpc("panel_add_appointment", {
  p_service_ids: [sac], p_barber_id: ahmet, p_date: gun, p_time: "21:30",
  p_customer_name: "Sızma", p_customer_phone: "", p_customer_email: "", p_consent_version: "t", p_notice_version: "t",
});
k("B panel_add NOT_OWNER", r.error?.message === "NOT_OWNER", JSON.stringify(r.error));

// temizlik: fiyatları geri al, pilot randevuyu iptal et
await A.from("barber_services").update({ price: 150 }).eq("barber_id", ahmet).eq("service_id", sakal);
await A.from("barber_services").insert({ barber_id: mehmet, service_id: sakal, salon_id: s.id, price: 150 });
await servis.rpc("cancel_appointment_by_token", { p_token: jeton });
console.log(hata ? `${hata} KALDI` : "HEPSİ GEÇTİ");
process.exit(hata ? 1 : 0);
