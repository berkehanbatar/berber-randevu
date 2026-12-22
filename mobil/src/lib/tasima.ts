import { useSyncExternalStore } from "react";

// "Takvimde taşı": seçilen randevu, takvimde boş bir saate dokununca oraya taşınır.
export type Tasinan = { id: string; ad: string } | null;
let deger: Tasinan = null;
const dinleyen = new Set<() => void>();
export const tasimaAyarla = (v: Tasinan) => {
  deger = v;
  dinleyen.forEach((d) => d());
};
export const useTasima = () =>
  useSyncExternalStore((d) => { dinleyen.add(d); return () => void dinleyen.delete(d); }, () => deger, () => deger);
