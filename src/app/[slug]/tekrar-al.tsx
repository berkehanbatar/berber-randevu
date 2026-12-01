"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { RotateCcw } from "lucide-react";
import { metin } from "@/lib/metinler";
import type { Berber, Hizmet } from "@/lib/veri";
import type { Fiyat } from "@/lib/fiyat";
import type { Cakisma } from "@/lib/cakisma";
import { gecerliSecim, sonSecimAl, sonSecimDinle, sonSecimHam, sonSecimSil } from "@/lib/son-secim";
import { HalkaliAvatar } from "@/components/marka/berber-karti";
import "@/components/marka/kocan.css";

// Bu cihazda bu salondan daha önce randevu alındıysa aynı berber + hizmetlerle tek dokunuşta başlar.
export function TekrarAl({
  salonSlug,
  berberler,
  hizmetler,
  fiyatlar,
  cakismalar,
}: {
  salonSlug: string;
  berberler: Berber[];
  hizmetler: Hizmet[];
  fiyatlar: Fiyat[];
  cakismalar: Cakisma[];
}) {
  const ham = useSyncExternalStore(sonSecimDinle, sonSecimHam, () => "");
  const s = gecerliSecim(sonSecimAl(ham, salonSlug), {
    hizmetIdleri: hizmetler.map((h) => h.id),
    berberIdleri: berberler.map((b) => b.id),
    fiyatlar,
    cakismalar,
  });
  if (!s) return null;

  const berber = berberler.find((b) => b.id === s.berber)!;
  const adlar = hizmetler.filter((h) => s.hizmetler.includes(h.id)).map((h) => h.name).join(" + ");
  const yol = `/${salonSlug}/randevu?berber=${s.berber}&hizmet=${s.hizmetler.join(",")}`;

  return (
    <section data-kocan-bolum className="mk-kocan-bolum">
      <h2 className="mk-kocan-baslik">{metin.tekrarAl.baslik}</h2>
      <div className="mk-kocan-liste">
        <div className="flex flex-col items-end gap-0.5">
          <Link data-kocan href={yol} className="mk-kocan">
            <span className="mk-kocan-sol">
              <HalkaliAvatar ad={berber.name} yol={berber.photo_path} boyut={48} />
              <span className="mk-kocan-metin">
                <span className="mk-kocan-tarih">{berber.name}</span>
                <span className="mk-kocan-salon">{adlar}</span>
              </span>
            </span>
            <span className="mk-kocan-sag">
              <span aria-hidden="true" data-kocan-ikon className="mk-kocan-ok">
                <RotateCcw />
              </span>
              {metin.tekrarAl.dugme}
            </span>
          </Link>
          <button type="button" onClick={() => sonSecimSil(salonSlug)} className="mk-kocan-kaldir">
            {metin.tekrarAl.kaldir}
          </button>
        </div>
      </div>
    </section>
  );
}
