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
  if (salonlar.length === 0)
    return <p className="rounded-xl border border-dashed p-6 text-muted-foreground">{metin.liste.bos}</p>;
  return (
    <ul className="grid gap-3">
      {salonlar.map((s) => (
        <li key={s.id} className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {/* Salon adı tabela yazısıyla; tıklanınca salon sayfası. */}
            <Link
              href={`/${s.slug}`}
              className="font-heading text-2xl leading-tight font-bold [font-stretch:75%] hover:underline hover:underline-offset-4"
            >
              {s.name}
            </Link>
            {s.address && <p className="mt-1 text-sm text-muted-foreground">{s.address}</p>}
          </div>
          <Link href={`/${s.slug}/randevu`} className={buttonVariants({ className: "w-full sm:w-auto" })}>
            {metin.liste.randevuAl}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 p-6 pt-12 sm:pt-16">
      <header className="flex flex-col gap-2">
        <h1 className="text-4xl leading-[1.05] [font-stretch:75%] sm:text-5xl">{metin.site.ad}</h1>
        <p className="max-w-prose text-lg text-muted-foreground">{metin.site.aciklama}</p>
      </header>
      <Randevularim />
      <section className="flex flex-col gap-3">
        <h2>{metin.liste.baslik}</h2>
        <Suspense
          fallback={
            <div className="h-28 animate-pulse rounded-xl bg-muted" aria-busy>
              <span className="sr-only">{metin.genel.yukleniyor}</span>
            </div>
          }
        >
          <SalonListesi />
        </Suspense>
      </section>
    </main>
  );
}
