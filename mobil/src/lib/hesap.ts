// Panel hesapları: sıradaki randevu, müşteri özeti, rapor. Saf fonksiyonlar (birim testli).
import type { CanliDurum, Randevu } from "../veri/tipler";
import { dakika, gunAnahtari, gunBaslangici, gunEkle, isoGun, type Hucre } from "../site";

const ms = (iso: string) => Date.parse(iso);
export const etkin = (r: Randevu) => r.status !== "cancelled";

// Süren (koltuktaki) randevular ve sıradaki. Süren: saati gelmiş, bitmemiş; "gelmedi" değil.
export function siradaki(randevular: Randevu[], simdi: number) {
  const s = [...randevular].sort((a, b) => ms(a.starts_at) - ms(b.starts_at));
  return {
    koltukta: s.filter((r) => (r.status === "confirmed" || r.status === "completed") && ms(r.starts_at) <= simdi && ms(r.ends_at) > simdi),
    siradaki: s.find((r) => r.status === "confirmed" && ms(r.starts_at) > simdi) ?? null,
  };
}

// Kilit ekranında ne görünmeli? migration 58 _mobil_canli_durum ile aynı kural.
export function canliDurum(
  randevular: Randevu[], simdi: number, tz: string, once: number, kuaforAdi: (id: string) => string, kapsam: string[],
): CanliDurum | null {
  const tek = kapsam.length === 1;
  const uygun = randevular
    .filter((r) => r.status === "confirmed" && kapsam.includes(r.barber_id))
    .sort((a, b) => ms(a.starts_at) - ms(b.starts_at) || (a.id < b.id ? -1 : 1));
  const r = uygun.find((x) => ms(x.starts_at) <= simdi + once * 60_000 && (ms(x.starts_at) > simdi || (tek && ms(x.ends_at) > simdi)));
  if (!r) return null;
  const bugun = gunAnahtari(new Date(simdi), tz);
  const sonra = uygun.slice(uygun.indexOf(r) + 1).filter((x) => gunAnahtari(new Date(x.starts_at), tz) === bugun);
  return {
    faz: ms(r.starts_at) > simdi ? "bekliyor" : "koltukta",
    id: r.id, bas: ms(r.starts_at), bit: ms(r.ends_at),
    hizmet: [...r.hizmetler].sort().join(", "),
    kuafor: kuaforAdi(r.barber_id),
    sonraki: sonra[0] ? ms(sonra[0].starts_at) : null,
    kalan: sonra.length,
  };
}

// "1 sa 05 dk", "12 dk", "1 dk'dan az"
export function kalanSure(fark: number): string {
  const dk = Math.ceil(fark / 60_000);
  if (dk <= 0) return "şimdi";
  if (dk < 60) return `${dk} dk`;
  const s = Math.floor(dk / 60);
  if (s >= 24) return `${Math.floor(s / 24)} gün${s % 24 ? ` ${s % 24} sa` : ""}`;
  return dk % 60 ? `${s} sa ${String(dk % 60).padStart(2, "0")} dk` : `${s} sa`;
}
// Büyük sayaç: "12:05" (dk:sn) ya da "1:12:05"
export function sayac(fark: number): string {
  const sn = Math.max(0, Math.ceil(fark / 1000));
  const iki = (n: number) => String(n).padStart(2, "0");
  const s = Math.floor(sn / 3600);
  return s ? `${s}:${iki(Math.floor((sn % 3600) / 60))}:${iki(sn % 60)}` : `${iki(Math.floor(sn / 60))}:${iki(sn % 60)}`;
}

// ------------------------------------------------------------------ müşteriler
export type Musteri = {
  telefon: string;
  ad: string;
  gelen: number;
  gelmeyen: number;
  iptal: number;
  toplam: number;
  sonGelis: string | null;
  sonrakiRandevu: string | null;
  ortalamaGun: number | null; // gelişler arası ortalama gün (en az 3 geliş)
  uzaklasti: boolean; // her zamanki aralığını belirgin aştı, ileri randevusu yok
  randevular: Randevu[]; // yeniden eskiye
};

// Telefonu olan randevular numaraya göre gruplanır. Yeni veri toplanmaz: salonun zaten gördüğü
// randevu kayıtlarının özetidir; anonimleşen kayıtlarda telefon olmadığı için kendiliğinden düşer.
export function musteriler(randevular: Randevu[], simdi: number): Musteri[] {
  const m = new Map<string, Randevu[]>();
  for (const r of randevular) if (r.customer_phone) m.set(r.customer_phone, [...(m.get(r.customer_phone) ?? []), r]);
  return [...m].map(([telefon, l]) => {
    const s = l.sort((a, b) => ms(b.starts_at) - ms(a.starts_at));
    const gelenler = s.filter((r) => r.status === "completed");
    const ileri = s.filter((r) => r.status === "confirmed" && ms(r.starts_at) > simdi);
    const son = gelenler[0]?.starts_at ?? null;
    const ort =
      gelenler.length >= 3 ? Math.round((ms(gelenler[0].starts_at) - ms(gelenler.at(-1)!.starts_at)) / 86_400_000 / (gelenler.length - 1)) : null;
    const gecen = son ? (simdi - ms(son)) / 86_400_000 : 0;
    return {
      telefon,
      ad: s.find((r) => r.customer_name)?.customer_name ?? "—",
      gelen: gelenler.length,
      gelmeyen: s.filter((r) => r.status === "no_show").length,
      iptal: s.filter((r) => r.status === "cancelled").length,
      toplam: gelenler.reduce((t, r) => t + (r.price ?? 0), 0),
      sonGelis: son,
      sonrakiRandevu: ileri.at(-1)?.starts_at ?? null,
      ortalamaGun: ort,
      uzaklasti: !ileri.length && ort !== null && ort > 0 && gecen > Math.max(ort * 1.6, ort + 7),
      randevular: s,
    };
  });
}

const sade = (s: string) => s.toLocaleLowerCase("tr").trim();
// Ad parçası ya da telefonun herhangi bir parçası (ör. son 4 hane).
export function musteriAra(liste: Musteri[], sorgu: string): Musteri[] {
  const q = sade(sorgu);
  if (!q) return liste;
  const rakam = q.replace(/\D/g, "").replace(/^0/, "");
  return liste.filter((m) => sade(m.ad).includes(q) || (rakam.length >= 2 && m.telefon.includes(rakam)));
}

// ------------------------------------------------------------------ rapor
export type Rapor = {
  kazanc: number;
  kesim: number;
  gelmedi: number;
  iptal: number;
  gelmemeOrani: number; // 0–1, sonucu belli randevular içinde
  internetOrani: number; // 0–1
  isaretsiz: number;
  kuaforler: { id: string; kesim: number; kazanc: number }[];
  hizmetler: { ad: string; adet: number }[];
  gunler: { gun: string; kazanc: number; kesim: number }[];
  haftaGunu: number[]; // Pzt..Paz kesim sayısı
  saatler: { saat: number; adet: number }[];
};

// bas dahil, son hariç (YYYY-MM-DD). Kazanç yalnız "geldi" randevuların kayıtlı fiyatıdır.
export function rapor(randevular: Randevu[], bas: string, son: string, tz: string, simdi: number): Rapor {
  const [a, b] = [ms(gunBaslangici(bas, tz)), ms(gunBaslangici(son, tz))];
  const l = randevular.filter((r) => ms(r.starts_at) >= a && ms(r.starts_at) < b);
  const gelen = l.filter((r) => r.status === "completed");
  const gelmedi = l.filter((r) => r.status === "no_show").length;
  const topla = (x: Randevu[]) => x.reduce((t, r) => t + (r.price ?? 0), 0);
  const grupla = <K,>(anahtar: (r: Randevu) => K) => {
    const m = new Map<K, Randevu[]>();
    for (const r of gelen) m.set(anahtar(r), [...(m.get(anahtar(r)) ?? []), r]);
    return m;
  };
  const gune = grupla((r) => gunAnahtari(new Date(r.starts_at), tz));
  const gunler: Rapor["gunler"] = [];
  for (let g = bas; g < son; g = gunEkle(g, 1)) gunler.push({ gun: g, kazanc: topla(gune.get(g) ?? []), kesim: gune.get(g)?.length ?? 0 });
  const hizmet = new Map<string, number>();
  for (const r of gelen) for (const h of r.hizmetler) hizmet.set(h, (hizmet.get(h) ?? 0) + 1);
  const haftaGunu = Array<number>(7).fill(0);
  for (const g of gunler) haftaGunu[isoGun(g.gun) - 1] += g.kesim;
  const saat = grupla((r) => {
    const g = gunAnahtari(new Date(r.starts_at), tz);
    return Math.floor((ms(r.starts_at) - ms(gunBaslangici(g, tz))) / 3_600_000);
  });
  const kayitli = l.filter((r) => etkin(r) && r.source !== "walk_in");
  return {
    kazanc: topla(gelen),
    kesim: gelen.length,
    gelmedi,
    iptal: l.filter((r) => r.status === "cancelled").length,
    gelmemeOrani: gelen.length + gelmedi ? gelmedi / (gelen.length + gelmedi) : 0,
    internetOrani: kayitli.length ? kayitli.filter((r) => r.source === "online").length / kayitli.length : 0,
    isaretsiz: isaretsizler(l, simdi).length,
    kuaforler: [...grupla((r) => r.barber_id)].map(([id, x]) => ({ id, kesim: x.length, kazanc: topla(x) })).sort((x, y) => y.kazanc - x.kazanc),
    hizmetler: [...hizmet].map(([ad, adet]) => ({ ad, adet })).sort((x, y) => y.adet - x.adet),
    gunler,
    haftaGunu,
    saatler: [...saat].map(([s, x]) => ({ saat: s, adet: x.length })).sort((x, y) => x.saat - y.saat),
  };
}

// Bitmiş, son 7 gün içinde, hâlâ "onaylı" (panel_mark_attendance penceresi).
export const isaretsizler = (l: Randevu[], simdi: number) =>
  l.filter((r) => r.status === "confirmed" && ms(r.ends_at) <= simdi && ms(r.ends_at) > simdi - 7 * 86_400_000);
// DB kuralı: "geldi" bitişten sonra, "gelmedi" başlangıçtan sonra, ikisi de 7 gün içinde.
export function isaretlenebilir(r: Randevu, simdi: number) {
  const pencere = r.status !== "cancelled" && ms(r.ends_at) > simdi - 7 * 86_400_000;
  return { geldi: pencere && ms(r.ends_at) <= simdi && r.status !== "completed", gelmedi: pencere && ms(r.starts_at) <= simdi && r.status !== "no_show" };
}

// Müşteriye gönderilecek boş saat listesi: "10:00, 10:30, 14:00"
// enErken: gün başından dakika; bugün için şimdiki dakika verilir (başlamış saat önerilmez).
export const bosSaatler = (h: Hucre[], enErken = -1) => h.filter((x) => x.durum === "bos" && x.dk > enErken).map((x) => x.dk);

// ------------------------------------------------------------------ saat ızgarası
// Sitedeki panelle aynı renk dili: bos yeşil, dolu kırmızı, gecmis gri, kapali beyaz.
export type SaatHucresi = { dk: number; durum: "bos" | "dolu" | "gecmis" | "kapali"; r?: Randevu; devam?: boolean };
type Aralik = { start_time: string; end_time: string };
// Bir kuaförün bir günü: çalışma saatlerindeki yarım saatler, artı mesai dışına yazılmış randevular.
// saatler ve ekler o kuaförün, izinler çözülmüş [baş, son) anlarıdır.
export function gunSaatleri(p: {
  gun: string; tz: string; simdi: number; saatler: (Aralik & { weekday: number })[]; ekler: (Aralik & { day: string })[]; izinler: [number, number][]; randevular: Randevu[];
}): SaatHucresi[] {
  const gb = ms(gunBaslangici(p.gun, p.tz));
  const gs = ms(gunBaslangici(gunEkle(p.gun, 1), p.tz));
  const l = p.randevular.filter((r) => etkin(r) && ms(r.starts_at) >= gb && ms(r.starts_at) < gs).sort((a, b) => ms(a.starts_at) - ms(b.starts_at));
  const dkler = new Set<number>();
  for (const s of [...p.saatler.filter((x) => x.weekday === isoGun(p.gun)), ...p.ekler.filter((x) => x.day === p.gun)])
    for (let dk = dakika(s.start_time); dk + 30 <= dakika(s.end_time); dk += 30) dkler.add(dk);
  const ortusur = (r: Randevu, dk: number) => ms(r.starts_at) < gb + (dk + 30) * 60_000 && ms(r.ends_at) > gb + dk * 60_000;
  for (const r of l) if (![...dkler].some((dk) => ortusur(r, dk))) dkler.add(Math.round((ms(r.starts_at) - gb) / 60_000));
  let onceki: string | undefined;
  return [...dkler].sort((a, b) => a - b).map((dk): SaatHucresi => {
    const [a, b] = [gb + dk * 60_000, gb + (dk + 30) * 60_000];
    // "Gelmedi" saati boşaltır: yerine yazılan varsa o görünür.
    const o = l.filter((r) => ortusur(r, dk));
    const r = o.find((x) => x.status !== "no_show") ?? o[0];
    const devam = !!r && r.id === onceki;
    onceki = r?.id;
    if (r) return { dk, r, devam, durum: b <= p.simdi || r.status === "no_show" ? "gecmis" : "dolu" };
    if (a <= p.simdi) return { dk, durum: "gecmis" };
    return { dk, durum: p.izinler.some(([x, y]) => x < b && y > a) ? "kapali" : "bos" };
  });
}
// Kapalı bir aralığın içinden [a, b) açılınca geriye kalan kapalı parçalar.
export const izindenCikar = ([x, y]: [number, number], [a, b]: [number, number]) =>
  ([[x, Math.min(a, y)], [Math.max(b, x), y]] as [number, number][]).filter(([p, q]) => q > p);
