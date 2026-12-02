// Migration 11: salon vitrini (unvan, not, hakkında, salon_hours).
// Çalıştır: node --env-file=.env.local supabase/tests/m11_vitrin_test.mjs .env.demo-hesaplar.json
import { testGirisi } from "./_oturum.mjs";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const hesap = JSON.parse(readFileSync(process.argv[2], "utf8"));
const anon = createClient(url, anahtar);

let hata = 0;
const kontrol = (ad, kosul) => {
  console.log((kosul ? "GEÇTİ " : "KALDI ") + ad);
  if (!kosul) hata++;
};
async function giris(h) {
  const c = createClient(url, anahtar, { auth: { persistSession: false } });
  const { error } = await testGirisi(c, h.eposta);
  if (error) throw error;
  return c;
}
const A = await giris(hesap.A);
const B = await giris(hesap.B);
const { data: salon } = await anon.from("salons").select("id, notice, about").eq("slug", "demo-berber").single();
const { data: berber } = await A.from("barbers").select("id, title").eq("salon_id", salon.id).eq("active", true).limit(1).single();

// salon_hours: anon çağırır, yalnız gün/saat özeti döner
const s = await anon.rpc("salon_hours", { p_salon_id: salon.id });
kontrol("anon salon_hours çağırır", !s.error && Array.isArray(s.data));
kontrol("salon_hours yalnız weekday/opens/closes döner", !s.data?.length || Object.keys(s.data[0]).sort().join() === "closes,opens,weekday");
const w = await anon.from("working_hours").select("barber_id");
kontrol("anon working_hours okuyamaz", !!w.error || w.data.length === 0);

// anon okur, yazamaz
kontrol("anon not/hakkında okur", salon.notice !== undefined && salon.about !== undefined);
const a1 = await anon.from("salons").update({ notice: "x" }).eq("id", salon.id).select("id");
kontrol("anon not yazamaz", !!a1.error || a1.data.length === 0);
const a2 = await anon.from("barbers").update({ title: "x" }).eq("id", berber.id).select("id");
kontrol("anon unvan yazamaz", !!a2.error || a2.data.length === 0);

// başka sahip yazamaz
const b1 = await B.from("salons").update({ notice: "başkası" }).eq("id", salon.id).select("id");
kontrol("başka sahip notu değiştiremez", !b1.error && b1.data.length === 0);
const b2 = await B.from("barbers").update({ title: "başkası" }).eq("id", berber.id).select("id");
kontrol("başka sahip unvanı değiştiremez", !b2.error && b2.data.length === 0);

// yalnız boşluk ve aşırı uzun metin reddedilir
const k1 = await A.from("salons").update({ notice: "   " }).eq("id", salon.id);
kontrol("yalnız boşluk not reddedilir", k1.error?.code === "23514");
const k2 = await A.from("barbers").update({ title: "x".repeat(41) }).eq("id", berber.id);
kontrol("41 karakter unvan reddedilir", k2.error?.code === "23514");

// sahip yazar ve geri alır
const y = await A.from("barbers").update({ title: "Test" }).eq("id", berber.id).select("title");
kontrol("sahip unvan yazar", !y.error && y.data[0]?.title === "Test");
await A.from("barbers").update({ title: berber.title }).eq("id", berber.id);

console.log(hata ? `${hata} test KALDI` : "Hepsi geçti");
process.exit(hata ? 1 : 0);
