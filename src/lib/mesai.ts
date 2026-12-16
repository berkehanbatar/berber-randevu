// Saat/izin değişikliği uyarıları (denetim 2026-12-16, O1 ve Y1). Saf fonksiyonlar (test edilebilir).
// Değişiklikler var olan randevuları iptal etmez; etkilenen randevular salona liste olarak gösterilir.
import { dakika } from "./saatler";
import { gunAnahtari, gunBaslangici, gunEtiketi, isoGun, saatEtiketi, telefonGoster } from "./zaman";
import { metin } from "./metinler";

export type UyariRandevusu = {
  starts_at: string;
  ends_at: string;
  customer_name: string | null;
  customer_phone: string | null;
  barbers?: { name: string } | null;
};

type Aralik = { start_time: string; end_time: string };

// [a, b) dakika aralığı verilen aralıkların birleşiminin içinde mi? ("24:00" = 1440.)
// Birleşim: 09:00–12:00 ile 12:00–14:00 arka arkaya ise 11:45–12:15 de içeride sayılır.
export function kapsaniyor(araliklar: Aralik[], a: number, b: number): boolean {
  const sirali = araliklar
    .map((r) => [dakika(r.start_time), dakika(r.end_time)] as const)
    .sort((x, y) => x[0] - y[0]);
  let bas = a; // henüz örtülmemiş ilk an
  for (const [rs, re] of sirali) {
    if (bas >= b) break;
    if (rs > bas) return false; // boşluk
    if (re > bas) bas = re;
  }
  return bas >= b;
}

// Çalışma aralıklarının (haftalık + güne özel ek) tamamen içinde kalmayan randevular.
// Gün ve dakika salonun saat diliminde hesaplanır (_available_slots ile aynı: haftanın günü 1=Pzt).
export function mesaiDisindakiler<T extends { starts_at: string; ends_at: string }>(
  randevular: T[],
  tz: string,
  haftalik: { weekday: number; start_time: string; end_time: string }[],
  ek: { day: string; start_time: string; end_time: string }[],
): T[] {
  return randevular.filter((r) => {
    const a = Date.parse(r.starts_at);
    const b = Date.parse(r.ends_at);
    const gun = gunAnahtari(new Date(a), tz);
    const gunBas = Date.parse(gunBaslangici(gun, tz));
    const hafta = isoGun(gun);
    const araliklar = [...haftalik.filter((h) => h.weekday === hafta), ...ek.filter((e) => e.day === gun)];
    return !kapsaniyor(araliklar, (a - gunBas) / 60_000, (b - gunBas) / 60_000);
  });
}

// Panelden elle randevu (ekleme/taşıma) için saat denetimi (denetim 2026-12-16, O2). Engellemez:
// sorun varsa salona onay sorulur. [bas, bit) gün başından dakika; araliklar o günün çalışma
// aralıkları (haftalık + ek). Izgara _available_slots gibi her aralığın başından adim adım sayılır;
// mesai dışı saatte ızgara ayrıca sorulmaz.
export type SaatSorunu = "mesai" | "izin" | "izgara";
export function saatSorunlari(p: { araliklar: Aralik[]; bas: number; bit: number; adim: number; izinli: boolean }): SaatSorunu[] {
  const sorunlar: SaatSorunu[] = [];
  if (!kapsaniyor(p.araliklar, p.bas, p.bit)) sorunlar.push("mesai");
  else if (
    p.adim > 0 &&
    !p.araliklar.some((r) => {
      const rs = dakika(r.start_time);
      return rs <= p.bas && p.bas < dakika(r.end_time) && (p.bas - rs) % p.adim === 0;
    })
  ) {
    sorunlar.push("izgara");
  }
  if (p.izinli) sorunlar.push("izin");
  return sorunlar;
}

export const LISTE_SINIRI = 20;

// "Pzt 21 Ara 14:30 · Ali Veli · 0532 123 45 67" (berberAdi: kuaför adı da yazılır).
// En çok LISTE_SINIRI satır; fazlası tek satırda sayılır.
export function randevuSatirlari(randevular: UyariRandevusu[], tz: string, berberAdi = false): string[] {
  const satirlar = randevular.slice(0, LISTE_SINIRI).map((r) => {
    const g = gunEtiketi(gunAnahtari(new Date(r.starts_at), tz));
    const parcalar = [`${g.gun} ${g.tarih} ${saatEtiketi(r.starts_at, tz)}`];
    if (berberAdi && r.barbers?.name) parcalar.push(r.barbers.name);
    parcalar.push(r.customer_name ?? "—");
    if (r.customer_phone) parcalar.push(telefonGoster(r.customer_phone));
    return parcalar.join(" · ");
  });
  if (randevular.length > LISTE_SINIRI) satirlar.push(metin.panel.uyari.fazla(randevular.length - LISTE_SINIRI));
  return satirlar;
}
