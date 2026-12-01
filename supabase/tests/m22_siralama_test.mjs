// Migration 22: aylık sıralama yetki maddeleri (API üzerinden; veri yazmaz). Çalıştır:
// node --env-file=.env.local supabase/tests/m22_siralama_test.mjs .env.demo-hesaplar.json
// A = demo-berber sahibi (panel oturumu).
// Sıralama hesabı (Bayes, eşik, tekilleştirme, ay sınırı, idempotent, cron) SQL Editor'da
// supabase/tests/m22_siralama_gecmis_test.sql içinde (sonunda geri alınır).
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
const js = (r) => JSON.stringify(r.error ?? r.data);
async function giris(h) {
  const c = createClient(url, anahtar, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email: h.eposta, password: h.sifre });
  if (error) throw error;
  return c;
}
const A = await giris(hesap.A);

const PODYUM_ALANLARI = ["ay", "city", "id", "n", "name", "ortalama", "sira", "slug"];
const KART_ALANLARI = ["address", "avg_stars", "card_photo_path", "city", "id", "n", "name", "slug"];
const alanlar = (o) => Object.keys(o).sort().join(",");

// 1) monthly_podium: anon ve oturum okur; yalnız beklenen alanlar, en çok 3 satır, sıra 1..n
for (const [ad, c] of [["anon", anon], ["oturum", A]]) {
  const r = await c.rpc("monthly_podium");
  kontrol(`${ad} monthly_podium çağırır`, !r.error && Array.isArray(r.data), js(r));
  if (!r.error) {
    kontrol(`${ad} podyum en çok 3 satır`, r.data.length <= 3, String(r.data.length));
    kontrol(
      `${ad} podyum alanları (kişisel veri yok)`,
      r.data.every((s) => alanlar(s) === PODYUM_ALANLARI.join(",")),
      js(r),
    );
    kontrol(`${ad} podyum sırası 1..n`, r.data.every((s, i) => s.sira === i + 1), js(r));
  }
}
const il = await anon.rpc("monthly_podium", { p_city: "İstanbul" });
kontrol("anon il podyumu çağırır", !il.error && Array.isArray(il.data), js(il));

// 2) salon_monthly_rank tablosu hiçbir role açık değil (RLS + yetki yok)
kontrol("anon tabloyu okuyamaz", yetkisiz(await anon.from("salon_monthly_rank").select("*").limit(1)));
kontrol("oturum tabloyu okuyamaz", yetkisiz(await A.from("salon_monthly_rank").select("*").limit(1)));
kontrol("service_role tabloyu okuyamaz", yetkisiz(await admin.from("salon_monthly_rank").select("*").limit(1)));
kontrol(
  "anon tabloya yazamaz",
  !!(await anon.from("salon_monthly_rank").insert({ ay: "2021-03-01", salon_id: crypto.randomUUID() })).error,
);

// 3) snapshot_monthly_ranking yalnız service_role (burada çağrılmaz: gerçek görüntüyü yazar)
kontrol("anon snapshot çalıştıramaz", yetkisiz(await anon.rpc("snapshot_monthly_ranking", { p_ay: "2021-03-01" })));
kontrol("oturum snapshot çalıştıramaz", yetkisiz(await A.rpc("snapshot_monthly_ranking", { p_ay: "2021-03-01" })));

// 4) İç fonksiyon dışarı kapalı
const icArg = { p_bas: "2021-01-01T00:00:00Z", p_son: "2021-02-01T00:00:00Z" };
const reddedildi = (r) => !!r.error && ["42501", "PGRST202"].includes(r.error.code);
for (const [ad, c] of [["anon", anon], ["oturum", A], ["service_role", admin]]) {
  const r = await c.rpc("_sayilan_puanlar", icArg);
  kontrol(`${ad} _sayilan_puanlar çağıramaz`, reddedildi(r), js(r));
  const cr = await c.rpc("cron_monthly_ranking", {});
  kontrol(`${ad} cron_monthly_ranking çağıramaz`, reddedildi(cr), js(cr));
}
kontrol("anon refresh_salon_rating_stats çağıramaz", yetkisiz(await anon.rpc("refresh_salon_rating_stats")));
kontrol("oturum refresh_salon_rating_stats çağıramaz", yetkisiz(await A.rpc("refresh_salon_rating_stats")));
kontrol("anon salon_rating_stats okuyamaz", yetkisiz(await anon.from("salon_rating_stats").select("*").limit(1)));
kontrol("service_role salon_rating_stats okuyamaz", yetkisiz(await admin.from("salon_rating_stats").select("*").limit(1)));

// 5) salon_cards: yeni alanlar; puan en az 5 tekil yoksa ikisi de null
const k = await anon.rpc("salon_cards");
kontrol("anon salon_cards çağırır", !k.error && Array.isArray(k.data), js(k));
if (!k.error) {
  kontrol("kart alanları", k.data.every((s) => alanlar(s) === KART_ALANLARI.join(",")), js(k));
  kontrol(
    "kart puanı: ya ikisi null ya n >= 10 ve 1–5 arası",
    k.data.every(
      (s) =>
        (s.avg_stars === null && s.n === null) ||
        (s.n >= 10 && Number(s.avg_stars) >= 1 && Number(s.avg_stars) <= 5),
    ),
    js(k),
  );
}

// 6) Pasif salon podyumda ve kartta görünmez (service_role salons tablosunu okur, m3)
const { data: salonlar, error: sHata } = await admin.from("salons").select("id, active");
if (sHata) throw sHata;
const aktif = new Set(salonlar.filter((s) => s.active).map((s) => s.id));
const pasifVar = salonlar.some((s) => !s.active);
const podyumTum = (await anon.rpc("monthly_podium")).data ?? [];
kontrol("podyumda pasif salon yok", podyumTum.every((s) => aktif.has(s.id)), js({ data: podyumTum }));
kontrol("kartlarda pasif salon yok", (k.data ?? []).every((s) => aktif.has(s.id)));
kontrol("kartlar tüm aktif salonları içerir", (k.data ?? []).length === aktif.size, `${k.data?.length} / ${aktif.size}`);
if (!pasifVar) console.log("NOT: veritabanında pasif salon yok; pasif madde SQL testinde (m22_siralama_gecmis_test.sql) sınanır.");

console.log(hata ? `${hata} test KALDI` : "Hepsi geçti");
console.log("Sıralama hesabı ve cron için SQL Editor'da supabase/tests/m22_siralama_gecmis_test.sql çalıştır.");
process.exit(hata ? 1 : 0);
