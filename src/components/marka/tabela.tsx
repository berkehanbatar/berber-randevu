import Link from "next/link";
import { ViewTransition, type ReactNode } from "react";
import { BerberDiregi } from "./berber-diregi";
import "./salon.css";

// Salon tabelası (plan §3.1/§3.2). "buyuk": salon sayfası; "serit": akış üst şeridi (56 px).
// Sunucu bileşeni; hareket yok. Kancalar: data-tabela, data-tabela-ad, data-satir (ad kelimeleri),
// data-tabela-lamba (lamba yuvası: `lamba` ile gelir), data-tabela-slug.
export function SalonTabelasi({
  boyut,
  ad,
  slug,
  sehir,
  adres,
  telefon,
  geriHref,
  geriEtiket,
  lamba,
  puan,
  cagri,
  kapak,
}: {
  boyut: "buyuk" | "serit";
  ad: string;
  slug: string;
  sehir?: string | null;
  adres?: string | null;
  telefon?: string | null;
  geriHref?: string;
  geriEtiket?: string; // "buyuk" için bağlantı yazısı (ör. "Ana sayfa")
  lamba?: ReactNode;
  puan?: ReactNode; // puan özeti / podyum rozeti yuvası (F7; yalnız "buyuk")
  cagri?: ReactNode; // tam genişlik birincil düğme
  kapak?: string | null; // yalnız "buyuk": arka plan fotoğrafı (salonun ilk galeri fotoğrafı)
}) {
  if (boyut === "serit") {
    return (
      <ViewTransition name={`salon-tabela-${slug}`} share="tabela-morf" default="none">
        <header data-tabela data-tabela-boyut="serit" data-tabela-slug={slug} className="mk-tabela mk-tabela--serit">
          <div className="mk-tabela-ic">
            <Link href={geriHref ?? `/${slug}`} className="mk-tabela-geri mk-tabela-geri--serit">
              <span aria-hidden="true">←</span>
              <span data-tabela-ad className="mk-tabela-serit-ad">
                {ad}
              </span>
            </Link>
            <BerberDiregi boyut="mini" isik={false} className="mk-tabela-direk" />
          </div>
        </header>
      </ViewTransition>
    );
  }

  const kelimeler = ad.split(/\s+/).filter(Boolean);
  // VT: tabela ↔ akış tabela şeridi (`salon-tabela-{slug}`), ana sayfa salon adı → tabela adı (`salon-ad-{slug}`).
  return (
    <ViewTransition name={`salon-tabela-${slug}`} share="tabela-morf" default="none">
      <header
        data-tabela
        data-tabela-boyut="buyuk"
        data-tabela-slug={slug}
        className={kapak ? "mk-tabela mk-tabela--buyuk mk-tabela--kapakli" : "mk-tabela mk-tabela--buyuk"}
      >
        {/* Kapak: süs (alt boş); aynı fotoğraf galeride açıklamalı olarak var. Sayfanın ilk büyük
            görseli (LCP): tembel yüklenmez, öncelikli. Üstündeki koyu örtü yazıyı okunur tutar. */}
        {kapak && (
          <div aria-hidden="true" className="mk-tabela-kapak">
            {/* eslint-disable-next-line @next/next/no-img-element -- Supabase genel adresi; yüklemede küçültülmüş (≤1280px) */}
            <img src={kapak} alt="" fetchPriority="high" decoding="async" />
          </div>
        )}
        <div className="mk-tabela-ic">
          <div className="mk-tabela-ust">
            {geriHref && (
              <Link href={geriHref} className="mk-tabela-geri">
                <span aria-hidden="true">←</span> {geriEtiket}
              </Link>
            )}
            {lamba}
          </div>
          <ViewTransition name={`salon-ad-${slug}`} share="ad-morf" default="none">
            <h1 data-tabela-ad className="mk-tabela-ad">
              {kelimeler.map((k, i) => (
                <span key={i}>
                  {i > 0 && " "}
                  <span data-satir className="mk-tabela-satir">
                    <span className="mk-tabela-satir-ic">{k}</span>
                  </span>
                </span>
              ))}
            </h1>
          </ViewTransition>
          {sehir && <p className="mk-tabela-sehir">{sehir}</p>}
          {puan}
          {(adres || telefon) && (
            <div className="mk-tabela-bilgi">
              {adres && <p>{adres}</p>}
              {telefon && (
                <a href={`tel:${telefon.replace(/\s/g, "")}`} className="mk-tabela-tel">
                  {telefon}
                </a>
              )}
            </div>
          )}
          {cagri && <div className="mk-tabela-cagri">{cagri}</div>}
          <BerberDiregi boyut="mini" className="mk-tabela-direk" />
        </div>
      </header>
    </ViewTransition>
  );
}
