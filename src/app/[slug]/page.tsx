import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { metin } from "@/lib/metinler";
import { salonGetir } from "@/lib/veri";
import { fiyatEtiketi } from "@/lib/zaman";
import { buttonVariants } from "@/components/ui/button";

async function SalonIcerik({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const veri = await salonGetir(slug);
  if (!veri) notFound();
  const { salon, hizmetler, berberler } = veri;
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{salon.name}</h1>
        {salon.address && <p className="text-muted-foreground">{salon.address}</p>}
        {salon.phone && (
          <a href={`tel:${salon.phone.replace(/\s/g, "")}`} className="text-sm hover:underline">
            {salon.phone}
          </a>
        )}
      </header>
      <Link href={`/${salon.slug}/randevu`} className={buttonVariants({ size: "lg" }) + " self-start"}>
        {metin.salon.randevuAl}
      </Link>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">{metin.salon.hizmetler}</h2>
        <ul className="divide-y rounded-xl border">
          {hizmetler.map((h) => (
            <li key={h.id} className="flex items-center justify-between gap-3 p-3">
              <span>
                {h.name}{" "}
                <span className="text-sm text-muted-foreground">
                  · {metin.salon.dakika(h.duration_minutes)}
                </span>
              </span>
              <span className="font-medium">{fiyatEtiketi(h.price)}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">{metin.salon.berberler}</h2>
        <p>{berberler.map((b) => b.name).join(", ")}</p>
      </section>
    </>
  );
}

export default function SalonSayfasi({ params }: PageProps<"/[slug]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
      <Link href="/" className="text-sm text-muted-foreground hover:underline">
        ← {metin.genel.anaSayfa}
      </Link>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <SalonIcerik params={params} />
      </Suspense>
    </main>
  );
}
