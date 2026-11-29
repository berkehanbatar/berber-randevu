import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import { berberleriGetir, fiyatlariGetir, hizmetleriGetir, kategorileriGetir } from "@/lib/panel";
import { BerberFiyatlari } from "./berber-fiyatlari";
import { BerberFoto } from "./berber-foto";
import { BerberAvatar } from "@/components/berber-avatar";
import { berberAktiflik, berberKaydet } from "../../actions";
import { PanelForm } from "../../panel-form";
import { girdiSinifi } from "@/lib/stiller";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

async function Liste() {
  const [berberler, hizmetler, kategoriler, fiyatlar] = await Promise.all([
    berberleriGetir(),
    hizmetleriGetir(),
    kategorileriGetir(),
    fiyatlariGetir(),
  ]);
  const m = metin.panel;
  const gruplar = kategoriler
    .map((k) => ({
      kategori: k.name,
      hizmetler: hizmetler.filter((h) => h.active && h.category_id === k.id).map(({ id, name }) => ({ id, name })),
    }))
    .filter((g) => g.hizmetler.length > 0);
  const berberFiyati = (id: string) =>
    Object.fromEntries(fiyatlar.filter((f) => f.barber_id === id).map((f) => [f.service_id, f.price]));
  return (
    <>
      <ul className="divide-y rounded-xl border">
        {berberler.map((b) => (
          <li key={b.id} className={cn("flex flex-wrap items-start gap-2 p-3", !b.active && "bg-muted/50")}>
            <BerberAvatar ad={b.name} yol={b.photo_path} boyut={36} />
            <PanelForm action={berberKaydet} className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={b.id} />
              <input
                name="ad"
                defaultValue={b.name}
                required
                minLength={2}
                maxLength={60}
                aria-label={m.berber.ad}
                className={cn(girdiSinifi, "basis-full sm:min-w-40 sm:flex-1 sm:basis-auto")}
              />
              <input type="hidden" name="sira" value={b.sort_order} />
              <Button type="submit" variant="outline" size="sm">
                {m.kaydet}
              </Button>
            </PanelForm>
            <PanelForm action={berberAktiflik} mesajGizle className="flex items-center gap-2">
              <input type="hidden" name="id" value={b.id} />
              <input type="hidden" name="aktif" value={b.active ? "0" : "1"} />
              <span className="text-xs text-muted-foreground">{b.active ? m.aktif : m.pasif}</span>
              <Button type="submit" variant="ghost" size="sm">
                {b.active ? m.pasifeAl : m.aktifEt}
              </Button>
            </PanelForm>
            {b.active && (
              <details className="basis-full">
                <summary className="cursor-pointer text-sm text-muted-foreground">{m.berber.foto}</summary>
                <div className="mt-3">
                  <BerberFoto berberId={b.id} ad={b.name} yol={b.photo_path} />
                </div>
              </details>
            )}
            {b.active && (
              <details className="basis-full">
                <summary className="cursor-pointer text-sm text-muted-foreground">
                  {m.berber.fiyatlar} ({Object.keys(berberFiyati(b.id)).length})
                </summary>
                <div className="mt-3">
                  {gruplar.length ? (
                    <BerberFiyatlari berberId={b.id} gruplar={gruplar} fiyatlar={berberFiyati(b.id)} />
                  ) : (
                    <p className="text-sm text-muted-foreground">{m.berber.hizmetYok}</p>
                  )}
                </div>
              </details>
            )}
          </li>
        ))}
      </ul>
      <PanelForm action={berberKaydet} sifirla className="flex flex-wrap items-end gap-2">
        <label className="flex w-full flex-col gap-1 text-sm sm:w-auto">
          {m.berber.yeni}
          <input name="ad" required minLength={2} maxLength={60} className={girdiSinifi} />
        </label>
        <input type="hidden" name="sira" value={berberler.length} />
        <Button type="submit">{m.ekle}</Button>
      </PanelForm>
    </>
  );
}

export default function BerberlerSayfasi() {
  return (
    <>
      <h1 className="text-xl font-semibold">{metin.panel.menu.berberler}</h1>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <Liste />
      </Suspense>
    </>
  );
}
