// Yarım saatlik saat baloncukları: 0 = 00:00–00:30 ... 47 = 23:30–24:00. Saf fonksiyonlar.

export const BALONCUK_SAYISI = 48;
export const BALONCUK_DK = 30;

const iki = (n: number) => String(n).padStart(2, "0");

// "09:30" ya da "09:30:00" -> 570
export function dakika(saat: string): number {
  const [s, d] = saat.split(":").map(Number);
  return s * 60 + d;
}

// 570 -> "09:30"; 1440 -> "24:00"
export function saatMetni(dk: number): string {
  return `${iki(Math.floor(dk / 60))}:${iki(dk % 60)}`;
}

export function baloncukSaati(i: number): string {
  return saatMetni(i * BALONCUK_DK);
}

// Seçili baloncuklar -> birleşik aralıklar. [18,19,20,24] -> 09:00–10:30, 12:00–12:30
export function baloncuklariAraliga(secili: Iterable<number>): { start: string; end: string }[] {
  const s = [...new Set(secili)].filter((i) => Number.isInteger(i) && i >= 0 && i < BALONCUK_SAYISI);
  s.sort((a, b) => a - b);
  const sonuc: { start: string; end: string }[] = [];
  let bas = -1;
  let onceki = -2;
  for (const i of s) {
    if (i !== onceki + 1) {
      if (bas >= 0) sonuc.push({ start: baloncukSaati(bas), end: baloncukSaati(onceki + 1) });
      bas = i;
    }
    onceki = i;
  }
  if (bas >= 0) sonuc.push({ start: baloncukSaati(bas), end: baloncukSaati(onceki + 1) });
  return sonuc;
}

// Kayıtlı aralıklar -> tamamen aralık içinde kalan baloncuklar.
export function araliklariBaloncuga(araliklar: { start_time: string; end_time: string }[]): number[] {
  const sonuc: number[] = [];
  for (let i = 0; i < BALONCUK_SAYISI; i++) {
    const a = i * BALONCUK_DK;
    const b = a + BALONCUK_DK;
    if (araliklar.some((r) => dakika(r.start_time) <= a && b <= dakika(r.end_time))) sonuc.push(i);
  }
  return sonuc;
}
