// iOS dışı (web önizleme): App Store yoktur. Gerçeği: satin-al.ios.ts
export type SatinAlmaHatasi = "vazgecildi" | "onay-bekliyor" | "hata";
export const satinAlmaVar = false;
export async function uyelikFiyati(): Promise<string | null> {
  return null;
}
export async function satinAl(_salonId: string): Promise<void> {}
export async function geriYukle(_isle: (makbuz: string) => Promise<void>): Promise<number> {
  return 0;
}
export function satinAlmaDinle(_isle: (makbuz: string) => Promise<void>, _hata: (h: SatinAlmaHatasi) => void): () => void {
  return () => {};
}
export async function aboneligiYonet(): Promise<void> {}
