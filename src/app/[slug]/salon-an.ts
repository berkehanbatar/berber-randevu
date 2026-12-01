"use client";

import { useSyncExternalStore } from "react";
import type { SalonSaati } from "@/lib/veri";

export const kisaSaat = (s: string) => s.slice(0, 5); // "09:00:00" -> "09:00"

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

// Salonun şu anki durumu. `an` sunucuda null: orada "açık/kapalı" gösterilmez.
export function useSalonDurumu(saatler: SalonSaati[], tz: string) {
  const d = useSyncExternalStore(abone, dakika, () => null);
  const an = d === null ? null : salonAni(tz);
  const bugun = an ? saatler.find((s) => s.weekday === an.gun) : undefined;
  const acik = !!(an && bugun && kisaSaat(bugun.opens) <= an.saat && an.saat < kisaSaat(bugun.closes));
  return { an, acik };
}
