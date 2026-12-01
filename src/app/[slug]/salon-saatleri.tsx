"use client";

import { useSyncExternalStore } from "react";
import { metin } from "@/lib/metinler";
import type { SalonSaati } from "@/lib/veri";
import { cn } from "@/lib/utils";

const kisa = (s: string) => s.slice(0, 5); // "09:00:00" -> "09:00"

// Salon saat diliminde bugünün ISO günü (1 = Pazartesi) ve "HH:MM".
function salonAni(tz: string): { gun: number; saat: string } {
  const p = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const al = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  const gun = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(al("weekday")) + 1;
  return { gun, saat: `${al("hour")}:${al("minute")}` };
}

// Dakikada bir değişen anahtar: sunucuda null (önceden çizilen sayfada "şu an" yok), tarayıcıda dakika.
const abone = (geriCagir: () => void) => {
  const t = setInterval(geriCagir, 30_000);
  return () => clearInterval(t);
};
const dakika = () => Math.floor(Date.now() / 60_000);

export function SalonSaatleri({ saatler, tz }: { saatler: SalonSaati[]; tz: string }) {
  const d = useSyncExternalStore(abone, dakika, () => null);
  const m = metin.salon;
  const an = d === null ? null : salonAni(tz);
  const bugun = an ? saatler.find((s) => s.weekday === an.gun) : undefined;
  const acik = !!(an && bugun && kisa(bugun.opens) <= an.saat && an.saat < kisa(bugun.closes));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-medium">{m.calismaSaatleri}</h2>
        {an && (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-medium",
              acik ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300" : "bg-muted text-muted-foreground",
            )}
          >
            {acik ? m.acik : m.kapali}
          </span>
        )}
      </div>
      <ul className="divide-y rounded-xl border text-sm">
        {m.gunler.map((ad, i) => {
          const s = saatler.find((x) => x.weekday === i + 1);
          const buGun = an?.gun === i + 1;
          return (
            <li key={ad} className={cn("flex justify-between gap-3 px-3 py-2", buGun && "font-medium")}>
              <span>
                {ad}
                {buGun && <span className="text-muted-foreground"> · {m.bugun}</span>}
              </span>
              <span className={cn(!s && "text-muted-foreground")}>
                {s ? `${kisa(s.opens)} – ${kisa(s.closes)}` : m.kapaliGun}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">{m.saatNotu}</p>
    </div>
  );
}
