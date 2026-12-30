import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { metin } from "@/lib/metinler";
import { cikisYap } from "../actions";
import { GirisFormu } from "./giris-formu";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: metin.panel.giris.baslik, robots: { index: false } };

async function SalonYokUyarisi({ searchParams }: { searchParams: Promise<{ salon?: string }> }) {
  const { salon } = await searchParams;
  const mesaj =
    salon === "yok" ? metin.panel.salonYok
    : salon === "pasif" ? metin.panel.salonPasif
    : salon === "pasif-berber" ? metin.panel.berberPasif
    : null;
  if (!mesaj) return null;
  return (
    <div className="flex flex-col gap-2 rounded-md border border-destructive/40 p-3 text-sm text-destructive">
      <p>{mesaj}</p>
      <form action={cikisYap}>
        <Button type="submit" variant="outline" size="sm">
          {metin.panel.cikis}
        </Button>
      </form>
    </div>
  );
}

export default function GirisSayfasi({ searchParams }: PageProps<"/panel/giris">) {
  const m = metin.panel.giris;
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-5 p-6">
      <Link
        href="/"
        className="-ml-2 inline-flex min-h-10 w-fit items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {metin.genel.anaSayfa}
      </Link>
      <header className="flex flex-col gap-1">
        <h1>{m.baslik}</h1>
        <p className="text-sm text-muted-foreground">{m.aciklama}</p>
      </header>
      <Suspense fallback={null}>
        <SalonYokUyarisi searchParams={searchParams as Promise<{ salon?: string }>} />
      </Suspense>
      <GirisFormu siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "1x00000000000000000000AA"} />
      <Link
        href="/aydinlatma/cerezler"
        className="inline-flex min-h-10 w-fit items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        {metin.cerez.baglanti}
      </Link>
    </main>
  );
}
