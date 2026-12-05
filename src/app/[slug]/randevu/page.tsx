import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { metin } from "@/lib/metinler";
import { salonGetir, salonVarMi } from "@/lib/veri";
import { simdiMs, telefonGoster } from "@/lib/zaman";
import { MarkaKok } from "@/components/marka/marka-kok";
import { SalonTabelasi } from "@/components/marka/tabela";
import "@/components/marka/akis.css";
import { RandevuAkisi } from "./randevu-akisi";
import type { Metadata } from "next";

// Akış sayfası tek başına içerik değil: dizine salon sayfası girer (noindex, bağlantılar izlenir).
export async function generateMetadata({ params }: PageProps<"/[slug]/randevu">): Promise<Metadata> {
  const { slug } = await params;
  const veri = (await salonVarMi(slug)) ? await salonGetir(slug) : null;
  return {
    title: { absolute: veri ? metin.seo.randevuBaslik(veri.salon.name) : metin.bulunamadi.baslik },
    robots: { index: false, follow: true },
  };
}

async function AkisIcerik({
  veri,
  searchParams,
}: {
  veri: NonNullable<Awaited<ReturnType<typeof salonGetir>>>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Salon sayfasında berber kartından gelindiyse akış o berberle başlar.
  const { berber, hizmet } = await searchParams;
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
                {telefonGoster(veri.salon.phone)}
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
        acikGunler={veri.saatler.map((s) => s.weekday)}
        simdi={simdiMs()}
        ilkBerber={typeof berber === "string" ? berber : null}
        ilkHizmetler={typeof hizmet === "string" ? hizmet.split(",").slice(0, 5) : null}
        turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "1x00000000000000000000AA"}
      />
      </div>
    </>
  );
}

// Salon yoksa notFound() akış başlamadan atılır: gerçek HTTP 404 (Suspense içinde 200 kalıyordu).
export default async function RandevuSayfasi({ params, searchParams }: PageProps<"/[slug]/randevu">) {
  const { slug } = await params;
  // Bilinmeyen adres (tarayıcı botu): connection() sayfayı ISR dışı tutar, 404 KV'ye yazılmaz (lib/veri.ts salonVarMi).
  if (!(await salonVarMi(slug))) {
    await connection();
    notFound();
  }
  const veri = await salonGetir(slug);
  if (!veri) notFound();
  return (
    <MarkaKok sayfa="akis" className="flex w-full flex-1 flex-col">
      <Suspense fallback={<p className="mk-soluk mk-akis">{metin.genel.yukleniyor}</p>}>
        <AkisIcerik veri={veri} searchParams={searchParams} />
      </Suspense>
    </MarkaKok>
  );
}
