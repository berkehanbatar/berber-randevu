import type { FiyatSatiri, Randevu } from "@/veri/tipler";

const kucuk = (s: string) => s.toLocaleLowerCase("tr-TR").trim();

// Tek dokunuşla eklenen yaygın hizmetler (adlar ../../src/lib/cakisma.ts'in tanıdıklarıyla aynı yazılır).
const HAZIR = ["Saç kesimi", "Sakal tıraşı", "Saç + sakal", "Çocuk saç kesimi", "Saç yıkama", "Fön", "Saç boyama", "Ustura tıraş", "Cilt bakımı", "Ağda"];
export const hazirHizmetler = (mevcut: string[]) => HAZIR.filter((h) => !mevcut.some((m) => kucuk(m) === kucuk(h)));

// Addan tür tahmini; kişi değiştirebilir. Numaralar service_categories (migration 6 ve 9).
export function turTahmini(ad: string): number | null {
  const a = kucuk(ad);
  if (a.length < 2) return null;
  if (a.includes("+") || a.includes("paket")) return 6;
  if (/ağda|kaş/.test(a)) return 4;
  if (/sakal|bıyık|ustura/.test(a)) return 2;
  if (/bakım|maske|buhar|masaj|cilt|manikür|pedikür/.test(a)) return 3;
  if (/saç|kesim|fön|boya|perma|keratin|röfle|çocuk/.test(a)) return 1;
  if (/tıraş/.test(a)) return 2;
  return 5;
}

// "500", "499,90" -> sayı; boş -> null (yapmıyor); yazım hatası -> undefined
export function fiyatCoz(s: string): number | null | undefined {
  const v = s.trim();
  if (!v) return null;
  return /^\d{1,7}([.,]\d{1,2})?$/.test(v) ? Number(v.replace(",", ".")) : undefined;
}
export const fiyatYaz = (n: number) => String(n).replace(".", ",");

// Listedeki fiyat kutusu: seçili kuaförlerin hepsinde aynıysa değer, değilse ipucu.
export function ortakFiyat(fiyatlar: FiyatSatiri[], hizmet: string, kuaforler: string[]): { deger: string; ipucu: string } {
  const f = kuaforler.map((k) => fiyatlar.find((x) => x.service_id === hizmet && x.barber_id === k)?.price ?? null);
  const dolu = f.filter((x): x is number => x !== null);
  if (!dolu.length) return { deger: "", ipucu: "Fiyat yaz" };
  const [az, cok] = [Math.min(...dolu), Math.max(...dolu)];
  if (dolu.length === f.length && az === cok) return { deger: fiyatYaz(az), ipucu: "" };
  return { deger: "", ipucu: az === cok ? fiyatYaz(az) : `${fiyatYaz(az)}–${fiyatYaz(cok)}` };
}

// "Kapıdan geldi" saatleri: şimdiden geriye çeyrek saatler, yeniden eskiye. dolu = kuaförün o saatte kaydı var.
export function gecmisSaatler(simdi: number, saatYaz: (iso: string) => string, randevular: Randevu[], kuafor: string | null, adet = 24): { saat: string; dolu: boolean }[] {
  const ceyrek = 15 * 60_000;
  const son = Math.floor(simdi / ceyrek) * ceyrek;
  const kayitlar = randevular.filter((r) => r.barber_id === kuafor && r.status !== "cancelled" && r.status !== "no_show").map((r) => [Date.parse(r.starts_at), Date.parse(r.ends_at)]);
  return Array.from({ length: adet }, (_, i) => {
    const bas = son - i * ceyrek;
    return { saat: saatYaz(new Date(bas).toISOString()), dolu: kayitlar.some(([a, b]) => a < bas + 2 * ceyrek && b > bas) };
  });
}
