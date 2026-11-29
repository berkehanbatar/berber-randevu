import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { metin } from "@/lib/metinler";
import { salonGetir } from "@/lib/veri";
import { fiyatEtiketi } from "@/lib/zaman";
import { aralik } from "@/lib/fiyat";
import { buttonVariants } from "@/components/ui/button";
import { BerberAvatar } from "@/components/berber-avatar";

async function SalonIcerik({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const veri = await salonGetir(slug);
  if (!veri) notFound();
  const { salon, kategoriler, hizmetler, berberler, fiyatlar } = veri;
  const fiyatMetni = (id: string) => {
    const a = aralik(fiyatlar.filter((f) => f.service_id === id).map((f) => f.price));
    if (!a) return "";
    return a.en === a.enCok ? fiyatEtiketi(a.en) : `${fiyatEtiketi(a.en)}–${fiyatEtiketi(a.enCok)}`;
  };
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
        {kategoriler.map((k) => {
          const liste = hizmetler.filter((h) => h.category_id === k.id);
          if (!liste.length) return null;
          return (
            <div key={k.id} className="flex flex-col gap-1">
              <h3 className="text-sm font-medium text-muted-foreground">{k.name}</h3>
              <ul className="divide-y rounded-xl border">
                {liste.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 p-3">
                    <span>{h.name}</span>
                    <span className="shrink-0 font-medium">{fiyatMetni(h.id)}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        <p className="text-sm text-muted-foreground">{metin.salon.sureNotu}</p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">{metin.salon.berberler}</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {berberler.map((b) => (
            <li key={b.id} className="flex flex-col items-center gap-2 rounded-xl border p-4 text-center">
              <BerberAvatar ad={b.name} yol={b.photo_path} boyut={80} />
              <span className="font-medium">{b.name}</span>
            </li>
          ))}
        </ul>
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
