import { Suspense } from "react";
import { connection } from "next/server";
import { metin } from "@/lib/metinler";
import { salonlariGetir } from "@/lib/veri";
import { SalonListesiFiltreli } from "@/components/salon-listesi";
import { BerberDiregi } from "./berber-diregi";
import { SalonBasi } from "./salon-basi";

// Salonlar bölümü: sarmalayıcı + Suspense + veri. page.tsx yalnız <SalonlarBolumu /> koyar.
// Başlık (h2 + sayaç) SalonListesiFiltreli içindedir; page.tsx kendi h2'sini koymamalı.
async function Icerik() {
  await connection();
  const salonlar = await salonlariGetir();
  if (salonlar.length === 0)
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
  // İstemciye yalnız listede gereken alanlar gider.
  const ozet = salonlar.map(({ id, slug, name, address, city }) => ({ id, slug, name, address, city }));
  return <SalonListesiFiltreli salonlar={ozet} />;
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
