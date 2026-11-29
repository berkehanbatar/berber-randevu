import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { metin } from "@/lib/metinler";
import { salonGetir } from "@/lib/veri";
import { simdiMs } from "@/lib/zaman";
import { RandevuAkisi } from "./randevu-akisi";

async function AkisIcerik({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const veri = await salonGetir(slug);
  if (!veri) notFound();
  return (
    <>
      <Link href={`/${veri.salon.slug}`} className="text-sm text-muted-foreground hover:underline">
        ← {veri.salon.name}
      </Link>
      <h1 className="text-2xl font-semibold">{metin.akis.baslik}</h1>
      <RandevuAkisi
        salon={veri.salon}
        kategoriler={veri.kategoriler}
        hizmetler={veri.hizmetler}
        fiyatlar={veri.fiyatlar}
        berberler={veri.berberler}
        cakismalar={veri.cakismalar}
        simdi={simdiMs()}
        turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "1x00000000000000000000AA"}
      />
    </>
  );
}

export default function RandevuSayfasi({ params }: PageProps<"/[slug]/randevu">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-6">
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <AkisIcerik params={params} />
      </Suspense>
    </main>
  );
}
