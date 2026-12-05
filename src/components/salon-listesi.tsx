"use client";

import Image from "next/image";
import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState, ViewTransition, type CSSProperties } from "react";
import { metin } from "@/lib/metinler";
import { basHarfler } from "@/lib/foto";
import { BerberDiregi } from "@/components/anasayfa/berber-diregi";
import { RandevuDugmesi } from "@/components/anasayfa/randevu-dugmesi";
import { SalonBasi } from "@/components/anasayfa/salon-basi";
import { Madalyon } from "@/components/marka/madalyon";
import { PuanOzeti } from "@/components/marka/yildiz";

// İstemciye yalnız kartta görünen alanlar gider (veri.ts SalonKarti ile aynı biçim).
type SalonOzet = {
  id: string;
  slug: string;
  name: string;
  city: string;
  address: string | null;
  kartFoto: string | null;
  kapak: string | null;
  logo: string | null;
  puanOrt: number | null;
  puanSayisi: number | null;
};
export type PodyumOzet = { id: string; sira: number; ortalama: number; n: number };
// ay: "YYYY-MM-01" (geçen ay); genel: tüm iller; il: yalnız bilinen iller (birden çok il varsa).
export type Podyumlar = { ay: string; genel: PodyumOzet[]; il: Record<string, PodyumOzet[]> };

const a = metin.anasayfa.salonlar;

// Kart görseli: salon logosu (migration 37), yoksa seçilmiş berber fotoğrafı (alt="": ad zaten
// metinde, berber adı HTML'e girmez), o da yoksa pirinç madalyonda salonun baş harfleri.
function KartGorsel({ s, boyut }: { s: SalonOzet; boyut: number }) {
  const foto = s.kartFoto;
  return (
    <span data-kart-gorsel aria-hidden="true" className="as-kart-gorsel" style={{ "--boyut": `${boyut}px` } as CSSProperties}>
      {s.logo ? (
        // Logo oranı korunur (contain), açık zeminde. Dosya en çok 512 px.
        <Image src={s.logo} alt="" width={boyut} height={boyut} loading="lazy" unoptimized className="as-kart-logo" />
      ) : foto ? (
        // unoptimized: dosya zaten 400 px küçültülmüş (BerberAvatar ile aynı gerekçe).
        <Image src={foto} alt="" width={boyut} height={boyut} loading="lazy" unoptimized className="as-kart-foto" />
      ) : (
        <span className="as-kart-harf">{basHarfler(s.name)}</span>
      )}
    </span>
  );
}

// Kart arka planı: salonun kapak fotoğrafı (ilk salon fotoğrafı), üstünde okunurluk için koyu örtü.
function KartKapak({ s }: { s: SalonOzet }) {
  if (!s.kapak) return null;
  return (
    <span aria-hidden="true" className="as-kart-kapak">
      <Image src={s.kapak} alt="" fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" loading="lazy" unoptimized />
    </span>
  );
}

// Salon adı bağlantısı: ::after ile tüm kartı kaplar (randevu düğmesi üstte kalır).
// `salon-ad-{slug}`: salon tabelasının adına morf eder (marka-hareket.css).
function AdBaglantisi({ s }: { s: SalonOzet }) {
  return (
    <Link href={`/${s.slug}`} className="as-kart-bag">
      <ViewTransition name={`salon-ad-${s.slug}`} share="ad-morf" default="none">
        <span>{s.name}</span>
      </ViewTransition>
    </Link>
  );
}

function KartPuani({ s }: { s: SalonOzet }) {
  if (s.puanOrt != null && s.puanSayisi != null)
    return (
      <PuanOzeti
        className="as-kart-puan"
        puan={a.puan(s.puanOrt)}
        ek={a.puanSayisi(s.puanSayisi)}
        etiket={a.puanEtiket(s.puanOrt, s.puanSayisi)}
      />
    );
  return (
    <p className="as-kart-yeni">
      <span aria-hidden="true">{a.yeni}</span>
      <span className="sr-only">{a.yeniEtiket}</span>
    </p>
  );
}

// Salon bölümü: başlık + sayaç, yapışkan şehir çipleri (yalnız birden çok şehir varsa), geçen ayın
// podyumu (boşsa hiç yok) ve kalan salonların kart ızgarası. Filtre değişiminde `as:filtre-once`
// (setSehir'den önce) ve `as:filtre-sonra` (DOM güncellenince, useLayoutEffect) olayları window'a
// yayınlanır (Flip için). Podyum ve ızgara kartları `data-salon-panel` + `data-flip-id` taşır:
// il değişince bir salon podyumdan ızgaraya (ya da tersi) Flip ile kayar.
export function SalonListesiFiltreli({ salonlar, podyum }: { salonlar: SalonOzet[]; podyum: Podyumlar }) {
  const sehirler = useMemo(
    () => [...new Set(salonlar.map((s) => s.city))].sort((x, y) => x.localeCompare(y, "tr")),
    [salonlar],
  );
  const [sehir, setSehir] = useState<string | null>(null);
  // Süzme sonucu ekran okuyucuya duyurulur (ilk yüklemede değil, yalnız filtre değişince).
  const [duyur, setDuyur] = useState(false);
  const gorunen = sehir ? salonlar.filter((s) => s.city === sehir) : salonlar;
  const cokSehir = sehirler.length > 1;

  // Seçili il bilinen bir il değilse (olmamalı) podyum gösterilmez.
  const podyumSatirlari = sehir ? (Object.hasOwn(podyum.il, sehir) ? podyum.il[sehir] : []) : podyum.genel;
  const kimlik = new Map(gorunen.map((s) => [s.id, s]));
  const kursu = podyumSatirlari
    .filter((p) => kimlik.has(p.id))
    .sort((x, y) => x.sira - y.sira)
    .slice(0, 3)
    .map((p) => ({ p, s: kimlik.get(p.id)! }));
  const podyumda = new Set(kursu.map((x) => x.s.id));
  // Podyumdaki salonlar ızgarada tekrar edilmez (plan 5.3).
  const izgara = gorunen.filter((s) => !podyumda.has(s.id));
  const podyumVar = kursu.length > 0;
  const KartAd = podyumVar ? "h4" : "h3";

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

      {podyumVar && (
        <section data-podyum aria-labelledby="podyum-baslik" className="as-podyum">
          <div data-podyum-basi data-flip-id="podyum-basi" className="as-podyum-basi">
            <h3 id="podyum-baslik" data-podyum-baslik className="as-podyum-baslik">
              {a.podyumBaslik(podyum.ay)} <em>{a.podyumBaslikSerif}</em>
            </h3>
            <p className="as-podyum-not">
              {sehir ?? a.podyumGenel} · {a.podyumNot}
            </p>
          </div>
          <ol className="as-podyum-liste" data-adet={kursu.length}>
            {kursu.map(({ p, s }) => (
              <li
                key={s.id}
                data-salon-panel
                data-podyum-kart
                data-flip-id={s.id}
                data-sira={p.sira}
                data-kapak={s.kapak ? "" : undefined}
                className="as-kart as-podyum-kart"
              >
                <KartKapak s={s} />
                <div data-panel-ic className="as-kart-ic">
                  <div className="as-podyum-ust">
                    <span data-podyum-sira className="as-podyum-sira">
                      <span aria-hidden="true">{a.podyumSira(p.sira)}</span>
                      <span className="sr-only">{a.podyumSiraEtiket(p.sira)}</span>
                    </span>
                    {p.sira === 1 ? (
                      <span data-podyum-rozet className="as-podyum-rozet">
                        <Madalyon
                          as="span"
                          boyut="kucuk"
                          halka={a.podyumRozetHalka(podyum.ay)}
                          etiket={a.podyumRozetEtiket(podyum.ay)}
                        />
                      </span>
                    ) : null}
                  </div>
                  <KartGorsel s={s} boyut={p.sira === 1 ? 112 : 80} />
                  <div className="as-kart-metin">
                    <h4 className="as-kart-ad">
                      <AdBaglantisi s={s} />
                    </h4>
                    <p className="as-kart-sehir">
                      <em>{a.sehirSerif(s.city)}</em>
                    </p>
                    <PuanOzeti
                      className="as-kart-puan"
                      puan={a.puan(p.ortalama)}
                      ek={a.puanSayisi(p.n)}
                      etiket={a.puanEtiket(p.ortalama, p.n)}
                    />
                  </div>
                  {p.sira === 1 ? (
                    <RandevuDugmesi href={`/${s.slug}/randevu`} className="as-kart-dugme">
                      {metin.liste.randevuAl}
                    </RandevuDugmesi>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {podyumVar && izgara.length > 0 && (
        <h3 data-diger-basi data-flip-id="diger-basi" className="as-diger-baslik">
          {a.digerBaslik}
        </h3>
      )}

      {izgara.length > 0 && (
        <ul className="as-kartlar">
          {izgara.map((s, i) => (
            <li
              key={s.id}
              data-salon-panel
              data-salon-kart
              data-flip-id={s.id}
              data-kapak={s.kapak ? "" : undefined}
              className="as-kart"
              style={{ "--i": i } as CSSProperties}
            >
              <KartKapak s={s} />
              <div data-panel-ic className="as-kart-ic">
                <div className="as-kart-ust">
                  <KartGorsel s={s} boyut={88} />
                  <span aria-hidden="true" className="as-kart-direk">
                    <BerberDiregi boyut="mini" />
                  </span>
                </div>
                <div className="as-kart-metin">
                  <KartAd className="as-kart-ad">
                    <AdBaglantisi s={s} />
                  </KartAd>
                  <p className="as-kart-sehir">
                    <em>{a.sehirSerif(s.city)}</em>
                  </p>
                  {s.address ? <p className="as-kart-adres">{s.address}</p> : null}
                  <KartPuani s={s} />
                </div>
                <RandevuDugmesi href={`/${s.slug}/randevu`} className="as-kart-dugme">
                  {metin.liste.randevuAl}
                </RandevuDugmesi>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
