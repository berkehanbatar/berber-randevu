import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { metin } from "@/lib/metinler";
import { oturumIstemcisi } from "@/lib/supabase/oturum";
import { silmeTarihi } from "@/lib/panel";
import { tamTarih } from "@/lib/zaman";
import { cikisYap, salonSilmeIptal } from "../actions";
import { Button } from "@/components/ui/button";
import { TemaDugmesi } from "@/components/tema";

export const metadata: Metadata = { title: metin.panel.salonSil.bekliyorBaslik, robots: { index: false } };

// Silme bekleyen salonun sahibi (migration 38). (ic) düzeninin dışında: o düzen panelOturumu
// ile bu sayfaya yönlendirir, içinde olsaydı döngü olurdu. Tek iş: silmeyi iptal etmek.
async function Icerik({ arama }: { arama: Promise<{ hata?: string }> }) {
  await connection();
  const db = await oturumIstemcisi();
  const { data: k } = await db.auth.getUser();
  if (!k.user) redirect("/panel/giris");
  const tarih = await silmeTarihi(db);
  if (!tarih) redirect("/panel");
  const { hata } = await arama;
  const m = metin.panel.salonSil;
  return (
    <>
      <p role="alert" className="rounded-xl border-2 border-destructive bg-destructive/10 p-4 text-sm font-medium text-destructive">
        {m.bekliyorAciklama(tamTarih(tarih, "Europe/Istanbul"))}
      </p>
      <section className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">{m.geriAlAciklama}</p>
        {hata && (
          <p role="alert" className="text-sm text-destructive">
            {m.geriAlHata}
          </p>
        )}
        <form action={salonSilmeIptal}>
          <Button type="submit">{m.geriAl}</Button>
        </form>
      </section>
    </>
  );
}

export default function SilinecekSayfasi({ searchParams }: { searchParams: Promise<{ hata?: string }> }) {
  const m = metin.panel.salonSil;
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-destructive">{m.bekliyorBaslik}</h1>
        <div className="flex items-center gap-1">
          <TemaDugmesi />
          <form action={cikisYap}>
            <Button type="submit" variant="ghost" size="sm" className="min-h-10">
              {metin.panel.cikis}
            </Button>
          </form>
        </div>
      </div>
      <Suspense fallback={null}>
        <Icerik arama={searchParams} />
      </Suspense>
    </main>
  );
}
