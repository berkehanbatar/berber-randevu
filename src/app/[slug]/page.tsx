import { Suspense } from "react";
import { notFound } from "next/navigation";
import { metin } from "@/lib/metinler";
import { salonGetir } from "@/lib/veri";
import { MarkaKok } from "@/components/marka/marka-kok";
import { SalonGorunumu } from "./salon-gorunumu";

async function SalonIcerik({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const veri = await salonGetir(slug);
  if (!veri) notFound();
  return <SalonGorunumu veri={veri} />;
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
