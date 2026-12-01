import { metin } from "@/lib/metinler";
import { salonKonumuGetir } from "@/lib/panel";
import { salonKonumKaydet } from "../../actions";
import { GonderDugmesi, PanelForm } from "../../panel-form";
import { girdiSinifi } from "@/lib/stiller";

// Salon konumu (migration 23): adres, il ve isteğe bağlı Google Haritalar paylaşım linki.
// Yalnız sahip (salonKonumuGetir -> sahipSalonu yönlendirir; RPC owns_salon denetler).
export async function SalonKonumu() {
  const k = await salonKonumuGetir();
  const m = metin.panel.salonKonum;
  return (
    <section className="flex max-w-xl flex-col gap-3">
      <h2>{m.baslik}</h2>
      <PanelForm action={salonKonumKaydet} className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{m.aciklama}</p>
        <label className="flex flex-col gap-1 text-sm">
          {m.adres}
          <input
            name="adres"
            defaultValue={k.address ?? ""}
            maxLength={300}
            autoComplete="street-address"
            placeholder={m.adresIpucu}
            className={girdiSinifi}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {m.il}
          <input
            name="il"
            defaultValue={k.city}
            required
            minLength={2}
            maxLength={60}
            autoComplete="address-level1"
            placeholder={m.ilIpucu}
            className={girdiSinifi}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {m.harita}
          <input
            name="harita"
            type="url"
            inputMode="url"
            defaultValue={k.maps_url ?? ""}
            maxLength={500}
            placeholder={m.haritaIpucu}
            aria-describedby="harita-yardim"
            className={girdiSinifi}
          />
          <span id="harita-yardim" className="text-xs text-muted-foreground">
            {m.haritaYardim}
          </span>
        </label>
        <GonderDugmesi className="self-start">{metin.panel.kaydet}</GonderDugmesi>
      </PanelForm>
    </section>
  );
}
