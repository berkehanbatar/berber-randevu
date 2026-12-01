// Migration 18: slot_grid (dolu saatler de döner). Çalıştır:
// node --env-file=.env.local supabase/tests/m18_saat_izgarasi_test.mjs
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY);

let hata = 0;
const kontrol = (ad, kosul) => {
  console.log((kosul ? "GEÇTİ " : "KALDI ") + ad);
  if (!kosul) hata++;
};

const { data: salon } = await anon.from("salons").select("id, timezone").eq("slug", "demo-berber").single();
const { data: hizmetler } = await anon.from("services").select("id, name").eq("salon_id", salon.id);
const sac = hizmetler.find((h) => h.name === "Saç kesimi").id;

// Önümüzdeki 7 günde iki berberin de boş saati olan ilk gün
let gun, berber, izgara;
for (let i = 1; i <= 7 && !gun; i++) {
  const g = new Date(Date.now() + i * 86400000).toISOString().slice(0, 10);
  const r = await anon.rpc("slot_grid", { p_service_ids: [sac], p_date: g, p_barber_id: null });
  if (!r.error && r.data.some((x) => x.available)) {
    gun = g;
    izgara = r.data;
  }
}
kontrol("anon slot_grid çağırabilir ve boş gün bulundu", !!gun);

// 1) Boş saatler eski available_slots ile birebir aynı
const eski = await anon.rpc("available_slots", { p_service_ids: [sac], p_date: gun, p_barber_id: null });
const eskiSet = new Set(eski.data.map((x) => Date.parse(x.starts_at)));
const yeniBos = new Set(izgara.filter((x) => x.available).map((x) => Date.parse(x.starts_at)));
kontrol(
  "boş saatler available_slots ile aynı",
  eskiSet.size === yeniBos.size && [...eskiSet].every((t) => yeniBos.has(t)),
);

// 2) Tek berberli ızgarada randevu alınan saat dolu döner, sonra yine boş
const tek = await anon.rpc("slot_grid", { p_service_ids: [sac], p_date: gun, p_barber_id: null });
const { data: fiyat } = await anon.from("barber_services").select("barber_id").eq("service_id", sac).limit(1);
berber = fiyat[0].barber_id;
const once = await anon.rpc("slot_grid", { p_service_ids: [sac], p_date: gun, p_barber_id: berber });
const hedef = once.data.find((x) => x.available);
kontrol("seçilen berberde boş saat var", !!hedef && !!tek.data);

const r = await admin.rpc("book_appointment", {
  p_service_ids: [sac],
  p_barber_id: berber,
  p_starts_at: hedef.starts_at,
  p_customer_name: "Izgara Test",
  p_customer_phone: "0532 777 66 55",
  p_consent_version: "test",
  p_notice_version: "test",
});
kontrol("test randevusu alındı", !r.error);
const randevuId = r.data?.[0]?.appointment_id;

try {
  const sonra = await anon.rpc("slot_grid", { p_service_ids: [sac], p_date: gun, p_barber_id: berber });
  const ayni = sonra.data.find((x) => Date.parse(x.starts_at) === Date.parse(hedef.starts_at));
  kontrol("randevulu saat ızgarada kalır ama dolu (available=false)", !!ayni && ayni.available === false);
  kontrol("ızgara kişisel veri döndürmez (yalnız starts_at, available)", Object.keys(ayni).sort().join() === "available,starts_at");

  // 3) Geçmiş saat dönmez
  const bugun = await anon.rpc("slot_grid", {
    p_service_ids: [sac],
    p_date: new Date().toISOString().slice(0, 10),
    p_barber_id: null,
  });
  kontrol("geçmiş saat dönmez", !bugun.error && bugun.data.every((x) => Date.parse(x.starts_at) > Date.now()));

  // 4) Geçersiz/çakışan hizmet listesi hata ya da boş sonuç verir (sızıntı yok)
  const bos = await anon.rpc("slot_grid", { p_service_ids: [], p_date: gun, p_barber_id: null });
  kontrol("boş hizmet listesi boş döner", !bos.error && bos.data.length === 0);
} finally {
  // Temizlik: service_role randevu tablosunu okuyamaz/silemez (KVKK yetkileri);
  // randevu kendi yönetim jetonuyla iptal edilir, saat yeniden boşa çıkar.
  const jeton = r.data?.[0]?.manage_token;
  if (randevuId && jeton) {
    const d = await admin.rpc("cancel_appointment_by_token", { p_token: jeton });
    kontrol("test randevusu iptal edildi", !d.error);
  }
}

console.log(hata ? `${hata} KONTROL KALDI` : "Hepsi geçti");
process.exit(hata ? 1 : 0);
