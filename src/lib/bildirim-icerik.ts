import { metin, BILDIRIM_ONAY_SURUMU } from "@/lib/metinler";
import { gunAnahtari } from "@/lib/zaman";

// Bildirim içeriği (saf; birim testli). Müşteri adı soyadı yalnız güncel rıza sürümüne (kilit ekranında
// adın görüneceğini söyleyen metin) onay vermiş cihaza gider; eski rızalı cihaz adsız alır. Telefon hiç
// gitmez. İçerik tarayıcının bildirim servisinden uçtan uca şifreli geçer.
export type BildirimTuru = "yeni" | "iptal" | "degisti";

export type BildirimAlici = {
  endpoint: string;
  p256dh: string;
  auth: string;
  starts_at: string;
  timezone: string;
  barber_name: string;
  service_name: string | null;
  customer_name?: string | null;
  consent_version?: string | null;
};

// "Cmt 5 Ara 14:30" (salonun saat diliminde)
export function kisaTarih(iso: string, tz: string): string {
  const p = new Intl.DateTimeFormat("tr-TR", {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const al = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${al("weekday")} ${al("day")} ${al("month")} ${al("hour")}:${al("minute")}`;
}

export function bildirimIcerigi(tur: BildirimTuru, a: BildirimAlici, randevuId: string) {
  const b = metin.panel.bildirim;
  return {
    title: b[tur],
    body: b.govde(
      a.consent_version === BILDIRIM_ONAY_SURUMU ? a.customer_name?.trim() || null : null,
      kisaTarih(a.starts_at, a.timezone),
      a.service_name,
      a.barber_name,
    ),
    // Dokununca panel randevunun gününü açar.
    url: `/panel?g=${gunAnahtari(new Date(a.starts_at), a.timezone)}`,
    // Aynı randevunun ardışık bildirimleri (ör. önce yeni, sonra iptal) tek satırda güncellenir.
    // Etiket randevu kimliğidir: aynı saatteki iki ayrı randevu birbirinin yerine geçmez.
    tag: `randevu-${randevuId}`,
  };
}
