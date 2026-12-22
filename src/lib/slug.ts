// Salon adından sayfa adresi: "Usta'nın Yeri Kuaför" -> "ustanin-yeri-kuafor". Adres doluysa ya da
// ayrılmışsa sonuna sayı eklemek veritabanının işi (migration 59, kayit_salon_ac).
const HARF: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };
export function slugYap(ad: string): string {
  const s = ad
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşü]/g, (h) => HARF[h])
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 55)
    .replace(/^-+|-+$/g, "");
  return s.length >= 2 ? s : "kuafor-salonu";
}
