// Berber başına fiyat hesapları (istemci ve sunucu ortak, saf fonksiyonlar).
// Bir berberin fiyatı olmayan hizmeti o berber yapmaz.

export type Fiyat = { barber_id: string; service_id: string; price: number };

export const EN_COK_HIZMET = 5;

// Berber seçilen hizmetlerin hepsini yapıyorsa toplam fiyat, yoksa null.
export function berberToplami(fiyatlar: Fiyat[], berberId: string, hizmetIdleri: string[]): number | null {
  let toplam = 0;
  for (const h of hizmetIdleri) {
    const f = fiyatlar.find((x) => x.barber_id === berberId && x.service_id === h);
    if (!f) return null;
    toplam += f.price;
  }
  return toplam;
}

// Seçilen hizmetlerin hepsini yapan berberler ve toplam fiyatları.
export function uygunBerberler<B extends { id: string }>(
  berberler: B[],
  fiyatlar: Fiyat[],
  hizmetIdleri: string[],
): (B & { toplam: number })[] {
  return berberler.flatMap((b) => {
    const t = berberToplami(fiyatlar, b.id, hizmetIdleri);
    return t === null ? [] : [{ ...b, toplam: t }];
  });
}

// En düşük ve en yüksek değer; liste boşsa null.
export function aralik(degerler: number[]): { en: number; enCok: number } | null {
  if (degerler.length === 0) return null;
  return { en: Math.min(...degerler), enCok: Math.max(...degerler) };
}
