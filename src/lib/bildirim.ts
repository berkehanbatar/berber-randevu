import "server-only";
import { epostaGonder } from "@/lib/eposta";
import { metin } from "@/lib/metinler";
import { fiyatEtiketi, tamTarih } from "@/lib/zaman";
import type { RandevuDetay } from "@/lib/veri";

export type BildirimDetayi = Pick<
  RandevuDetay,
  | "salon_name"
  | "salon_address"
  | "salon_phone"
  | "salon_timezone"
  | "service_name"
  | "barber_name"
  | "starts_at"
  | "customer_name"
  | "customer_email"
  | "price"
>;

function siteAdresi() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

// Müşteriye randevu e-postası (müşteri akışı ve salon paneli ortak kullanır).
export async function bildirimGonder(
  tur: "onay" | "degisiklik" | "iptal",
  d: BildirimDetayi,
  jeton: string | null,
) {
  if (!d.customer_email) return;
  const e = metin.eposta;
  const konu = { onay: e.onayKonu, degisiklik: e.degisiklikKonu, iptal: e.iptalKonu }[tur](
    d.salon_name,
  );
  const giris = { onay: e.onayGovde, degisiklik: e.degisiklikGovde, iptal: e.iptalGovde }[tur];
  const satirlar = [
    e.selam(d.customer_name ?? ""),
    "",
    giris,
    `${metin.akis.hizmet}: ${d.service_name}`,
    `${metin.akis.berber}: ${d.barber_name}`,
    d.price !== null ? `${metin.akis.fiyat}: ${fiyatEtiketi(Number(d.price))}` : "",
    `${metin.akis.zaman}: ${tamTarih(d.starts_at, d.salon_timezone)}`,
    `${d.salon_name}${d.salon_address ? " – " + d.salon_address : ""}`,
    d.salon_phone ? `${metin.yonet.telefon}: ${d.salon_phone}` : "",
  ];
  if (jeton) satirlar.push("", e.yonetLink, `${siteAdresi()}/randevu/${jeton}`);
  satirlar.push("", e.aydinlatma, `${siteAdresi()}/aydinlatma`, "", e.imza);
  try {
    await epostaGonder({ kime: d.customer_email, konu, govde: satirlar.join("\n") });
  } catch (err) {
    // E-posta hatası randevuyu geri almaz; kişisel veriyi loglama.
    console.error("[eposta] gönderilemedi", (err as Error).name); // mesaj adres içerebilir
  }
}
