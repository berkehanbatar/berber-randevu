import Link from "next/link";
import { metin } from "@/lib/metinler";
import { saatMetni } from "@/lib/saatler";
import type { Hucre } from "@/lib/takvim";
import { cn } from "@/lib/utils";

export type Sutun = {
  anahtar: string;
  baslik: string;
  vurgu?: boolean; // bugün
  hucreler: Hucre[];
  yeniAdres: (saat: string) => string;
};

// Takvim saatleri: randevu ekranındaki gibi yuvarlak saat baloncukları. Gün görünümünde her berber,
// tek berberin haftasında her gün bir grup. Yeşil boş (dokununca yeni randevu formu dolu gelir),
// kırmızı dolu (dokununca randevu kartına iner). Geçmiş saatler soluk ve tıklanmaz.
export function SaatIzgarasi({ sutunlar }: { sutunlar: Sutun[] }) {
  const m = metin.panel.takvim;
  const gruplar = sutunlar.filter((s) => s.hucreler.length > 0);
  if (gruplar.length === 0) return <p className="text-sm text-muted-foreground">{m.calisanYok}</p>;
  const baloncuk = "flex min-h-11 items-center justify-center rounded-full text-sm tabular-nums transition-colors";
  return (
    <div className="flex flex-col gap-4">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-full bg-green-500" />
          {m.renkBos}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-full bg-red-500" />
          {m.renkDolu}
        </span>
        <span>{m.izgaraIpucu}</span>
      </p>
      {gruplar.map((s) => (
        <section key={s.anahtar} className="flex flex-col gap-2 rounded-xl border p-3">
          <h3 className={cn("font-medium", s.vurgu && "text-primary")}>{s.baslik}</h3>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
            {s.hucreler.map((h) => {
              const saat = saatMetni(h.dk);
              if (h.durum === "dolu") {
                const ad = h.ad ?? m.doluHucre;
                return (
                  <a
                    key={h.dk}
                    href={`#r-${h.randevuId}`}
                    title={ad}
                    aria-label={`${s.baslik} ${saat}: ${ad}`}
                    className={cn(baloncuk, "bg-red-500 font-medium text-white hover:bg-red-600", h.gecmis && "opacity-40")}
                  >
                    {saat}
                  </a>
                );
              }
              if (h.gecmis) {
                return (
                  <span key={h.dk} className={cn(baloncuk, "bg-green-200 text-green-900 opacity-40 dark:bg-green-900 dark:text-green-100")}>
                    {saat}
                  </span>
                );
              }
              return (
                <Link
                  key={h.dk}
                  href={s.yeniAdres(saat)}
                  aria-label={`${s.baslik} ${saat}: ${m.bosHucre}`}
                  className={cn(baloncuk, "bg-green-200 text-green-900 hover:bg-green-300 dark:bg-green-900 dark:text-green-100 dark:hover:bg-green-800")}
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
