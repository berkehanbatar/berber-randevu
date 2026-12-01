import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { metin } from "@/lib/metinler";
import { panelOturumu } from "@/lib/panel";
import { cikisYap } from "../actions";
import { Button } from "@/components/ui/button";
import { TemaDugmesi } from "@/components/tema";

export const metadata: Metadata = { title: metin.panel.baslik, robots: { index: false } };

async function SalonAdi() {
  // panelOturumu: geçici şifreli berber Hesabım sayfasındayken yönlendirme döngüsü olmasın.
  const { salon } = await panelOturumu();
  return <span className="min-w-0 truncate font-semibold">{salon?.name ?? metin.panel.baslik}</span>;
}

// Berber yalnız kendi takvimini, saatlerini ve hesabını görür; diğer sayfalar sahibe.
async function Menu() {
  const { rol, salon, sifreDegismeli } = await panelOturumu();
  if (!salon || sifreDegismeli) return null;
  const m = metin.panel.menu;
  const baglantilar = [
    { href: "/panel", ad: m.takvim },
    ...(rol === "sahip"
      ? [
          { href: "/panel/berberler", ad: m.berberler },
          { href: "/panel/hizmetler", ad: m.hizmetler },
        ]
      : []),
    { href: "/panel/saatler", ad: m.saatler },
    ...(rol === "sahip" ? [{ href: "/panel/salon", ad: m.salon }] : []),
    { href: "/panel/hesap", ad: metin.panel.hesap.menu },
  ];
  return baglantilar.map((b) => (
    <Link key={b.href} href={b.href} className="shrink-0 rounded-md px-3 py-2 hover:bg-muted">
      {b.ad}
    </Link>
  ));
}

export default function PanelDuzeni({ children }: LayoutProps<"/panel">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b">
        {/* Mobilde: 1. satır salon adı + çıkış, 2. satır yana kaydırılan menü. Genişte tek satır. */}
        <div className="mx-auto grid w-full max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-2 sm:flex">
          <Suspense fallback={<span className="truncate font-semibold">{metin.panel.baslik}</span>}>
            <SalonAdi />
          </Suspense>
          <div className="flex items-center gap-1 sm:order-last sm:ml-auto">
            <TemaDugmesi />
            <form action={cikisYap}>
              <Button type="submit" variant="ghost" size="sm">
                {metin.panel.cikis}
              </Button>
            </form>
          </div>
          <nav className="kaydirma-gizli col-span-2 -mx-4 flex min-w-0 gap-1 overflow-x-auto px-4 text-sm sm:mx-0 sm:px-0">
            <Suspense>
              <Menu />
            </Suspense>
          </nav>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4">
        {children}
      </main>
    </div>
  );
}
