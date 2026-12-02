// Migration 21: ana sayfa kart fotoğrafı (salons.card_barber_id, sahip + berber kart onayı,
// salon_cards, panel_set_card_barber, panel_card_barbers, panel_set_my_card_consent,
// panel_my_card_consent). Çalıştır:
// node --env-file=.env.local supabase/tests/m21_kart_test.mjs .env.demo-hesaplar.json
// A = demo-berber sahibi, B = başka salonun sahibi, Mehmet = demo-berber'in berber hesabı.
//
// Mehmet'in fotoğrafı yoksa test süresince sahte bir yol yazılır (dosya yok; salon sayfasında
// kırık resim görünebilir) ve sonunda eski hâline döndürülür. Kart seçimi sonunda kaldırılır.
// Saklanmış eski sürüm onayı, FK (başka salonun berberi doğrudan yazım) ve sütun yetkileri
// m21_kart_gecmis_test.sql içinde (SQL Editor, sonunda geri alınır).
import { testGirisi } from "./_oturum.mjs";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = createClient(url, anahtar, { auth: { persistSession: false } });
const hesap = JSON.parse(readFileSync(process.argv[2], "utf8"));

// src/lib/metinler.ts KART_FOTO_ONAY_SURUMU ve migration 21 _card_consent_version() ile aynı
const SURUM = "berber-kart-foto-2026-12-02";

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
const mehmetId = me.data?.[0]?.role === "barber" ? me.data[0].barber_id : null;
if (!mehmetId) throw new Error("Mehmet hesabı bir berbere bağlı değil; test atlandı");
const salonId = me.data[0].id;
const salonB = (await B.rpc("panel_me")).data?.[0]?.id;
if (!salonB || salonB === salonId) throw new Error("B'nin ayrı bir salonu yok; test atlandı");

// Eski durum (geri yüklemek için; service_role tablo düzeyi select'e sahip, m3/m12)
const { data: eskiBerber } = await admin
  .from("barbers")
  .select("photo_path, photo_consent_at, photo_consent_version, photo_consent_by, active")
  .eq("id", mehmetId)
  .single();
const { data: eskiSalon } = await admin.from("salons").select("card_barber_id").eq("id", salonId).single();
if (!eskiBerber.active) throw new Error("Mehmet pasif; test atlandı");

const kartYolu = async () => {
  const r = await anon.rpc("salon_cards");
  return { r, yol: r.data?.find((s) => s.id === salonId)?.card_photo_path };
};
const sahteYol = (ek) => `${salonId}/${mehmetId}/m21test${ek}.webp`;
const fotoYaz = (yol) =>
  A.from("barbers")
    .update({
      photo_path: yol,
      photo_consent_at: new Date().toISOString(),
      photo_consent_version: "berber-foto-2026-11-29",
      photo_consent_by: null,
    })
    .eq("id", mehmetId)
    .select("id");
const sec = (c, salon, berber, surum = SURUM) =>
  c.rpc("panel_set_card_barber", { p_salon_id: salon, p_barber_id: berber, p_consent_version: surum });
const berberOnay = (c, surum) => c.rpc("panel_set_my_card_consent", { p_consent_version: surum });

try {
  // 1) anon: tek okuma ucu salon_cards; onay alanları yok
  const { r: c0 } = await kartYolu();
  kontrol("anon salon_cards çağırır", !c0.error && Array.isArray(c0.data), js(c0));
  const anahtarlar = Object.keys(c0.data?.[0] ?? {}).sort().join(",");
  kontrol("salon_cards yalnız vitrin alanları döner", anahtarlar === "address,avg_stars,card_photo_path,city,id,n,name,slug", anahtarlar);

  // 2) photo_consent_* ve card_* sütunları oturumlara kapalı
  for (const sutun of ["photo_consent_at", "photo_consent_version", "photo_consent_by", "card_self_consent_version", "card_self_consent_at"]) {
    kontrol(`anon barbers.${sutun} okuyamaz`, yetkisiz(await anon.from("barbers").select(sutun).limit(1)));
    kontrol(`sahip barbers.${sutun} okuyamaz`, yetkisiz(await A.from("barbers").select(sutun).limit(1)));
  }
  for (const sutun of ["card_barber_id", "card_consent_version", "card_consent_at", "card_consent_by"]) {
    kontrol(`anon salons.${sutun} okuyamaz`, yetkisiz(await anon.from("salons").select(sutun).limit(1)));
    kontrol(`sahip salons.${sutun} okuyamaz`, yetkisiz(await A.from("salons").select(sutun).limit(1)));
  }
  const dY = await A.from("salons").update({ card_barber_id: mehmetId }).eq("id", salonId).select("id");
  kontrol("sahip card_barber_id'yi doğrudan yazamaz (42501)", yetkisiz(dY), js(dY));
  const dB = await M.from("barbers").update({ card_self_consent_version: SURUM }).eq("id", mehmetId).select("id");
  kontrol("berber kendi onay sütununu doğrudan yazamaz (42501)", yetkisiz(dB), js(dB));
  const dA = await A.from("barbers").update({ card_self_consent_version: SURUM }).eq("id", mehmetId).select("id");
  kontrol("sahip berberin onay sütununu yazamaz (42501)", yetkisiz(dA), js(dA));

  // Denetim izi tablosu hiçbir role açık değil (satırlar SQL testinde sınanır)
  kontrol("anon card_consent_log okuyamaz", yetkisiz(await anon.from("card_consent_log").select("id").limit(1)));
  kontrol("sahip card_consent_log okuyamaz", yetkisiz(await A.from("card_consent_log").select("id").limit(1)));
  kontrol("berber card_consent_log okuyamaz", yetkisiz(await M.from("card_consent_log").select("id").limit(1)));
  kontrol("service_role card_consent_log okuyamaz", yetkisiz(await admin.from("card_consent_log").select("id").limit(1)));
  const lY = await A.from("card_consent_log").insert({ barber_id: mehmetId, salon_id: salonId, olay: "verdi" });
  kontrol("sahip card_consent_log'a yazamaz", yetkisiz(lY), js(lY));

  // 3) anon panel uçlarını çağıramaz
  kontrol("anon panel_set_card_barber çağıramaz", yetkisiz(await sec(anon, salonId, mehmetId)));
  kontrol("anon panel_card_barbers çağıramaz", yetkisiz(await anon.rpc("panel_card_barbers", { p_salon_id: salonId })));
  kontrol("anon panel_set_my_card_consent çağıramaz", yetkisiz(await berberOnay(anon, SURUM)));
  kontrol("anon panel_my_card_consent çağıramaz", yetkisiz(await anon.rpc("panel_my_card_consent")));
  kontrol("anon _card_consent_version çağıramaz", yetkisiz(await anon.rpc("_card_consent_version")));

  // 4) Mehmet'e (gerekirse sahte) fotoğraf
  if (!eskiBerber.photo_path) {
    const f = await fotoYaz(sahteYol("aaaa1"));
    kontrol("sahip test fotoğrafı yazar", !f.error && f.data?.length === 1, js(f));
  }

  // 5) Yetki: yalnız sahip seçer; başka salonun berberi seçilemez
  kontrol("berber hesabı kart seçemez (NOT_OWNER)", kod(await sec(M, salonId, mehmetId), "NOT_OWNER"));
  kontrol("başka salonun sahibi seçemez (NOT_OWNER)", kod(await sec(B, salonId, mehmetId), "NOT_OWNER"));
  kontrol("sahip başka salona yazamaz (NOT_OWNER)", kod(await sec(A, salonB, mehmetId), "NOT_OWNER"));
  const { data: bBerberler } = await anon.from("barbers").select("id").eq("salon_id", salonB).eq("active", true).limit(1);
  if (bBerberler?.length) {
    kontrol("başka salonun berberi seçilemez (BARBER_NOT_FOUND)", kod(await sec(A, salonId, bBerberler[0].id), "BARBER_NOT_FOUND"));
  } else {
    console.log("ATLANDI başka salonun berberi (B'nin aktif berberi yok; SQL testinde FK sınanır)");
  }
  kontrol("berber kart onay durumunu sahip ucundan göremez (NOT_OWNER)", kod(await M.rpc("panel_card_barbers", { p_salon_id: salonId }), "NOT_OWNER"));
  kontrol("sahip berber adına onay veremez (NOT_OWNER)", kod(await berberOnay(A, SURUM), "NOT_OWNER"));

  // 6) Sürüm: eski/boş sürümle seçim ve onay reddedilir
  kontrol("sahip onaysız seçemez (CARD_CONSENT)", kod(await sec(A, salonId, mehmetId, null), "CARD_CONSENT"));
  kontrol("sahip eski foto sürümüyle seçemez (CARD_CONSENT)", kod(await sec(A, salonId, mehmetId, "berber-foto-2026-11-29"), "CARD_CONSENT"));
  kontrol("berber eski sürümle onay veremez (CARD_CONSENT)", kod(await berberOnay(M, "berber-foto-2026-11-29"), "CARD_CONSENT"));

  // 7) Yalnız sahip seçimi: foto null (berberin kendi onayı yok)
  const s1 = await sec(A, salonId, mehmetId);
  kontrol("sahip güncel sürümle seçer", !s1.error, js(s1));
  kontrol("berber onayı yokken kartta foto null", (await kartYolu()).yol === null);
  const pc = await A.rpc("panel_card_barbers", { p_salon_id: salonId });
  const satir = pc.data?.find((b) => b.barber_id === mehmetId);
  kontrol("sahip seçiciyi görür (seçili, kartta görünmüyor)", !!satir && satir.is_selected && !satir.card_visible, js(pc));
  kontrol("sahip berberin onay durumunu görmez (alan yok)", !!satir && !("barber_consented" in satir), js(pc));

  // 8) Berberin kendi onayı: foto görünür
  const o1 = await berberOnay(M, SURUM);
  kontrol("berber kendi onayını verir", !o1.error, js(o1));
  const { data: fotoSimdi } = await admin.from("barbers").select("photo_path").eq("id", mehmetId).single();
  kontrol("iki onay + aktif + foto: kartta foto var", (await kartYolu()).yol === fotoSimdi.photo_path);
  const pc2 = await A.rpc("panel_card_barbers", { p_salon_id: salonId });
  kontrol("sahip 'kartta görünüyor' görür", pc2.data?.find((b) => b.barber_id === mehmetId)?.card_visible === true, js(pc2));
  const my = await M.rpc("panel_my_card_consent");
  kontrol("berber kendi durumunu görür", my.data?.[0]?.consented === true && my.data?.[0]?.is_selected === true, js(my));

  // 9) Geri çekme: hemen null
  const o2 = await berberOnay(M, null);
  kontrol("berber onayını geri alır", !o2.error, js(o2));
  kontrol("onay geri alınınca kartta foto null", (await kartYolu()).yol === null);

  // 10) Fotoğraf değişince berber onayı silinir
  await berberOnay(M, SURUM);
  const f2 = await fotoYaz(sahteYol("bbbb2"));
  kontrol("sahip fotoğrafı değiştirir", !f2.error, js(f2));
  kontrol("foto değişince kartta foto null", (await kartYolu()).yol === null);
  kontrol("foto değişince berber onayı silinir", (await M.rpc("panel_my_card_consent")).data?.[0]?.consented === false);

  // 11) Pasif berber: kart seçimi temizlenir, foto null
  await berberOnay(M, SURUM);
  const p1 = await A.from("barbers").update({ active: false }).eq("id", mehmetId).select("id");
  kontrol("sahip berberi pasife alır", !p1.error && p1.data?.length === 1, js(p1));
  kontrol("pasif berberde kartta foto null", (await kartYolu()).yol === null);
  const { data: sP } = await admin.from("salons").select("card_barber_id, card_consent_version").eq("id", salonId).single();
  kontrol("pasife alınca salon kart seçimi boşalır", sP.card_barber_id === null && sP.card_consent_version === null, JSON.stringify(sP));
  kontrol("pasif berber seçilemez (BARBER_NOT_FOUND)", kod(await sec(A, salonId, mehmetId), "BARBER_NOT_FOUND"));
  const p2 = await A.from("barbers").update({ active: true }).eq("id", mehmetId).select("id");
  kontrol("berber yeniden aktif", !p2.error && p2.data?.length === 1, js(p2));
  const { data: bOnay } = await admin.from("barbers").select("card_self_consent_version").eq("id", mehmetId).single();
  kontrol("pasife alınca berber onayı da silinmiş", bOnay.card_self_consent_version === null, JSON.stringify(bOnay));

  // 12) Seçimi kaldırma
  await sec(A, salonId, mehmetId);
  const k1 = await sec(A, salonId, null, null);
  kontrol("sahip seçimi kaldırır", !k1.error, js(k1));
  kontrol("seçim yokken kartta foto null", (await kartYolu()).yol === null);
} finally {
  await berberOnay(M, null);
  await sec(A, salonId, null, null);
  await A.from("barbers").update({ active: eskiBerber.active }).eq("id", mehmetId);
  await A.from("barbers")
    .update({
      photo_path: eskiBerber.photo_path,
      photo_consent_at: eskiBerber.photo_consent_at,
      photo_consent_version: eskiBerber.photo_consent_version,
      photo_consent_by: eskiBerber.photo_consent_by,
    })
    .eq("id", mehmetId);
  if (eskiSalon.card_barber_id) console.log("NOT: testten önce kart seçimi vardı; panelden yeniden seç.");
}

console.log(hata ? `${hata} test KALDI` : "Hepsi geçti");
console.log("Eski sürüm onayı, FK ve sütun yetkileri için SQL Editor'da supabase/tests/m21_kart_gecmis_test.sql çalıştır.");
process.exit(hata ? 1 : 0);
