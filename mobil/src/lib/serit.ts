import { useSyncExternalStore } from "react";

// Ekranın altında birkaç saniye görünen işlem sonucu ("Geldi işaretlendi · Gelmedi yap").
export type Serit = { no: number; metin: string; eylem?: { ad: string; bas: () => void } } | null;
let deger: Serit = null;
let no = 0;
let sayac: ReturnType<typeof setTimeout> | undefined;
const dinleyen = new Set<() => void>();
const yaz = (v: Serit) => {
  deger = v;
  dinleyen.forEach((d) => d());
};
export const seritKapat = () => {
  clearTimeout(sayac);
  yaz(null);
};
export function seritGoster(metin: string, eylem?: { ad: string; bas: () => void }) {
  clearTimeout(sayac);
  yaz({ no: ++no, metin, eylem });
  // Düğmesi olan ya da uzun metin okunup dokunulabilsin diye daha uzun kalır.
  sayac = setTimeout(() => yaz(null), eylem ? 7000 : 2500 + metin.length * 40);
}
export const useSerit = () =>
  useSyncExternalStore((d) => { dinleyen.add(d); return () => void dinleyen.delete(d); }, () => deger, () => deger);
