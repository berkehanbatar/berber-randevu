import { Suspense } from "react";
import type { Metadata } from "next";
import { metin } from "@/lib/metinler";
import { cikisYap, girisYap } from "../actions";
import { PanelForm } from "../panel-form";
import { girdiSinifi } from "@/lib/stiller";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: metin.panel.giris.baslik, robots: { index: false } };

async function SalonYokUyarisi({ searchParams }: { searchParams: Promise<{ salon?: string }> }) {
  const { salon } = await searchParams;
  if (salon !== "yok") return null;
  return (
    <div className="flex flex-col gap-2 rounded-md border border-destructive/40 p-3 text-sm text-destructive">
      <p>{metin.panel.salonYok}</p>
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
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{m.baslik}</h1>
        <p className="text-sm text-muted-foreground">{m.aciklama}</p>
      </header>
      <Suspense fallback={null}>
        <SalonYokUyarisi searchParams={searchParams as Promise<{ salon?: string }>} />
      </Suspense>
      <PanelForm action={girisYap} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          {m.eposta}
          <input name="eposta" type="email" autoComplete="username" required className={girdiSinifi} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {m.sifre}
          <input name="sifre" type="password" autoComplete="current-password" required className={girdiSinifi} />
        </label>
        <Button type="submit">{m.gonder}</Button>
      </PanelForm>
    </main>
  );
}
