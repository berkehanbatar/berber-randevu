import Link from "next/link";
import { metin } from "@/lib/metinler";
import { saatMetni } from "@/lib/saatler";
import type { Hucre } from "@/lib/takvim";
import { cn } from "@/lib/utils";
import { RandevuBalonu, type RandevuOzeti } from "./randevu-balonu";

export type Sutun = {
  anahtar: string;
  baslik: string;
  vurgu?: boolean; // bugün
  hucreler: Hucre[];
  yeniAdres: (saat: string) => string;
};

// Takvim saatleri: randevu ekranındaki gibi yuvarlak saat baloncukları. Gün görünümünde her berber,
// tek berberin haftasında her gün bir grup. Açık yeşil boş (dokununca yeni randevu formu dolu gelir),
// dolu kırmızı (● işaretli) (dokununca randevu sahibinin bilgisi ve iptal penceresi açılır). Geçmiş boş
// saatler soluk ve tıklanmaz.
export function SaatIzgarasi({ sutunlar, ozetler }: { sutunlar: Sutun[]; ozetler: Record<string, RandevuOzeti> }) {
  const m = metin.panel.takvim;
  const gruplar = sutunlar.filter((s) => s.hucreler.length > 0);
  if (gruplar.length === 0) return <p className="text-sm text-muted-foreground">{m.calisanYok}</p>;
  const baloncuk = "flex min-h-11 items-center justify-center rounded-full text-sm tabular-nums transition-colors";
  return (
    <div className="flex flex-col gap-4">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-sm border border-success/30 bg-success-muted" />
          {m.renkBos}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-sm bg-destructive" />
          {m.renkDolu}
        </span>
        <span>{m.izgaraIpucu}</span>
      </p>
      {gruplar.map((s) => (
        <section key={s.anahtar} className="flex flex-col gap-2 rounded-xl border bg-card p-3">
          <h3 className={cn(s.vurgu && "text-primary")}>{s.baslik}</h3>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
            {s.hucreler.map((h) => {
              const saat = saatMetni(h.dk);
              if (h.durum === "dolu") {
                const ad = h.ad ?? m.doluHucre;
                const sinif = cn(
                  baloncuk,
                  "gap-1.5 font-medium",
                  h.gecmis ? "bg-muted text-muted-foreground" : "bg-destructive text-destructive-foreground hover:bg-destructive/88",
                );
                const ozet = h.randevuId ? ozetler[h.randevuId] : undefined;
                if (ozet) {
                  return <RandevuBalonu key={h.dk} ozet={ozet} saat={saat} etiket={`${s.baslik} ${saat}: ${ad}`} className={sinif} />;
                }
                return (
                  <a
                    key={h.dk}
                    href={`#r-${h.randevuId}`}
                    title={ad}
                    aria-label={`${s.baslik} ${saat}: ${ad}`}
                    className={sinif}
                  >
                    <span aria-hidden>●</span>
                    {saat}
                  </a>
                );
              }
              if (h.gecmis) {
                return (
                  <span key={h.dk} className={cn(baloncuk, "bg-muted text-muted-foreground")}>
                    {saat}
                  </span>
                );
              }
              return (
                <Link
                  key={h.dk}
                  href={s.yeniAdres(saat)}
                  aria-label={`${s.baslik} ${saat}: ${m.bosHucre}`}
                  className={cn(baloncuk, "border border-success/30 bg-success-muted text-success hover:border-success")}
                >
                  {saat}
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
