import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { metin } from "@/lib/metinler";
import { salonGetir, salonVarMi } from "@/lib/veri";
import { MarkaKok } from "@/components/marka/marka-kok";
import { SalonGorunumu } from "./salon-gorunumu";
import { salonFotoAdresi } from "@/lib/foto";
import { OG_TEMEL } from "@/lib/site";
import { jsonLdMetni, salonYapisalVerisi } from "@/lib/yapisal-veri";

// Arama/paylaşım önizlemesi: salon adı + il, açıklama, kanonik adres; paylaşım görseli salonun
// kapak fotoğrafı (yoksa ilk galeri fotoğrafı) (galeride insan yüzü olmayan kareler; berber fotoğrafı kullanılmaz).
// Berber fotoğrafları dizine girmesin (ana sayfadaki gibi noimageindex).
export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const veri = (await salonVarMi(slug)) ? await salonGetir(slug) : null;
  if (!veri) return { title: metin.bulunamadi.baslik, robots: { index: false } };
  const { salon, fotolar } = veri;
  const baslik = metin.seo.salonBaslik(salon.name, salon.city);
  const kapak = salon.cover_path ?? fotolar[0];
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
      images: kapak ? [{ url: salonFotoAdresi(kapak), alt: metin.seo.kapakAlt(salon.name) }] : undefined,
    },
    twitter: kapak ? { card: "summary_large_image" } : undefined,
    robots: { noimageindex: true },
  };
}

// Salon yoksa notFound() akış başlamadan atılır: yanıt gerçek HTTP 404 olur (Suspense içinde
// atılınca durum 200 kalıyordu). salonGetir önbellekli ("use cache"), ek sorgu maliyeti yok.
export default async function SalonSayfasi({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  // Bilinmeyen adres (tarayıcı botu): connection() sayfayı ISR dışı tutar, 404 KV'ye yazılmaz (lib/veri.ts salonVarMi).
  if (!(await salonVarMi(slug))) {
    await connection();
    notFound();
  }
  const veri = await salonGetir(slug);
  if (!veri) notFound();
  return (
    <MarkaKok sayfa="salon" className="flex w-full flex-1 flex-col">
      <SalonGorunumu veri={veri} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdMetni(salonYapisalVerisi(veri)) }} />
    </MarkaKok>
  );
}
