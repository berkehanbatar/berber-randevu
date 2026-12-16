// Panel takvimi: adres üretimi ve saat ızgarası hücreleri. Saf fonksiyonlar (sunucu ve istemci kullanır).
import { BALONCUK_DK, dakika } from "./saatler";
import { araligiCoz, gunBaslangici, isoGun } from "./zaman";

export type TakvimAdresi = {
  g: string;
  v: "gun" | "hafta";
  b: string | null;
  // Boş hücreden gelince yeni randevu formu bu berber/gün/saatle açılır.
  yeni?: { berber: string; gun: string; saat: string };
};

export function takvimAdresi(a: TakvimAdresi): string {
  const p = new URLSearchParams({ g: a.g, v: a.v });
  if (a.b) p.set("b", a.b);
  if (a.yeni) {
    p.set("yb", a.yeni.berber);
    p.set("yg", a.yeni.gun);
    p.set("ys", a.yeni.saat);
  }
  return `/panel?${p}`;
}

export type Hucre = {
  dk: number; // gün başından dakika
  durum: "bos" | "dolu";
  gecmis: boolean;
  randevuId?: string;
  ad?: string | null;
  ilk?: boolean; // randevunun ilk hücresi (ad yalnız burada yazılır)
};

type Saat = { weekday: number; start_time: string; end_time: string };
type Izin = { period: string };
type Randevu = { id: string; starts_at: string; ends_at: string; status: string; customer_name: string | null };

// Bir berberin bir günü: çalışma aralıklarındaki 30 dk'lık hücreler. İzinli hücreler hiç çıkmaz.
export function gunHucreleri(p: {
  gun: string;
  tz: string;
  simdi: number;
  saatler: Saat[];
  ekSaatler?: { day: string; start_time: string; end_time: string }[]; // güne özel (migration 45)
  izinler: Izin[];
  randevular: Randevu[];
}): Hucre[] {
  const bas = Date.parse(gunBaslangici(p.gun, p.tz));
  const hafta = isoGun(p.gun);
  const izinler = p.izinler.map((i) => araligiCoz(i.period)).filter((x) => x !== null);
  const aktif = p.randevular
    .filter((r) => r.status !== "cancelled")
    .map((r) => ({ ...r, a: Date.parse(r.starts_at), b: Date.parse(r.ends_at) }));
  const dakikalar = new Set<number>();
  const araliklar = [...p.saatler.filter((s) => s.weekday === hafta), ...(p.ekSaatler ?? []).filter((e) => e.day === p.gun)];
  for (const s of araliklar) {
    const son = dakika(s.end_time);
    for (let dk = dakika(s.start_time); dk + BALONCUK_DK <= son; dk += BALONCUK_DK) dakikalar.add(dk);
  }
  const sonuc: Hucre[] = [];
  let oncekiId: string | undefined;
  for (const dk of [...dakikalar].sort((x, y) => x - y)) {
    const a = bas + dk * 60_000;
    const b = a + BALONCUK_DK * 60_000;
    if (izinler.some(([ia, ib]) => ia < b && ib > a)) continue;
    // "Gelmedi" saati boşaltır (DB kısıtı no_show'u saymaz, yerine kapıdan gelen yazılabilir):
    // aynı hücrede başka kayıt varsa o gösterilir, gelmedi kaydı yalnız tek başınaysa görünür.
    const ortusen = aktif.filter((x) => x.a < b && x.b > a);
    const r = ortusen.find((x) => x.status !== "no_show") ?? ortusen[0];
    const gecmis = b <= p.simdi;
    if (r) {
      sonuc.push({ dk, durum: "dolu", gecmis, randevuId: r.id, ad: r.customer_name, ilk: r.id !== oncekiId });
      oncekiId = r.id;
    } else {
      sonuc.push({ dk, durum: "bos", gecmis });
      oncekiId = undefined;
    }
  }
  return sonuc;
}
