"use client";

import { useState } from "react";
import { metin } from "@/lib/metinler";
import { berberFiyatKaydet } from "../../actions";
import { girdiSinifi } from "@/lib/stiller";
import { cn } from "@/lib/utils";

type Grup = { kategori: string; hizmetler: { id: string; name: string }[] };
type Durum = "kaydediliyor" | "tamam" | "hata";

// Her hizmet için fiyat kutusu. Boş bırakılan hizmeti berber yapmaz.
// Kutudan çıkınca (ya da Enter) değişiklik kendiliğinden kaydedilir.
export function BerberFiyatlari({
  berberId,
  gruplar,
  fiyatlar,
}: {
  berberId: string;
  gruplar: Grup[];
  fiyatlar: Record<string, number>;
}) {
  const [kayitli, setKayitli] = useState<Record<string, number>>(fiyatlar);
  const [durum, setDurum] = useState<Record<string, Durum>>({});
  const [hata, setHata] = useState<string | null>(null);
  const m = metin.panel.berber;

  async function kaydet(hizmetId: string, ham: string) {
    const temiz = ham.trim().replace(",", ".");
    const yeni = temiz === "" ? null : Number(temiz);
    const eski = kayitli[hizmetId] ?? null;
    if (yeni === eski || (yeni !== null && (!Number.isFinite(yeni) || yeni < 0))) return;
    setDurum((d) => ({ ...d, [hizmetId]: "kaydediliyor" }));
    const r = await berberFiyatKaydet(berberId, hizmetId, yeni).catch(() => null);
    if (r?.ok) {
      setKayitli((k) => {
        const y = { ...k };
        if (yeni === null) delete y[hizmetId];
        else y[hizmetId] = yeni;
        return y;
      });
      setDurum((d) => ({ ...d, [hizmetId]: "tamam" }));
      setHata(null);
    } else {
      setDurum((d) => ({ ...d, [hizmetId]: "hata" }));
      setHata(r?.mesaj ?? metin.hata.GENEL);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{m.fiyatAciklama}</p>
      {gruplar.map((g) => (
        <div key={g.kategori} className="flex flex-col gap-1">
          <h4 className="text-sm font-medium">{g.kategori}</h4>
          <ul className="flex flex-col gap-1">
            {g.hizmetler.map((h) => {
              const d = durum[h.id];
              return (
                <li key={h.id} className="flex items-center gap-2">
                  <label htmlFor={`f-${berberId}-${h.id}`} className="min-w-0 flex-1 text-sm">
                    {h.name}
                  </label>
                  <input
                    id={`f-${berberId}-${h.id}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    placeholder={m.yapmiyor}
                    defaultValue={fiyatlar[h.id] ?? ""}
                    onBlur={(e) => kaydet(h.id, e.currentTarget.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className={cn(girdiSinifi, "w-28 shrink-0 text-right", d === "hata" && "border-destructive")}
                  />
                  <span className="w-4 shrink-0 text-xs" aria-live="polite">
                    {d === "kaydediliyor" ? "…" : d === "tamam" ? "✓" : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {hata && (
        <p role="alert" className="text-sm text-destructive">
          {hata}
        </p>
      )}
    </div>
  );
}
