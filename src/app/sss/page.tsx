import Link from "next/link";
import type { Metadata } from "next";
import { metin } from "@/lib/metinler";
import { OG_TEMEL } from "@/lib/site";
import { jsonLdMetni, sssYapisalVerisi } from "@/lib/yapisal-veri";
import { MarkaKok } from "@/components/marka/marka-kok";
import "@/components/marka/aydinlatma.css";

// Sık sorulan sorular: insanlar ve yanıt motorları (AEO) için kısa, doğrudan yanıtlar.
// Görünür metin ile FAQPage yapısal verisi aynı kaynaktan (metin.sss) gelir.
export const metadata: Metadata = {
  title: metin.sss.baslik,
  description: metin.sss.aciklama,
  alternates: { canonical: "/sss" },
  openGraph: { ...OG_TEMEL, title: metin.sss.baslik, description: metin.sss.aciklama, url: "/sss" },
};

export default function Sss() {
  return (
    <MarkaKok sayfa="aydinlatma" className="mk-ayd flex w-full flex-1 flex-col">
      <article className="mk-ayd-sutun">
        <Link href="/" className="mk-geri self-start">
          ← {metin.genel.anaSayfa}
        </Link>
        <h1 className="mk-baslik mk-ayd-baslik">{metin.sss.baslik}</h1>
        {metin.sss.sorular.map(({ s, c }) => (
          <section key={s}>
            <h2 className="mk-ayd-p">
              <strong className="mk-ayd-etiket">{s}</strong>
            </h2>
            <p className="mk-ayd-p">{c}</p>
          </section>
        ))}
        <p className="mk-ayd-p">
          <Link href="/aydinlatma">{metin.anasayfa.altBilgi.aydinlatma}</Link>
        </p>
      </article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdMetni(sssYapisalVerisi()) }} />
    </MarkaKok>
  );
}
