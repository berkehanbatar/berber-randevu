// Migration 26: pasif salonun sahibi ve berberleri panelde hiçbir veri okuyamaz/yazamaz.
// Çalıştır:
// node --env-file=.env.local supabase/tests/m26_pasif_test.mjs .env.demo-hesaplar.json
// B = diger-sahip@berber.test, pasif test-salon-b'nin sahibi. Geçici bir berber hesabı açılır
// (test-salon-b'nin hesabı olmayan bir berberine bağlanır), sonunda silinir.
// Son adımda salon kısa süre aktif yapılıp hesabın geri döndüğü sınanır. Sonunda salonun
// aktifliği (service_role) ve berberin kaydı (sahip oturumu) başlangıçtaki haline getirilir.
import { testGirisi } from "./_oturum.mjs";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const hesap = JSON.parse(readFileSync(process.argv[2], "utf8"));

let hata = 0;
const kontrol = (ad, kosul, ek = "") => {
  console.log((kosul ? "GEÇTİ " : "KALDI ") + ad + (kosul || !ek ? "" : "  " + ek));
  if (!kosul) hata++;
};
const kod = (r, k) => !!r.error && r.error.code === "P0001" && r.error.message === k;
const bos = (r) => !!r.error || (r.data ?? []).length === 0; // okuma/yazma ya reddedildi ya da 0 satır
const js = (r) => JSON.stringify(r.error ?? r.data);
async function giris(eposta, sifre) {
  const c = createClient(url, anahtar, { auth: { persistSession: false } });
  const { error } = await testGirisi(c, eposta);
  if (error) throw error;
  return c;
}

const B = await giris(hesap.B.eposta, hesap.B.sifre);
const { data: salon, error: se } = await admin
  .from("salons")
  .select("id, active")
  .eq("slug", "test-salon-b")
  .single();
if (se) throw se;
const eskiAktif = salon.active;

const { data: berberler } = await admin
  .from("barbers")
  .select("id, user_id, active")
  .eq("salon_id", salon.id)
  .order("sort_order");
const berber = (berberler ?? []).find((b) => !b.user_id && b.active);
if (!berber) throw new Error("test-salon-b'de hesabı olmayan aktif berber yok; test atlandı");
const { data: bh } = await admin.from("barber_services").select("service_id").eq("barber_id", berber.id).limit(1);
const hizmet = bh?.[0]?.service_id ?? null;

const eposta = `test-berber-${randomBytes(4).toString("hex")}@berber.test`;
const sifre = randomBytes(12).toString("base64url");
const { data: k, error: ke } = await admin.auth.admin.createUser({ email: eposta, password: sifre, email_confirm: true });
if (ke) throw ke;
const olusan = [];

try {
  if (eskiAktif) await admin.from("salons").update({ active: false }).eq("id", salon.id);
  const bag = await admin.from("barbers").update({ user_id: k.user.id }).eq("id", berber.id).select("id");
  if (bag.error || bag.data.length !== 1) throw new Error("berber hesabı bağlanamadı: " + js(bag));
  const M = await giris(eposta, sifre);

  // ---------------------------------------------------------------- sahip (pasif salon)
  const me = await B.rpc("panel_me");
  kontrol("sahip panel_me: owner, active=false", me.data?.[0]?.role === "owner" && me.data[0].active === false, js(me));
  kontrol("sahip salon satırını okuyamaz", bos(await B.from("salons").select("id").eq("id", salon.id)));
  kontrol("sahip berberleri okuyamaz", bos(await B.from("barbers").select("id").eq("salon_id", salon.id)));
  kontrol("sahip hizmetleri okuyamaz", bos(await B.from("services").select("id").eq("salon_id", salon.id)));
  kontrol("sahip randevuları okuyamaz", bos(await B.from("appointments").select("id").eq("salon_id", salon.id)));
  kontrol("sahip çalışma saatini okuyamaz", bos(await B.from("working_hours").select("id").eq("barber_id", berber.id)));
  kontrol("sahip fiyatları okuyamaz", bos(await B.from("barber_services").select("barber_id").eq("barber_id", berber.id)));
  kontrol("sahip salon bilgisini yazamaz", bos(await B.from("salons").update({ notice: "x" }).eq("id", salon.id).select("id")));
  kontrol("sahip berber adını yazamaz", bos(await B.from("barbers").update({ name: "x" }).eq("id", berber.id).select("id")));
  kontrol("sahip berber ekleyemez", bos(await B.from("barbers").insert({ salon_id: salon.id, name: "Sızma" }).select("id")));
  kontrol(
    "sahip izin yazamaz",
    bos(await B.from("time_off").insert({ barber_id: berber.id, period: "[2030-01-01,2030-01-02)" }).select("id")),
  );
  kontrol(
    "sahip konum değiştiremez (NOT_OWNER)",
    kod(
      await B.rpc("panel_set_salon_location", { p_salon_id: salon.id, p_address: "x", p_city: "Ankara", p_maps_url: null }),
      "NOT_OWNER",
    ),
  );
  kontrol("sahip kart listesini okuyamaz (NOT_OWNER)", kod(await B.rpc("panel_card_barbers", { p_salon_id: salon.id }), "NOT_OWNER"));
  kontrol(
    "sahip çalışma saati yazamaz (NOT_OWNER)",
    kod(await B.rpc("panel_set_working_hours", { p_barber_id: berber.id, p_ranges: [] }), "NOT_OWNER"),
  );
  const tarih = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
  const ekle = (c) =>
    c.rpc("panel_add_appointment", {
      p_service_ids: [hizmet], p_barber_id: berber.id, p_date: tarih, p_time: "05:00",
      p_customer_name: "Test Kişi", p_customer_phone: "",
      p_consent_version: "t", p_notice_version: "t",
    });
  if (hizmet) {
    const r = await ekle(B);
    if (!r.error) olusan.push(r.data[0].appointment_id);
    kontrol("sahip randevu ekleyemez (NOT_OWNER)", kod(r, "NOT_OWNER"), js(r));
  } else {
    console.log("NOT: berberin fiyatlı hizmeti yok; randevu ekleme maddesi atlandı");
  }

  // ---------------------------------------------------------------- berber (pasif salon)
  const meM = await M.rpc("panel_me");
  kontrol(
    "berber panel_me: barber, active=false",
    meM.data?.[0]?.role === "barber" && meM.data[0].barber_id === berber.id && meM.data[0].active === false,
    js(meM),
  );
  kontrol("berber randevu okuyamaz", bos(await M.from("appointments").select("id")));
  kontrol("berber çalışma saati okuyamaz", bos(await M.from("working_hours").select("id")));
  kontrol(
    "berber izin yazamaz",
    bos(await M.from("time_off").insert({ barber_id: berber.id, period: "[2030-01-01,2030-01-02)" }).select("id")),
  );
  kontrol(
    "berber çalışma saati yazamaz (NOT_OWNER)",
    kod(await M.rpc("panel_set_working_hours", { p_barber_id: berber.id, p_ranges: [] }), "NOT_OWNER"),
  );
  if (hizmet) {
    const r = await ekle(M);
    if (!r.error) olusan.push(r.data[0].appointment_id);
    kontrol("berber randevu ekleyemez (NOT_OWNER)", kod(r, "NOT_OWNER"), js(r));
  }

  // ---------------------------------------------------------------- salon açılınca geri döner
  const ac = await admin.from("salons").update({ active: true }).eq("id", salon.id).select("id");
  kontrol("service role salonu aktif yapar", !ac.error && ac.data.length === 1, js(ac));
  const me2 = await B.rpc("panel_me");
  kontrol("aktif salonda sahip panel_me active=true (hesap silinmedi)", me2.data?.[0]?.active === true, js(me2));
  const s2 = await B.from("barbers").select("id").eq("salon_id", salon.id);
  kontrol("aktif salonda sahip berberleri okur", !s2.error && s2.data.length > 0, js(s2));
  const meM2 = await M.rpc("panel_me");
  kontrol("aktif salonda berber panel_me active=true", meM2.data?.[0]?.active === true, js(meM2));

  // Pasif berber kaydı (salon aktif): berber yine kapalı. Pasife alma sahibin işi (B, salon aktifken).
  const pb = await B.from("barbers").update({ active: false }).eq("id", berber.id).select("id");
  kontrol("aktif salonda sahip berberi pasife alır", !pb.error && pb.data.length === 1, js(pb));
  const meM3 = await M.rpc("panel_me");
  kontrol("pasif berber kaydı panel_me active=false", meM3.data?.[0]?.active === false, js(meM3));
  kontrol("pasif berber randevu okuyamaz", bos(await M.from("appointments").select("id")));
} finally {
  // Geri yükleme sahibin oturumuyla yapılır; bunun için salon geçici olarak aktif olur.
  await admin.from("salons").update({ active: true }).eq("id", salon.id);
  for (const id of olusan) await B.rpc("panel_cancel_appointment", { p_appointment_id: id });
  await B.from("barbers").update({ active: berber.active }).eq("id", berber.id);
  await admin.auth.admin.deleteUser(k.user.id); // user_id kendiliğinden NULL olur
  await admin.from("salons").update({ active: eskiAktif }).eq("id", salon.id);
  const { data: son } = await admin.from("salons").select("active").eq("id", salon.id).single();
  const { data: sonB } = await admin.from("barbers").select("user_id, active").eq("id", berber.id).single();
  kontrol(
    "veriler eski haline döndü",
    son.active === eskiAktif && sonB.user_id === null && sonB.active === berber.active,
    JSON.stringify({ son, sonB }),
  );
}

console.log(hata ? `${hata} test KALDI` : "Hepsi geçti");
process.exit(hata ? 1 : 0);
