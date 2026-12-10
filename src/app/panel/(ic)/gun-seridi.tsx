"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { metin } from "@/lib/metinler";
import { takvimAdresi } from "@/lib/takvim";
import { gunEkle, gunEtiketi, haftaBasi } from "@/lib/zaman";
import { cn } from "@/lib/utils";

// Seçili günün haftası (Pzt–Paz) yana kaydırılabilir şerit: güne dokununca o günün takvimi açılır.
// Uçtaki oklar bir hafta geri/ileri gider. Tarih seçici (TakvimSecici) ayın herhangi bir günü için kalır.
export function GunSeridi({ g, v, b, bugun }: { g: string; v: "gun" | "hafta"; b: string | null; bugun: string }) {
  const m = metin.panel.takvim;
  const bas = haftaBasi(g);
  const gunler = Array.from({ length: 7 }, (_, i) => gunEkle(bas, i));
  const secili = useRef<HTMLAnchorElement>(null);

  // Dar ekranda seçili gün görünür alana kaysın.
  useEffect(() => {
    secili.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [g]);

  const ok = "flex min-h-11 w-9 shrink-0 items-center justify-center rounded-lg border bg-card text-lg hover:bg-muted";
  return (
    <nav aria-label={m.gunSeridi} className="flex items-stretch gap-1">
      <Link href={takvimAdresi({ g: gunEkle(g, -7), v, b })} aria-label={m.oncekiHafta} className={ok}>
        ‹
      </Link>
      <ul className="flex min-w-0 flex-1 snap-x gap-1 overflow-x-auto [scrollbar-width:none]">
        {gunler.map((gun) => {
          const e = gunEtiketi(gun);
          const aktif = v === "gun" && gun === g;
          return (
            <li key={gun} className="flex-1 snap-start">
              <Link
                ref={aktif ? secili : undefined}
                href={takvimAdresi({ g: gun, v: "gun", b })}
                aria-current={aktif ? "date" : undefined}
                className={cn(
                  "flex min-h-11 min-w-16 flex-col items-center justify-center rounded-lg border px-2 py-1 text-sm leading-tight",
                  aktif ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
                  !aktif && gun === bugun && "border-primary text-primary",
                )}
              >
                <span className="font-medium">{e.gun}</span>
                <span className="text-xs tabular-nums">{e.tarih}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href={takvimAdresi({ g: gunEkle(g, 7), v, b })} aria-label={m.sonrakiHafta} className={ok}>
        ›
      </Link>
    </nav>
  );
}
