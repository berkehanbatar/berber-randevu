import { metin } from "@/lib/metinler";
import { kartOnayimGetir } from "@/lib/panel";
import { kartOnayimKaydet } from "../../actions";
import { GonderDugmesi, PanelForm } from "../../panel-form";

// Berberin kendi ana sayfa kartı onayı (migration 21). Yalnız berber hesabında ve fotoğrafı varsa.
// Onay sahibin işaretinden ayrıdır: kartta fotoğraf için ikisi de gerekir. Geri alınca hemen kalkar.
export async function KartOnayim() {
  const durum = await kartOnayimGetir();
  if (!durum?.has_photo) return null;
  const m = metin.kartFoto;

  return (
    <section className="mt-6 flex max-w-xl flex-col gap-3 rounded-xl border bg-card p-3 text-sm">
      <h2>{m.berberBaslik}</h2>
      <p className="text-muted-foreground">{m.berberAciklama}</p>
      {durum.is_selected && <p className="text-muted-foreground">{m.berberSecildi}</p>}
      <p>{m.etkilemez}</p>
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
          <span aria-hidden className="transition-transform group-open:rotate-90">▸</span>
          {m.aydinlatmaBaslik}
        </summary>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
          {m.aydinlatma.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </details>
      {durum.consented ? (
        <PanelForm action={kartOnayimKaydet} className="flex flex-col gap-2">
          <p>{m.berberOnayVar}</p>
          <input type="hidden" name="karar" value="verme" />
          <GonderDugmesi variant="outline" className="self-start">
            {m.onayGeriAl}
          </GonderDugmesi>
        </PanelForm>
      ) : (
        // Varsayılan "Şimdilik onay verme": onay yalnız açık seçimle verilir.
        <PanelForm action={kartOnayimKaydet} className="flex flex-col gap-2">
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">{m.berberBaslik}</legend>
            <label className="flex min-h-11 items-start gap-2">
              <input
                type="radio"
                name="karar"
                value="verme"
                defaultChecked
                className="mt-0.5 size-5 shrink-0 accent-[var(--vurgu)]"
              />
              <span>{m.simdilikVerme}</span>
            </label>
            <label className="flex min-h-11 items-start gap-2">
              <input type="radio" name="karar" value="ver" className="mt-0.5 size-5 shrink-0 accent-[var(--vurgu)]" />
              <span>{m.berberOnay}</span>
            </label>
          </fieldset>
          <GonderDugmesi className="self-start">{metin.panel.kaydet}</GonderDugmesi>
        </PanelForm>
      )}
    </section>
  );
}
