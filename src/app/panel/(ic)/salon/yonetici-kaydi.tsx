import { metin } from "@/lib/metinler";
import { yoneticiErisimleriGetir } from "@/lib/panel";
import { tamTarih } from "@/lib/zaman";

// Salon sahibinin gördüğü yönetici destek erişimleri (migration 32). Kayıt yoksa hiç görünmez.
export async function YoneticiKaydi() {
  const kayitlar = await yoneticiErisimleriGetir();
  if (!kayitlar.length) return null;
  const m = metin.panel.yoneticiKaydi;
  const tz = "Europe/Istanbul";
  return (
    <section className="flex flex-col gap-2">
      <h2>{m.baslik}</h2>
      <p className="text-sm text-muted-foreground">{m.aciklama}</p>
      <ul className="flex flex-col divide-y rounded-xl border bg-card text-sm">
        {kayitlar.map((k) => (
          <li key={k.baslangic} className="flex flex-col gap-0.5 p-3">
            <span className="font-medium">
              {tamTarih(k.baslangic, tz)} · {k.bitis ? m.degisiklik(k.degisiklik) : m.suruyor}
            </span>
            <span className="break-words text-muted-foreground">{k.gerekce}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
