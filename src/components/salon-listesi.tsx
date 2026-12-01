"use client";

import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState, ViewTransition, type CSSProperties } from "react";
import { metin } from "@/lib/metinler";
import { BerberDiregi } from "@/components/anasayfa/berber-diregi";
import { RandevuDugmesi } from "@/components/anasayfa/randevu-dugmesi";
import { SalonBasi } from "@/components/anasayfa/salon-basi";

type SalonOzet = { id: string; slug: string; name: string; address: string | null; city: string };

// Salon bölümü: başlık + sayaç, yapışkan şehir çipleri (yalnız birden çok şehir varsa),
// sticky panel yığını. Filtre değişiminde `as:filtre-once` (setSehir'den önce) ve
// `as:filtre-sonra` (DOM güncellenince, useLayoutEffect) olayları window'a yayınlanır (Flip için).
export function SalonListesiFiltreli({ salonlar }: { salonlar: SalonOzet[] }) {
  const a = metin.anasayfa.salonlar;
  const sehirler = useMemo(
    () => [...new Set(salonlar.map((s) => s.city))].sort((x, y) => x.localeCompare(y, "tr")),
    [salonlar],
  );
  const [sehir, setSehir] = useState<string | null>(null);
  // Süzme sonucu ekran okuyucuya duyurulur (ilk yüklemede değil, yalnız filtre değişince).
  const [duyur, setDuyur] = useState(false);
  const gorunen = sehir ? salonlar.filter((s) => s.city === sehir) : salonlar;
  const cokSehir = sehirler.length > 1;
  const kompakt = gorunen.length > 6;

  const ilk = useRef(true);
  useLayoutEffect(() => {
    if (ilk.current) {
      ilk.current = false;
      return;
    }
    window.dispatchEvent(new Event("as:filtre-sonra"));
  }, [sehir]);

  const sec = (s: string | null) => {
    if (s === sehir) return;
    window.dispatchEvent(new Event("as:filtre-once"));
    setSehir(s);
    setDuyur(true);
  };

  return (
    <div data-imlec-alan className="as-salon-kok">
      <SalonBasi sayi={gorunen.length} />
      <p className="sr-only" aria-live="polite">
        {duyur ? a.sayac(gorunen.length) : ""}
      </p>

      {cokSehir && (
        <div data-filtre role="group" aria-label={metin.liste.sehirFiltresi} className="as-filtre">
          {[null, ...sehirler].map((s) => {
            const secili = sehir === s;
            return (
              <button
                key={s ?? "__tumu"}
                type="button"
                aria-pressed={secili}
                onClick={() => sec(s)}
                className="as-cip"
              >
                {s ?? metin.liste.tumSehirler}
                {secili ? <span data-filtre-cizgi data-flip-id="filtre-cizgi" aria-hidden="true" className="as-cip-cizgi" /> : null}
              </button>
            );
          })}
        </div>
      )}

      <ul className={kompakt ? "as-paneller as-paneller--kompakt" : "as-paneller"}>
        {gorunen.map((s, i) => (
          <li
            key={s.id}
            data-salon-panel
            data-flip-id={s.id}
            className="as-panel"
            style={{ "--i": i } as CSSProperties}
          >
            <div data-panel-ic className="as-panel-ic">
              <div className="as-panel-metin">
                {cokSehir && (
                  <p className="as-panel-sehir">
                    <em>{a.sehirSerif(s.city)}</em>
                  </p>
                )}
                <h3 className="as-panel-ad">
                  <Link href={`/${s.slug}`} className="as-panel-ad-bag">
                    {/* `salon-ad-{slug}`: salon tabelasının adına morf eder (marka-hareket.css). */}
                    <ViewTransition name={`salon-ad-${s.slug}`} share="ad-morf" default="none">
                      <span>{s.name}</span>
                    </ViewTransition>
                  </Link>
                </h3>
                {s.address ? <p className="as-panel-adres">{s.address}</p> : null}
              </div>
              <span aria-hidden="true" className="as-panel-direk">
                <BerberDiregi boyut="mini" />
              </span>
              <RandevuDugmesi href={`/${s.slug}/randevu`} className="as-panel-dugme">
                {metin.liste.randevuAl}
              </RandevuDugmesi>
            </div>
            <span data-panel-karartma aria-hidden="true" className="as-panel-karartma" />
          </li>
        ))}
      </ul>
    </div>
  );
}
