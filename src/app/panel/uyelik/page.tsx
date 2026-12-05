import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { metin } from "@/lib/metinler";
import { oturumIstemcisi } from "@/lib/supabase/oturum";
import { silmeTarihi, uyelikDurumu } from "@/lib/panel";
import { SalonSil } from "../salon-sil";
import { tamTarih } from "@/lib/zaman";
import { cikisYap } from "../actions";
import { Button } from "@/components/ui/button";
import { TemaDugmesi } from "@/components/tema";

export const metadata: Metadata = { title: metin.panel.uyelik.kapaliBaslik, robots: { index: false } };

// Üyeliği dolup kapanan salonun sahibi (migration 27). (ic) düzeninin dışında: o düzen
// panelOturumu ile bu sayfaya yönlendirir, içinde olsaydı döngü olurdu.
// Salt-okunur: yalnız yaklaşan randevular (panel_lapsed_upcoming; yalnız lapsed salonun sahibi).
type Satir = { starts_at: string; barber_name: string; service_name: string; customer_name: string; customer_phone: string };

async function Icerik() {
  await connection();
  const db = await oturumIstemcisi();
  const { data: k } = await db.auth.getUser();
  if (!k.user) redirect("/panel/giris");
  const u = await uyelikDurumu(db);
  if (!u?.lapsed) redirect("/panel");
  if (await silmeTarihi(db)) redirect("/panel/silinecek");
  const { data, error } = await db.rpc("panel_lapsed_upcoming");
  if (error) throw new Error("panel_lapsed_upcoming: " + error.message);
  const satirlar = (data ?? []) as Satir[];
  const m = metin.panel.uyelik;
  return (
    <section className="flex flex-col gap-3">
      <header className="flex flex-col gap-1">
        <h2>{m.yaklasanBaslik}</h2>
        <p className="text-sm text-muted-foreground">{m.yaklasanAciklama}</p>
      </header>
      {satirlar.length === 0 ? (
        <p className="text-sm text-muted-foreground">{m.yaklasanYok}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-md border">
          {satirlar.map((r) => (
            <li key={r.starts_at + r.barber_name} className="flex flex-col gap-0.5 p-3 text-sm">
              <span className="font-medium">{tamTarih(r.starts_at, "Europe/Istanbul")}</span>
              <span>
                {r.customer_name} ·{" "}
                <a className="underline underline-offset-2" href={`tel:${r.customer_phone}`}>
                  {r.customer_phone}
                </a>
              </span>
              <span className="text-muted-foreground">
                {r.barber_name} · {r.service_name}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function UyelikSayfasi() {
  const m = metin.panel.uyelik;
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4">
      <div className="flex items-center justify-between gap-2">
        <h1>{m.kapaliBaslik}</h1>
        <div className="flex items-center gap-1">
          <TemaDugmesi />
          <form action={cikisYap}>
            <Button type="submit" variant="ghost" size="sm" className="min-h-10">
              {metin.panel.cikis}
            </Button>
          </form>
        </div>
      </div>
      <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">
        {m.kapaliAciklama}
      </p>
      <Suspense fallback={null}>
        <Icerik />
      </Suspense>
      <Suspense fallback={null}>
        <SalonSil />
      </Suspense>
    </main>
  );
}
