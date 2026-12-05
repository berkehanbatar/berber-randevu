// Randevuyu müşterinin kendi takvimine/WhatsApp'ına taşıyan saf yardımcılar (sunucuya bir şey gitmez).
// Takvim kaydına ve WhatsApp mesajlarına randevu yönetim bağlantısı (jeton) KONMAZ.
import { telefonuNormalle } from "@/lib/zaman";
import { metin } from "@/lib/metinler";
import type { RandevuDetay } from "@/lib/veri";

export type TakvimRandevusu = {
  kimlik: string; // appointment_id: aynı randevu tekrar eklenince takvim güncellesin
  baslik: string;
  aciklama: string;
  konum: string | null;
  baslangic: string; // ISO
  bitis: string; // ISO
};

// Randevu sayfası (düğmeler) ve /randevu/[token]/takvim.ics aynı kaydı üretir.
export function takvimRandevusu(d: RandevuDetay): TakvimRandevusu {
  return {
    kimlik: d.appointment_id,
    baslik: metin.yonet.takvimBaslik(d.salon_name),
    aciklama: metin.yonet.takvimAciklama(d.service_name, d.barber_name),
    konum: d.salon_address,
    baslangic: d.starts_at,
    bitis: d.ends_at,
  };
}

// 2026-12-02T11:30:00.000Z -> 20261202T113000Z
function utc(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

// RFC 5545 metin kaçışı
function kac(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
}

// RFC 5545: satırlar 75 sekizliyi geçmez; devam satırı boşlukla başlar (UTF-8 karakter bölünmez).
function katla(satir: string): string {
  const parcalar: string[] = [];
  let parca = "";
  let bayt = 0;
  for (const ch of satir) {
    const b = new TextEncoder().encode(ch).length;
    if (bayt + b > (parcalar.length ? 74 : 75)) {
      parcalar.push(parca);
      parca = "";
      bayt = 0;
    }
    parca += ch;
    bayt += b;
  }
  parcalar.push(parca);
  return parcalar.join("\r\n ");
}

// .ics dosyası: randevudan 1 saat ve 15 dk önce telefonun kendi hatırlatması çalar.
export function icsMetni(r: TakvimRandevusu, simdi: Date = new Date()): string {
  const satirlar = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kuaför Randevun//TR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${r.kimlik}@berber-randevu`,
    `DTSTAMP:${utc(simdi.toISOString())}`,
    `DTSTART:${utc(r.baslangic)}`,
    `DTEND:${utc(r.bitis)}`,
    `SUMMARY:${kac(r.baslik)}`,
    `DESCRIPTION:${kac(r.aciklama)}`,
    ...(r.konum ? [`LOCATION:${kac(r.konum)}`] : []),
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${kac(r.baslik)}`,
    "TRIGGER:-PT1H",
    "END:VALARM",
    // İkinci alarm: yola çıkma hatırlatması (Berke 2026-12-04, son 15 dk).
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${kac(r.baslik)}`,
    "TRIGGER:-PT15M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return satirlar.map(katla).join("\r\n") + "\r\n";
}

export function googleTakvimAdresi(r: TakvimRandevusu): string {
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: r.baslik,
    dates: `${utc(r.baslangic)}/${utc(r.bitis)}`,
    details: r.aciklama,
  });
  if (r.konum) p.set("location", r.konum);
  return `https://calendar.google.com/calendar/render?${p}`;
}

// Salon numarası cep telefonuysa wa.me için "905321234567"; sabit hat ya da geçersizse null.
export function whatsappNumarasi(telefon: string | null): string | null {
  const n = telefon ? telefonuNormalle(telefon) : null;
  return n && n.startsWith("+905") ? n.slice(1) : null;
}

// numara yoksa WhatsApp kişi seçtirir (paylaşım).
export function whatsappAdresi(numara: string | null, mesaj: string): string {
  return `https://wa.me/${numara ?? ""}?text=${encodeURIComponent(mesaj)}`;
}
