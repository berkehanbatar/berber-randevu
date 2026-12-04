import { Suspense } from "react";
import Link from "next/link";
import { Home } from "lucide-react";
import type { Metadata } from "next";
import { metin } from "@/lib/metinler";
import { panelOturumu, uyelikDurumu, yoneticiMi, UYELIK_EK_SURE_GUN } from "@/lib/panel";
import { gunEtiketi } from "@/lib/zaman";
import { cikisYap } from "../actions";
import { erisimBitir } from "./yonetim/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { TemaDugmesi } from "@/components/tema";
import { MenuBaglantilari } from "./menu-baglantilari";
import { BildirimSorusu } from "./bildirim-sorusu";

export const metadata: Metadata = { title: metin.panel.baslik, robots: { index: false } };

async function SalonAdi() {
  // panelOturumu: geçici şifreli berber Hesabım sayfasındayken yönlendirme döngüsü olmasın.
  const { salon } = await panelOturumu();
  return <span className="min-w-0 truncate font-semibold">{salon?.name ?? metin.panel.baslik}</span>;
}

// Berber yalnız kendi takvimini, saatlerini ve hesabını görür; diğer sayfalar sahibe.
async function Menu() {
  const { db, rol, salon, sifreDegismeli, yoneticiBitis } = await panelOturumu();
  // Salonu olmayan yönetici: yalnız Yönetim ve Hesabım.
  if (!salon && !sifreDegismeli && (await yoneticiMi(db))) {
    return (
      <MenuBaglantilari
        baglantilar={[
          { href: "/panel/yonetim", ad: metin.yonetim.menu },
          { href: "/panel/hesap", ad: metin.panel.hesap.menu },
        ]}
      />
    );
  }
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
    ...(yoneticiBitis ? [{ href: "/panel/yonetim", ad: metin.yonetim.menu }] : []),
  ];
  return <MenuBaglantilari baglantilar={baglantilar} />;
}

// Aylık üyelik (migration 27): bitişe 7 gün kala ve ek sürede yalnız sahibe uyarı.
// Yönetici destek erişimi (migration 32): hangi salonda, ne zamana kadar; tek dokunuşla bitirilir.
async function YoneticiSeridi() {
  const { salon, yoneticiBitis } = await panelOturumu();
  if (!salon || !yoneticiBitis) return null;
  const m = metin.yonetim.erisim;
  const saat = new Date(yoneticiBitis).toLocaleTimeString("tr-TR", {
    timeZone: "Europe/Istanbul",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/50 bg-destructive/5 p-3 text-sm">
      <span className="min-w-0 flex-1 font-medium">{m.serit(salon.name, saat)}</span>
      <form action={erisimBitir}>
        <Button type="submit" variant="outline" size="sm">
          {m.bitir}
        </Button>
      </form>
    </div>
  );
}

async function UyelikSeridi() {
  const { db, salon, rol } = await panelOturumu();
  if (!salon || rol !== "sahip") return null;
  // Hazırlık modu (migration 29): üyelik henüz başlamadı, yalnız bu bilgi gösterilir.
  if (salon.setup) {
    return (
      <p role="status" className="rounded-md border border-warning/40 p-3 text-sm">
        {metin.panel.hazirlik}{" "}
        <Link href="/panel/onizleme" className="font-medium underline underline-offset-4">
          {metin.panel.onizleme.baglanti}
        </Link>
      </p>
    );
  }
  const u = await uyelikDurumu(db);
  if (!u || u.kalanGun > 7) return null;
  const { tarih } = gunEtiketi(u.bitis);
  const m = metin.panel.uyelik;
  const ekSurede = u.kalanGun < 0;
  return (
    <p
      role={ekSurede ? "alert" : "status"}
      className={
        ekSurede
          ? "rounded-md border border-destructive/40 p-3 text-sm text-destructive"
          : "rounded-md border border-warning/40 p-3 text-sm"
      }
    >
      {ekSurede ? m.ekSure(tarih, Math.max(1, UYELIK_EK_SURE_GUN + 1 + u.kalanGun)) : m.bitiyor(tarih, u.kalanGun)}
    </p>
  );
}

// Salonu olan berber/sahip bildirimi bu cihazda açmadıysa bir kez sorulur. Geçici şifreyle
// (önce şifre değişmeli) ve yönetici destek erişiminde sorulmaz (DB de abone olmaya izin vermez).
async function BildirimSorusuKapisi() {
  const { salon, sifreDegismeli, yoneticiBitis } = await panelOturumu();
  return salon && !sifreDegismeli && !yoneticiBitis ? <BildirimSorusu /> : null;
}

export default function PanelDuzeni({ children }: LayoutProps<"/panel">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b bg-card">
        {/* Mobilde: 1. satır salon adı + çıkış, 2. satır yana kaydırılan menü. Genişte tek satır. */}
        <div className="mx-auto grid w-full max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-2 sm:flex">
          <Suspense fallback={<span className="truncate font-semibold">{metin.panel.baslik}</span>}>
            <SalonAdi />
          </Suspense>
          <div className="flex items-center gap-1 sm:order-last sm:ml-auto">
            <Link
              href="/"
              prefetch={false}
              aria-label={metin.genel.anaSayfa}
              title={metin.genel.anaSayfa}
              className={buttonVariants({ variant: "ghost", size: "icon" })}
            >
              <Home aria-hidden />
            </Link>
            <TemaDugmesi />
            <form action={cikisYap}>
              <Button type="submit" variant="ghost" size="sm" className="min-h-10">
                {metin.panel.cikis}
              </Button>
            </form>
          </div>
          <nav className="kaydirma-gizli col-span-2 -mx-4 flex min-w-0 gap-1 overflow-x-auto pl-4 pr-10 text-sm [mask-image:linear-gradient(to_right,black_88%,transparent)] sm:mx-0 sm:px-0 sm:[mask-image:none]">
            <Suspense>
              <Menu />
            </Suspense>
          </nav>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4">
        <Suspense>
          <YoneticiSeridi />
        </Suspense>
        <Suspense>
          <UyelikSeridi />
        </Suspense>
        {children}
        <Suspense>
          <BildirimSorusuKapisi />
        </Suspense>
      </main>
    </div>
  );
}
