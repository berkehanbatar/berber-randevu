import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { metin } from "@/lib/metinler";
import { salonGetir } from "@/lib/veri";
import { simdiMs } from "@/lib/zaman";
import { RandevuAkisi } from "./randevu-akisi";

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
      <Link href={`/${veri.salon.slug}`} className="-ml-1 inline-flex min-h-11 items-center self-start px-1 text-sm text-muted-foreground hover:text-foreground">
        ← {veri.salon.name}
      </Link>
      <h1>{metin.akis.baslik}</h1>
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
    </>
  );
}

export default function RandevuSayfasi({ params, searchParams }: PageProps<"/[slug]/randevu">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-6 pt-4">
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <AkisIcerik params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
