import { Suspense } from "react";
import { connection } from "next/server";
import { metin } from "@/lib/metinler";
import { gecenAyAnahtari, podyumGetir, salonKartlariGetir, type PodyumSatiri, type SalonKarti } from "@/lib/veri";
import { gunAnahtari } from "@/lib/zaman";
import { SalonListesiFiltreli, type PodyumOzet, type Podyumlar } from "@/components/salon-listesi";
import { BerberDiregi } from "./berber-diregi";
import { SalonBasi } from "./salon-basi";

// 32 bit FNV-1a: günlük tohumlu sıra için (kriptografik değil, yalnız karıştırma).
function ozet32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Günlük tohumlu sıra (plan 3.3): tohum = İstanbul günü; aynı gün herkes aynı sırayı görür.
// Math.random yok: sunucu/istemci ve önbellek tutarlı kalır.
function gunlukSira(kartlar: SalonKarti[], gun: string): SalonKarti[] {
  return kartlar
    .map((k) => ({ k, h: ozet32(`${gun}:${k.id}`) }))
    .sort((a, b) => a.h - b.h || a.k.id.localeCompare(b.k.id))
    .map((x) => x.k);
}

const podyumOzet = (p: PodyumSatiri[]): PodyumOzet[] =>
  p.map(({ id, sira, ortalama, n }) => ({ id, sira, ortalama, n }));

// Podyum okunamazsa (RPC hatası) bölüm gizlenir; sayfa kırılmaz (plan 3.1).
async function podyumGuvenli(sehir: string | null, ay: string): Promise<PodyumOzet[]> {
  try {
    return podyumOzet(await podyumGetir(sehir, ay));
  } catch {
    return [];
  }
}

// Salonlar bölümü: sarmalayıcı + Suspense + veri. page.tsx yalnız <SalonlarBolumu /> koyar.
// Başlık (h2 + sayaç) SalonListesiFiltreli içindedir; page.tsx kendi h2'sini koymamalı.
async function Icerik() {
  await connection();
  // Tarih yalnız connection() sonrası (prerender'a girmez); önbellekli fonksiyonlara argüman olur.
  const simdi = new Date();
  const gun = gunAnahtari(simdi, "Europe/Istanbul");
  const ay = gecenAyAnahtari(simdi);
  const kartlar = await salonKartlariGetir();
  if (kartlar.length === 0)
    return (
      <div className="as-salon-kok">
        <SalonBasi sayi={0} />
        <div className="as-salon-bos">
          <span aria-hidden="true" className="as-salon-bos-direk">
            <BerberDiregi boyut="mini" isik={false} />
          </span>
          <p>{metin.liste.bos}</p>
        </div>
      </div>
    );

  // İl listesi yalnız veritabanındaki aktif salonlardan gelir: podyum yalnız bilinen iller için
  // (önceden) çekilir; istemcideki il seçimi bu anahtarlardan birini okur.
  const sehirler = [...new Set(kartlar.map((k) => k.city))];
  const cokSehir = sehirler.length > 1;
  const [genel, ...ilBazinda] = await Promise.all([
    podyumGuvenli(null, ay),
    ...(cokSehir ? sehirler.map((s) => podyumGuvenli(s, ay)) : []),
  ]);
  const podyum: Podyumlar = {
    ay,
    genel,
    il: Object.fromEntries(cokSehir ? sehirler.map((s, i) => [s, ilBazinda[i] ?? []]) : []),
  };

  return <SalonListesiFiltreli salonlar={gunlukSira(kartlar, gun)} podyum={podyum} />;
}

export function SalonlarBolumu() {
  return (
    <section id="salonlar" data-bolum="salonlar" className="as-salonlar">
      <Suspense
        fallback={
          <div className="as-salon-kok" aria-busy>
            <SalonBasi />
            <div className="as-salon-iskelet">
              <span className="sr-only">{metin.genel.yukleniyor}</span>
            </div>
          </div>
        }
      >
        <Icerik />
      </Suspense>
    </section>
  );
}
