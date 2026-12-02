// Migration 10: berber fotoğrafı kovası ve photo_path yetkileri.
// Çalıştır: node --env-file=.env.local supabase/tests/m10_foto_test.mjs <hesaplar.json>
// hesaplar.json: {"A":{"eposta","sifre"},"B":{"eposta","sifre"}} — A demo-berber sahibi, B başka salonun sahibi (repoya koyma).
import { testGirisi } from "./_oturum.mjs";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const hesap = JSON.parse(readFileSync(process.argv[2], "utf8"));
const anon = createClient(url, anahtar);
const KOVA = "barber-photos";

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

const { data: salon } = await anon.from("salons").select("id").eq("slug", "demo-berber").single();
const { data: berberler } = await A.from("barbers").select("id, photo_path").eq("salon_id", salon.id).eq("active", true);
const berber = berberler[0];
// En küçük geçerli webp başlığı yeterli (kova içeriği çözmez).
const webp = new Uint8Array([...Buffer.from("RIFF"), 4, 0, 0, 0, ...Buffer.from("WEBPVP8 "), 0, 0, 0, 0]);
const ad = () => crypto.randomUUID().replaceAll("-", "");
const yol = `${salon.id}/${berber.id}/${ad()}.webp`;

// 1) anon yükleyemez
const a1 = await anon.storage.from(KOVA).upload(`${salon.id}/${berber.id}/${ad()}.webp`, webp, { contentType: "image/webp" });
kontrol("anon yükleyemez", !!a1.error);

// 2) başka salonun sahibi yükleyemez
const b1 = await B.storage.from(KOVA).upload(`${salon.id}/${berber.id}/${ad()}.webp`, webp, { contentType: "image/webp" });
kontrol("başka salonun sahibi yükleyemez", !!b1.error);

// 3) yanlış biçimli yol reddedilir (yol enjeksiyonu)
const k1 = await A.storage.from(KOVA).upload(`${salon.id}/../${berber.id}/${ad()}.webp`, webp, { contentType: "image/webp" });
kontrol("yanlış biçimli yol reddedilir", !!k1.error);

// 4) izin verilmeyen tür reddedilir
const k2 = await A.storage.from(KOVA).upload(`${salon.id}/${berber.id}/${ad()}.webp`, webp, { contentType: "image/svg+xml" });
kontrol("svg türü reddedilir", !!k2.error);

// 5) sahip kendi berberine yükler, herkese açık adresten okunur
const s1 = await A.storage.from(KOVA).upload(yol, webp, { contentType: "image/webp" });
kontrol("sahip yükler", !s1.error);
const r = await fetch(`${url}/storage/v1/object/public/${KOVA}/${yol}`);
kontrol("herkese açık adresten okunur", r.ok);

// 6) photo_path: onay olmadan yazılamaz, başka berberin yolu yazılamaz, doğru yol + onay yazılır
const p1 = await A.from("barbers").update({ photo_path: yol }).eq("id", berber.id);
kontrol("onay kaydı olmadan photo_path yazılamaz", !!p1.error);
const diger = berberler[1];
const onay = { photo_consent_at: new Date().toISOString(), photo_consent_version: "test" };
if (diger) {
  const p2 = await A.from("barbers").update({ photo_path: yol, ...onay }).eq("id", diger.id);
  kontrol("başka berberin yolu yazılamaz (CHECK)", !!p2.error);
}
const p3 = await A.from("barbers").update({ photo_path: yol, ...onay }).eq("id", berber.id).select("id");
kontrol("doğru yol + onay yazılır", !p3.error && p3.data.length === 1);
const p4 = await B.from("barbers").update({ photo_path: null }).eq("id", berber.id).select("id");
kontrol("başka sahip photo_path değiştiremez", !p4.error && p4.data.length === 0);

// 7) anon photo_path okur ama onay alanlarını okuyamaz
const o1 = await anon.from("barbers").select("photo_path").eq("id", berber.id).single();
kontrol("anon photo_path okur", o1.data?.photo_path === yol);
const o2 = await anon.from("barbers").select("photo_consent_at").eq("id", berber.id);
kontrol("anon onay alanlarını okuyamaz", !!o2.error);

// 8) başka sahip silemez, anon listeleyemez, sahip siler
const d1 = await B.storage.from(KOVA).remove([yol]);
const hala = await fetch(`${url}/storage/v1/object/public/${KOVA}/${yol}`);
kontrol("başka sahip silemez", (d1.data ?? []).length === 0 && hala.ok);
const l1 = await anon.storage.from(KOVA).list(`${salon.id}/${berber.id}`);
kontrol("anon listeleyemez", (l1.data ?? []).length === 0);

// Temizlik (eski fotoğraf yolu varsa geri koy)
await A.from("barbers")
  .update(berber.photo_path ? { photo_path: berber.photo_path } : { photo_path: null, photo_consent_at: null, photo_consent_version: null, photo_consent_by: null })
  .eq("id", berber.id);
const d2 = await A.storage.from(KOVA).remove([yol]);
kontrol("sahip siler", !d2.error && d2.data.length === 1);

console.log(hata ? `${hata} test KALDI` : "Hepsi geçti");
process.exit(hata ? 1 : 0);
