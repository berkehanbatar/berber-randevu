// Berber fotoğrafı: herkese açık "barber-photos" kovasındaki dosyanın adresi ve fotoğraf yoksa baş harfler.

export const FOTO_KOVA = "barber-photos";
export const FOTO_EN_COK_BAYT = 200 * 1024; // kova sınırıyla aynı (migration 10)
export const FOTO_BOYUT = 400; // px, kare

export function fotoAdresi(yol: string | null | undefined): string | null {
  if (!yol) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${FOTO_KOVA}/${yol}`;
}

// Salon fotoğrafları (migration 30): oran korunur, uzun kenar en çok SALON_FOTO_KENAR px.
export const SALON_FOTO_KOVA = "salon-photos";
export const SALON_FOTO_EN_COK_BAYT = 500 * 1024; // kova sınırıyla aynı
export const SALON_FOTO_KENAR = 1280;
export const SALON_FOTO_EN_COK = 8;

export function salonFotoAdresi(yol: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${SALON_FOTO_KOVA}/${yol}`;
}

export function basHarfler(ad: string): string {
  return ad
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toLocaleUpperCase("tr"))
    .join("");
}
