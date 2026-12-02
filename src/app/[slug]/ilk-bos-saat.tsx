"use client";

import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { ilkBosSaatler } from "@/app/actions";
import { metin } from "@/lib/metinler";
import { gunAnahtari, gunEkle, gunEtiketi, saatEtiketi } from "@/lib/zaman";

// Salon sayfası önbellekte durur; boş saatler sayfa açıldıktan sonra tek istekle gelir.
const Baglam = createContext<{ saatler: Record<string, string>; tz: string } | null>(null);

export function IlkBosSaglayici({ slug, tz, children }: { slug: string; tz: string; children: ReactNode }) {
  const [saatler, setSaatler] = useState<Record<string, string>>({});
  useEffect(() => {
    let iptal = false;
    ilkBosSaatler(slug)
      .then((s) => {
        if (!iptal && s.ok) setSaatler(s.saatler);
      })
      .catch(() => {});
    return () => {
      iptal = true;
    };
  }, [slug]);
  return <Baglam value={{ saatler, tz }}>{children}</Baglam>;
}

// Kart içindeki satır: yer baştan ayrılır (veri gelince kart boyu oynamasın).
export function IlkBosEtiket({ id }: { id: string }) {
  const b = use(Baglam);
  const an = b?.saatler[id];
  let yazi = "";
  if (b && an) {
    const bugun = gunAnahtari(new Date(), b.tz);
    const gun = gunAnahtari(new Date(an), b.tz);
    const gunAdi =
      gun === bugun
        ? metin.salon.ilkBosBugun
        : gun === gunEkle(bugun, 1)
          ? metin.salon.ilkBosYarin
          : gunEtiketi(gun).gun;
    yazi = metin.salon.ilkBos(gunAdi, saatEtiketi(an, b.tz));
  }
  return (
    <span className="mk-berber-ilkbos" aria-live="polite">
      {yazi}
    </span>
  );
}
