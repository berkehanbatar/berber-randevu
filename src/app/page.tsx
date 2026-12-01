import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { metin } from "@/lib/metinler";
import { salonlariGetir } from "@/lib/veri";
import { buttonVariants } from "@/components/ui/button";
import { Randevularim } from "@/components/randevularim";

async function SalonListesi() {
  await connection();
  const salonlar = await salonlariGetir();
  if (salonlar.length === 0) return <p className="text-muted-foreground">{metin.liste.bos}</p>;
  return (
    <ul className="grid gap-3">
      {salonlar.map((s) => (
        <li
          key={s.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
        >
          <div className="min-w-0">
            <Link href={`/${s.slug}`} className="font-medium hover:underline">
              {s.name}
            </Link>
            {s.address && <p className="text-sm text-muted-foreground">{s.address}</p>}
          </div>
          <Link href={`/${s.slug}/randevu`} className={buttonVariants()}>
            {metin.liste.randevuAl}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{metin.site.ad}</h1>
        <p className="text-muted-foreground">{metin.site.aciklama}</p>
      </header>
      <Randevularim />
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">{metin.liste.baslik}</h2>
        <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
          <SalonListesi />
        </Suspense>
      </section>
    </main>
  );
}
