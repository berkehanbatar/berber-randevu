import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { metin } from "@/lib/metinler";
import { panelSalonu } from "@/lib/panel";
import { cikisYap } from "../actions";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: metin.panel.baslik, robots: { index: false } };

async function SalonAdi() {
  const { salon } = await panelSalonu();
  return <span className="font-semibold">{salon.name}</span>;
}

export default function PanelDuzeni({ children }: LayoutProps<"/panel">) {
  const m = metin.panel.menu;
  const baglantilar = [
    { href: "/panel", ad: m.takvim },
    { href: "/panel/berberler", ad: m.berberler },
    { href: "/panel/hizmetler", ad: m.hizmetler },
    { href: "/panel/saatler", ad: m.saatler },
  ] as const;
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Suspense fallback={<span className="font-semibold">{metin.panel.baslik}</span>}>
            <SalonAdi />
          </Suspense>
          <nav className="flex flex-wrap gap-1 text-sm">
            {baglantilar.map((b) => (
              <Link key={b.href} href={b.href} className="rounded-md px-2 py-1 hover:bg-muted">
                {b.ad}
              </Link>
            ))}
          </nav>
          <form action={cikisYap} className="ml-auto">
            <Button type="submit" variant="ghost" size="sm">
              {metin.panel.cikis}
            </Button>
          </form>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4">{children}</main>
    </div>
  );
}
