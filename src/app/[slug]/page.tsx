import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { metin } from "@/lib/metinler";
import { salonGetir } from "@/lib/veri";
import { MarkaKok } from "@/components/marka/marka-kok";
import { SalonGorunumu } from "./salon-gorunumu";
import { salonFotoAdresi } from "@/lib/foto";
import { OG_TEMEL } from "@/lib/site";
import { jsonLdMetni, salonYapisalVerisi } from "@/lib/yapisal-veri";

// Arama/paylaşım önizlemesi: salon adı + il, açıklama, kanonik adres; paylaşım görseli salonun
// ilk galeri fotoğrafı (galeride insan yüzü olmayan kareler; berber fotoğrafı kullanılmaz).
// Berber fotoğrafları dizine girmesin (ana sayfadaki gibi noimageindex).
export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const veri = await salonGetir(slug);
  if (!veri) return { title: metin.bulunamadi.baslik, robots: { index: false } };
  const { salon, fotolar } = veri;
  const baslik = metin.seo.salonBaslik(salon.name, salon.city);
  const aciklama = metin.seo.salonAciklama(salon.name, salon.city, salon.address);
  const yol = `/${salon.slug}`;
  return {
    title: { absolute: baslik },
    description: aciklama,
    alternates: { canonical: yol },
    openGraph: {
      ...OG_TEMEL,
      title: baslik,
      description: aciklama,
      url: yol,
      images: fotolar[0] ? [{ url: salonFotoAdresi(fotolar[0]), alt: metin.seo.kapakAlt(salon.name) }] : undefined,
    },
    twitter: fotolar[0] ? { card: "summary_large_image" } : undefined,
    robots: { noimageindex: true },
  };
}

async function SalonIcerik({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const veri = await salonGetir(slug);
  if (!veri) notFound();
  return (
    <>
      <SalonGorunumu veri={veri} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdMetni(salonYapisalVerisi(veri)) }} />
    </>
  );
}

export default function SalonSayfasi({ params }: PageProps<"/[slug]">) {
  return (
    <MarkaKok sayfa="salon" className="flex w-full flex-1 flex-col">
      <Suspense fallback={<p className="mk-soluk mk-salon">{metin.genel.yukleniyor}</p>}>
        <SalonIcerik params={params} />
      </Suspense>
    </MarkaKok>
  );
}
