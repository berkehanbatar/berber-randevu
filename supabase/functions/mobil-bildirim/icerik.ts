// APNs içerikleri (saf; birim testi: src/lib/mobil-bildirim-icerik.test.ts).
// Müşteri adı ve telefonu bu dosyaya hiç gelmez: APNs içeriği uçtan uca şifreli değildir.

export type Bildirim = {
  kutu?: number;
  cihaz: string;
  token: string;
  ortam: "production" | "sandbox";
  tur: "yeni" | "iptal" | "degisti" | "hatirlat";
  randevu: string;
  bas: string;
  tz: string;
  kuafor: string;
  hizmet: string | null;
  dakika?: number;
};

export type CanliDurum = {
  faz: "bekliyor" | "koltukta";
  id: string;
  bas: number;
  bit: number;
  hizmet: string;
  kuafor: string;
  sonraki: number | null;
  kalan: number;
};

export type CanliIs = {
  cihaz: string;
  ortam: "production" | "sandbox";
  eylem: "start" | "update" | "end";
  token: string;
  durum: CanliDurum;
};

export type ApnsIstegi = { basliklar: Record<string, string>; govde: unknown };

// "Cmt 5 Ara 14:30" (salonun saat diliminde)
export function kisaTarih(iso: string, tz: string): string {
  const p = new Intl.DateTimeFormat("tr-TR", {
    timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const al = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${al("weekday")} ${al("day")} ${al("month")} ${al("hour")}:${al("minute")}`;
}

const BASLIK = { yeni: "Yeni randevu", iptal: "Randevu iptal edildi", degisti: "Randevu saati değişti" } as const;

export function bildirimIstegi(b: Bildirim, paket: string): ApnsIstegi {
  const tarih = kisaTarih(b.bas, b.tz);
  const hatirlat = b.tur === "hatirlat";
  const title = b.tur === "hatirlat" ? `${b.dakika} dakika kaldı` : BASLIK[b.tur];
  const body = [hatirlat ? tarih.split(" ").at(-1) : tarih, b.hizmet, b.kuafor].filter(Boolean).join(" · ");
  return {
    basliklar: {
      "apns-topic": paket,
      "apns-push-type": "alert",
      "apns-priority": "10",
      // Randevu başladıktan sonra hatırlatma, 1 saatten eski haber teslim edilmez.
      "apns-expiration": String(Math.floor((hatirlat ? Date.parse(b.bas) : Date.now() + 3_600_000) / 1000)),
      // Aynı randevunun ardışık bildirimleri tek satırda güncellenir; yeniden deneme çift görünmez.
      "apns-collapse-id": `${hatirlat ? "h" : "r"}-${b.randevu}`,
    },
    govde: {
      aps: {
        alert: { title, body },
        sound: "default",
        "thread-id": hatirlat ? "hatirlatma" : "randevular",
        "interruption-level": hatirlat ? "time-sensitive" : "active",
      },
      randevu: b.randevu,
      bas: b.bas,
    },
  };
}

// expo-widgets sözleşmesi: attributes-type "LiveActivityAttributes", content-state { name, props(JSON) }.
export const ETKINLIK_ADI = "RandevuSayaci";

export function canliIstegi(c: CanliIs, paket: string, simdi: number): ApnsIstegi {
  const sn = (ms: number) => Math.floor(ms / 1000);
  const d = c.durum;
  const aps: Record<string, unknown> = {
    timestamp: sn(simdi),
    event: c.eylem,
    "content-state": { name: ETKINLIK_ADI, props: JSON.stringify(d) },
  };
  if (c.eylem === "end") {
    aps["dismissal-date"] = sn(simdi); // hemen kalksın
  } else {
    // Sunucudan yeni haber gelmezse sayaç bu andan sonra "eski" görünür.
    aps["stale-date"] = sn(d.faz === "bekliyor" ? d.bas + 120_000 : d.bit + 120_000);
    aps["relevance-score"] = 100;
  }
  if (c.eylem === "start") {
    const kalan = Math.max(1, Math.ceil((d.bas - simdi) / 60_000));
    aps["attributes-type"] = "LiveActivityAttributes";
    aps.attributes = {};
    aps["input-push-token"] = 1; // iOS 18: güncelleme anahtarı uygulamaya verilsin
    aps.alert = { title: "Sıradaki randevu", body: `${kalan} dakika sonra · ${[d.hizmet, d.kuafor].filter(Boolean).join(" · ")}` };
  }
  return {
    basliklar: {
      "apns-topic": `${paket}.push-type.liveactivity`,
      "apns-push-type": "liveactivity",
      "apns-priority": "10",
      "apns-expiration": String(sn(simdi + 600_000)),
    },
    govde: { aps },
  };
}

// APNs yanıtı → ne yapılmalı. "gecersiz": adres bir daha kullanılmaz. "gecici": sonra yeniden dene.
export function yanitSinifi(durum: number, neden: string | undefined): "tamam" | "gecersiz" | "gecici" | "kalici" {
  if (durum === 200) return "tamam";
  if (durum === 410 || neden === "BadDeviceToken" || neden === "Unregistered" || neden === "ExpiredToken" || neden === "DeviceTokenNotForTopic") {
    return "gecersiz";
  }
  if (durum === 429 || durum >= 500 || durum === 0 || neden === "ExpiredProviderToken") return "gecici";
  return "kalici";
}
