"use client";

import { useRouter } from "next/navigation";
import { metin } from "@/lib/metinler";
import { takvimAdresi } from "@/lib/takvim";
import { gecerliGun } from "@/lib/zaman";
import { girdiSinifi } from "@/lib/stiller";

// Berber ve tarih seçimi: değişince takvim o adrese gider.
export function TakvimSecici({
  g,
  v,
  b,
  berberler,
  berberSecimi,
}: {
  g: string;
  v: "gun" | "hafta";
  b: string | null;
  berberler: { id: string; name: string; active: boolean }[];
  berberSecimi: boolean; // berber hesabında yok (yalnız kendi takvimi)
}) {
  const router = useRouter();
  const m = metin.panel.takvim;
  return (
    <div className="flex flex-wrap gap-2">
      <label className={berberSecimi ? "flex min-w-0 flex-1 flex-col gap-1 text-sm sm:max-w-60" : "hidden"}>
        {m.berberSec}
        <select
          value={b ?? ""}
          onChange={(e) => router.push(takvimAdresi({ g, v, b: e.target.value || null }))}
          className={girdiSinifi}
        >
          <option value="">{metin.panel.hepsi}</option>
          {berberler.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
              {!x.active && ` (${metin.panel.pasif})`}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {m.tarihSec}
        <input
          key={g}
          type="date"
          defaultValue={g}
          onChange={(e) => {
            if (gecerliGun(e.target.value)) router.push(takvimAdresi({ g: e.target.value, v, b }));
          }}
          className={girdiSinifi}
        />
      </label>
    </div>
  );
}
