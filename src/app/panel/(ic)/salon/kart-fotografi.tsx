import { metin } from "@/lib/metinler";
import { kartBerberleriGetir } from "@/lib/panel";
import { kartBerberiKaydet } from "../../actions";
import { GonderDugmesi, PanelForm } from "../../panel-form";
import { BerberAvatar } from "@/components/berber-avatar";

// Ana sayfa kart fotoğrafı seçici (migration 21). Fotoğraflı aktif berberler arasından biri ya da
// "baş harf". Kartta görünmesi için berberin kendi hesabından da onay vermesi gerekir.
export async function KartFotografi() {
  const berberler = await kartBerberleriGetir();
  const m = metin.kartFoto;
  const secili = berberler.find((b) => b.is_selected)?.barber_id ?? "yok";

  return (
    <section className="flex max-w-xl flex-col gap-3">
      <h2>{m.baslik}</h2>
      <p className="text-sm text-muted-foreground">
        {m.aciklama} {m.kosul}
      </p>
      {berberler.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">{m.fotografliYok}</p>
      ) : (
        <PanelForm action={kartBerberiKaydet} className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">{m.baslik}</legend>
            <label className="flex min-h-11 items-center gap-3 rounded-xl border bg-card px-3 py-2 text-sm">
              <input
                type="radio"
                name="berber"
                value="yok"
                defaultChecked={secili === "yok"}
                className="size-5 shrink-0 accent-[var(--vurgu)]"
              />
              <span>{m.secimYok}</span>
            </label>
            {berberler.map((b) => (
              <label
                key={b.barber_id}
                className="flex min-h-11 items-center gap-3 rounded-xl border bg-card px-3 py-2 text-sm"
              >
                <input
                  type="radio"
                  name="berber"
                  value={b.barber_id}
                  defaultChecked={secili === b.barber_id}
                  className="size-5 shrink-0 accent-[var(--vurgu)]"
                />
                <BerberAvatar ad={b.name} yol={b.photo_path} boyut={40} />
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">{b.name}</span>
                  {b.is_selected && (
                    <span className="text-xs text-muted-foreground">
                      {b.card_visible ? m.durumGorunuyor : m.durumGorunmuyor}
                    </span>
                  )}
                </span>
              </label>
            ))}
          </fieldset>
          <details className="group rounded-xl border bg-card p-3 text-sm">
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
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="onay"
              value="1"
              className="mt-0.5 size-5 shrink-0 accent-[var(--vurgu)]"
            />
            <span>{m.sahipOnay}</span>
          </label>
          <GonderDugmesi className="self-start">{metin.panel.kaydet}</GonderDugmesi>
        </PanelForm>
      )}
    </section>
  );
}
