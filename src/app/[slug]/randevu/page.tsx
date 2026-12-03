import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { metin } from "@/lib/metinler";
import { salonGetir } from "@/lib/veri";
import { simdiMs } from "@/lib/zaman";
import { MarkaKok } from "@/components/marka/marka-kok";
import { SalonTabelasi } from "@/components/marka/tabela";
import "@/components/marka/akis.css";
import { RandevuAkisi } from "./randevu-akisi";
import type { Metadata } from "next";

// Akış sayfası tek başına içerik değil: dizine salon sayfası girer (noindex, bağlantılar izlenir).
export async function generateMetadata({ params }: PageProps<"/[slug]/randevu">): Promise<Metadata> {
  const { slug } = await params;
  const veri = await salonGetir(slug);
  return {
    title: { absolute: veri ? metin.seo.randevuBaslik(veri.salon.name) : metin.bulunamadi.baslik },
    robots: { index: false, follow: true },
  };
}

async function AkisIcerik({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  // Salon sayfasında berber kartından gelindiyse akış o berberle başlar.
  const { berber, hizmet } = await searchParams;
  const veri = await salonGetir(slug);
  if (!veri) notFound();
  // Salon verisi önbellekten gelir; "şimdi" istek anında okunmalı (Cache Components kuralı).
  await connection();
  return (
    <>
      <SalonTabelasi boyut="serit" ad={veri.salon.name} slug={veri.salon.slug} geriHref={`/${veri.salon.slug}`} />
      <div className="mk-akis">
        <h1 className="sr-only">{metin.akis.baslik}</h1>
        {/* JS kapalıyken akış çalışmaz: salonu arama satırı. */}
        <noscript>
          <p className="mk-bilgi">
            {metin.akis.jsGerekli}{" "}
            {veri.salon.phone ? (
              <a href={`tel:${veri.salon.phone.replace(/\s/g, "")}`}>
                {veri.salon.phone}
              </a>
            ) : null}
          </p>
        </noscript>
      <RandevuAkisi
        salon={veri.salon}
        kategoriler={veri.kategoriler}
        hizmetler={veri.hizmetler}
        fiyatlar={veri.fiyatlar}
        berberler={veri.berberler}
        cakismalar={veri.cakismalar}
        simdi={simdiMs()}
        ilkBerber={typeof berber === "string" ? berber : null}
        ilkHizmetler={typeof hizmet === "string" ? hizmet.split(",").slice(0, 5) : null}
        turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "1x00000000000000000000AA"}
      />
      </div>
    </>
  );
}

export default function RandevuSayfasi({ params, searchParams }: PageProps<"/[slug]/randevu">) {
  return (
    <MarkaKok sayfa="akis" className="flex w-full flex-1 flex-col">
      <Suspense fallback={<p className="mk-soluk mk-akis">{metin.genel.yukleniyor}</p>}>
        <AkisIcerik params={params} searchParams={searchParams} />
      </Suspense>
    </MarkaKok>
  );
}
