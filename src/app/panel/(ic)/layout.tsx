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
  return <span className="min-w-0 truncate font-semibold">{salon.name}</span>;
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
        {/* Mobilde: 1. satır salon adı + çıkış, 2. satır yana kaydırılan menü. Genişte tek satır. */}
        <div className="mx-auto grid w-full max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-2 sm:flex">
          <Suspense fallback={<span className="truncate font-semibold">{metin.panel.baslik}</span>}>
            <SalonAdi />
          </Suspense>
          <form action={cikisYap} className="sm:order-last sm:ml-auto">
            <Button type="submit" variant="ghost" size="sm">
              {metin.panel.cikis}
            </Button>
          </form>
          <nav className="kaydirma-gizli col-span-2 -mx-4 flex min-w-0 gap-1 overflow-x-auto px-4 text-sm sm:mx-0 sm:px-0">
            {baglantilar.map((b) => (
              <Link key={b.href} href={b.href} className="shrink-0 rounded-md px-3 py-2 hover:bg-muted">
                {b.ad}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4">{children}</main>
    </div>
  );
}
