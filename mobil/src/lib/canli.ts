// iOS dışı (web önizleme): Canlı Etkinlik ve widget yoktur. Gerçeği: canli.ios.ts
import type { CanliDurum, Randevu } from "@/veri/tipler";

export type CanliBildirici = (tur: "baslat" | "etkinlik" | "bitti", jeton: string | null, durum?: CanliDurum) => void;
export const canliVar = false;
export const istenenCanli = (): string | null => null;
export function canliDinle(_bildir: CanliBildirici): () => void {
  return () => {};
}
export async function canliEsitle(_durum: CanliDurum | null, _bildir: CanliBildirici, _zorla = false): Promise<void> {}
export function widgetGuncelle(_p: { randevular: Randevu[]; tz: string; kuaforAdi: (id: string) => string; kapsam: string[] } | null): void {}
