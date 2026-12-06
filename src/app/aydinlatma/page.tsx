import type { Metadata } from "next";
import Link from "next/link";
import { OG_TEMEL } from "@/lib/site";
import { metin, AYDINLATMA_SURUMU } from "@/lib/metinler";
import { MarkaKok } from "@/components/marka/marka-kok";
import { BerberDiregi } from "@/components/marka/berber-diregi";
import "@/components/marka/aydinlatma.css";

export const metadata: Metadata = {
  title: metin.aydinlatma.baslik,
  description: metin.seo.aydinlatmaAciklama,
  alternates: { canonical: "/aydinlatma" },
  openGraph: {
    ...OG_TEMEL,
    title: `${metin.aydinlatma.baslik} – ${metin.site.ad}`,
    description: metin.seo.aydinlatmaAciklama,
    url: "/aydinlatma",
  },
};

export default function Aydinlatma() {
  return (
    <MarkaKok sayfa="aydinlatma" className="mk-ayd flex w-full flex-1 flex-col">
      <article className="mk-ayd-sutun">
        <Link href="/" className="mk-geri self-start">
          ← {metin.genel.anaSayfa}
        </Link>
        <h1 className="mk-baslik mk-ayd-baslik">{metin.aydinlatma.baslik}</h1>
        {/* Süs: oynamayan yatay direk ayracı */}
        <div aria-hidden="true" data-ayrac className="mk-ayd-ayrac">
          <span className="mk-ayd-cizgi" />
          <span className="mk-ayd-direk">
            <BerberDiregi boyut="yatay" isik={false} />
          </span>
          <span className="mk-ayd-cizgi" />
        </div>
        {metin.aydinlatma.paragraflar.map((p, n) => {
          // İç dizi: kural ihlali maddeleri, liste olarak.
          if (typeof p !== "string")
            return (
              <ul key={n} className="mk-ayd-p list-disc pl-5">
                {p.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
            );
          // "Saklama süresi: …" gibi başlıklı paragraflarda etiket kalın: metin taranabilir olsun.
          const i = p.indexOf(": ");
          const etiket = i > 0 && i <= 30 ? p.slice(0, i) : null;
          return (
            <p key={p} className="mk-ayd-p">
              {etiket ? (
                <>
                  <strong className="mk-ayd-etiket">{etiket}:</strong>
                  {p.slice(i + 1)}
                </>
              ) : (
                p
              )}
            </p>
          );
        })}
        <p className="mk-ayd-surum">{AYDINLATMA_SURUMU}</p>
      </article>
    </MarkaKok>
  );
}
