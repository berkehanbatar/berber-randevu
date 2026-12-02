// Migration 23: salon konumu (salons.maps_url, salons_maps_url_chk, panel_set_salon_location).
// Çalıştır:
// node --env-file=.env.local supabase/tests/m23_konum_test.mjs .env.demo-hesaplar.json
// A = demo-berber sahibi, B = başka salonun sahibi, Mehmet = demo-berber'in berber hesabı.
// Sonunda demo-berber'in eski adres/il/link değerleri geri yüklenir (service_role ile).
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
const kod = (r, k) => !!r.error && r.error.code === "P0001" && r.error.message === k;
const js = (r) => JSON.stringify(r.error ?? r.data);
async function giris(h) {
  const c = createClient(url, anahtar, { auth: { persistSession: false } });
  const { error } = await testGirisi(c, h.eposta);
  if (error) throw error;
  return c;
}

const A = await giris(hesap.A);
const B = await giris(hesap.B);
const M = await giris(hesap.Mehmet);

const me = await M.rpc("panel_me");
if (me.data?.[0]?.role !== "barber") throw new Error("Mehmet hesabı bir berbere bağlı değil; test atlandı");
const salonId = me.data[0].id;
const salonB = (await B.rpc("panel_me")).data?.[0]?.id;
if (!salonB || salonB === salonId) throw new Error("B'nin ayrı bir salonu yok; test atlandı");

const { data: eski, error: eskiHata } = await admin
  .from("salons")
  .select("slug, address, city, maps_url")
  .eq("id", salonId)
  .single();
if (eskiHata) throw eskiHata;
const { data: eskiB } = await admin.from("salons").select("address, city, maps_url").eq("id", salonB).single();

const kaydet = (c, salon, address, city, maps) =>
  c.rpc("panel_set_salon_location", { p_salon_id: salon, p_address: address, p_city: city, p_maps_url: maps });
const oku = async () =>
  (await admin.from("salons").select("address, city, maps_url").eq("id", salonId).single()).data;

const IYI = [
  "https://maps.app.goo.gl/AbC123",
  "https://maps.app.goo.gl/AbC123?g_st=ic",
  "https://www.google.com/maps/place/Demo+Berber/@41.0,29.0,15z/data=!3m1",
  "https://maps.google.com/?q=41.0,29.0",
  "https://google.com/maps/search/?api=1&query=demo",
  "https://www.google.com.tr/maps/place/Demo",
  "https://goo.gl/maps/AbC123",
];
const KOTU = [
  "javascript:alert(1)",
  "http://maps.app.goo.gl/AbC123",
  "https://google.com.evil.tr/maps",
  "https://evil.com/@google.com/maps",
  "https://maps.app.goo.gl.evil.com/x",
  "https://maps.app.goo.gl/Ab C123",
  "https://maps.app.goo.gl/AbC\n123",
  "https://maps.google.com@evil.com/",
  "https://maps.google.com.evil.com/",
  "https://www.google.com/mapsevil",
  "https://www.google.com/search?q=maps",
  "https://evilgoogle.com/maps",
  "https://goo.gl/AbC123",
  "https://maps.google.com:8080/",
  "https://maps.google.com\\@evil.com/",
  "HTTPS://maps.app.goo.gl/AbC123",
  "https://maps.app.goo.gl/" + "a".repeat(480),
  "https://www.google.com/maps/../url?q=https://evil.com",
  "https://www.google.com/maps/%2e%2e/url?q=x",
  "https://www.google.com/maps/%2E%2E/url?q=x",
  "https://www.google.com/maps/x%2Fy",
  "https://www.google.com/maps/x%5cy",
  "https://maps.google.com/url?q=https://evil.com",
  "https://maps.app.goo.gl/?link=https://evil.com",
  "https://maps.app.goo.gl/AbC/x",
  "https://maps.app.goo.gl/Ab1",
  "https://goo.gl/maps/?link=x",
  "https://maps.app.goo.gl/AbC123" + String.fromCharCode(0xa0),
  "https://maps.app.goo.gl/AbC" + String.fromCharCode(0x200b) + "123",
  "https://maps.app.goo.gl/AbC" + String.fromCharCode(0xfeff) + "123",
  "https://maps.app.goo.gl/AbC" + String.fromCharCode(0x3000) + "123",
];

// 0) Uygulama doğrulayıcısı (src/lib/harita-linki.ts) aynı listelerle: veritabanından sapma kontrolü.
// Node tür ayıklamasıyla .ts doğrudan içe aktarılır (dosya bağımlılıksız).
const { haritaLinkiGecerli } = await import("../../src/lib/harita-linki.ts");
for (const link of IYI) kontrol(`JS iyi link kabul: ${link.slice(0, 60)}`, haritaLinkiGecerli(link));
for (const link of KOTU) kontrol(`JS kötü link reddeder: ${JSON.stringify(link).slice(0, 60)}`, !haritaLinkiGecerli(link));

try {
  // 1) Sahip kaydeder ve okur
  const r1 = await kaydet(A, salonId, "  Test Cad.   No: 1  ", "  Test İl  ", "https://maps.app.goo.gl/AbC123");
  kontrol("sahip konumu kaydeder", !r1.error && ["changed", "city_changed"].includes(r1.data), js(r1));
  let s = await oku();
  kontrol(
    "btrim + iç boşluk teke iner",
    s.address === "Test Cad. No: 1" && s.city === "Test İl" && s.maps_url === "https://maps.app.goo.gl/AbC123",
    JSON.stringify(s),
  );
  const r1b = await kaydet(A, salonId, "Test Cad. No: 1", "Test İl", "https://maps.app.goo.gl/AbC123");
  kontrol("aynı değerler unchanged", !r1b.error && r1b.data === "unchanged", js(r1b));
  const r1c = await kaydet(A, salonId, "Test Cad. No: 1", "Test İl", "https://maps.app.goo.gl/XyZ9");
  kontrol("il aynı, link değişti -> changed", !r1c.error && r1c.data === "changed", js(r1c));
  const r1d = await kaydet(A, salonId, "Test Cad. No: 1", "Test İl 2", "https://maps.app.goo.gl/XyZ9");
  kontrol("il değişti -> city_changed", !r1d.error && r1d.data === "city_changed", js(r1d));

  const ao = await A.from("salons").select("maps_url").eq("id", salonId).single();
  kontrol("sahip maps_url okur", !ao.error && ao.data.maps_url === "https://maps.app.goo.gl/XyZ9", js(ao));

  // 2) anon vitrinden okur (kolon yetkisi) ama yazamaz
  const an = await anon.from("salons").select("slug, maps_url").eq("id", salonId).maybeSingle();
  kontrol("anon maps_url okur", !an.error && an.data?.maps_url === "https://maps.app.goo.gl/XyZ9", js(an));
  kontrol("anon RPC çağıramaz", yetkisiz(await kaydet(anon, salonId, "x", "Ankara", null)));

  // 3) Boş link/adres -> NULL
  const r2 = await kaydet(A, salonId, "   ", "Test İl", "   ");
  kontrol("boş adres/link kabul", !r2.error, js(r2));
  s = await oku();
  kontrol("boş adres/link NULL olur", s.address === null && s.maps_url === null, JSON.stringify(s));

  // 4) Yetki: berber hesabı ve başka salonun sahibi
  kontrol("berber hesabı reddedilir (NOT_OWNER)", kod(await kaydet(M, salonId, "x", "Ankara", null), "NOT_OWNER"));
  kontrol("başka salonun sahibi reddedilir (NOT_OWNER)", kod(await kaydet(B, salonId, "x", "Ankara", null), "NOT_OWNER"));
  kontrol("salon kimliği null reddedilir", kod(await kaydet(A, null, "x", "Ankara", null), "NOT_OWNER"));
  const sB = (await admin.from("salons").select("address, city, maps_url").eq("id", salonB).single()).data;
  kontrol("B'nin salonu değişmedi", JSON.stringify(sB) === JSON.stringify(eskiB), JSON.stringify(sB));

  // 5) Doğrudan yazım: maps_url ve city'ye update yetkisi yok
  kontrol(
    "sahip maps_url'i doğrudan yazamaz",
    yetkisiz(await A.from("salons").update({ maps_url: "https://maps.app.goo.gl/x" }).eq("id", salonId).select("id")),
  );
  kontrol(
    "anon maps_url'i doğrudan yazamaz",
    yetkisiz(await anon.from("salons").update({ maps_url: "https://maps.app.goo.gl/x" }).eq("id", salonId)),
  );

  // 6) Girdi sınırları
  kontrol("il boş reddedilir", kod(await kaydet(A, salonId, "x", "   ", null), "INVALID_CITY"));
  kontrol("il null reddedilir", kod(await kaydet(A, salonId, "x", null, null), "INVALID_CITY"));
  kontrol("il 1 karakter reddedilir", kod(await kaydet(A, salonId, "x", "A", null), "INVALID_CITY"));
  kontrol("il 61 karakter reddedilir", kod(await kaydet(A, salonId, "x", "A".repeat(61), null), "INVALID_CITY"));
  kontrol("adres 301 karakter reddedilir", kod(await kaydet(A, salonId, "a".repeat(301), "Ankara", null), "INVALID_ADDRESS"));
  const r3 = await kaydet(A, salonId, "a".repeat(300), "A".repeat(60), null);
  kontrol("sınırda adres 300 / il 60 kabul", !r3.error, js(r3));

  // 7) Kötü linkler (RPC) ve CHECK (service_role doğrudan yazım; RPC'yi atlar)
  for (const link of KOTU) {
    kontrol(`kötü link reddedilir: ${JSON.stringify(link).slice(0, 60)}`, kod(await kaydet(A, salonId, "x", "Ankara", link), "INVALID_MAPS_URL"));
    const d = await admin.from("salons").update({ maps_url: link }).eq("id", salonId);
    kontrol(`CHECK da reddeder: ${JSON.stringify(link).slice(0, 60)}`, d.error?.code === "23514", js(d));
  }

  // 8) İyi linkler
  for (const link of IYI) {
    const r = await kaydet(A, salonId, "x", "Ankara", link);
    s = await oku();
    kontrol(`iyi link kabul: ${link.slice(0, 60)}`, !r.error && s.maps_url === link, js(r));
  }
  const r4 = await kaydet(A, salonId, "x", "Ankara", "  https://maps.app.goo.gl/AbC123  ");
  kontrol("link btrim'lenir", !r4.error && (await oku()).maps_url === "https://maps.app.goo.gl/AbC123", js(r4));
} finally {
  const g = await admin
    .from("salons")
    .update({ address: eski.address, city: eski.city, maps_url: eski.maps_url })
    .eq("id", salonId)
    .select("address, city, maps_url")
    .single();
  kontrol(
    "eski adres/il/link geri yüklendi",
    !g.error && g.data.address === eski.address && g.data.city === eski.city && g.data.maps_url === eski.maps_url,
    js(g),
  );
}

console.log(hata ? `${hata} test KALDI` : "Hepsi geçti");
console.log("Not: panel/salon sayfası önbelleği birkaç dakika eski konumu gösterebilir (SALON_ETIKETI).");
process.exit(hata ? 1 : 0);
