import { metin } from "@/lib/metinler";

// Randevuya kalan süre, okunur metin. Geçmişte kalmışsa null.
// Dakika yukarı yuvarlanır: 14 dk 10 sn kala "15 dk kaldı" der, randevu kaçmış gibi göstermez.
export function kalanSure(baslangicIso: string, simdi: number): string | null {
  const ms = Date.parse(baslangicIso) - simdi;
  if (!(ms > 0)) return null;
  const dk = Math.ceil(ms / 60_000);
  if (dk <= 1) return metin.geriSayim.birazdan;
  if (dk < 60) return metin.geriSayim.dakika(dk);
  const saat = Math.floor(dk / 60);
  if (saat < 24) return metin.geriSayim.saat(saat, dk % 60);
  return metin.geriSayim.gun(Math.floor(saat / 24), saat % 24);
}

// Bir sonraki metin değişimine kadar bekleme (ms): 1 saatten azken dakikada bir, sonra seyrek.
export function yenilemeAraligi(baslangicIso: string, simdi: number): number {
  const ms = Date.parse(baslangicIso) - simdi;
  if (ms <= 60 * 60_000) return 15_000;
  return 60_000;
}
