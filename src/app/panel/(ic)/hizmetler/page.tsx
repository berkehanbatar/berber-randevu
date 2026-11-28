import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import { hizmetleriGetir, type PanelHizmet } from "@/lib/panel";
import { hizmetAktiflik, hizmetKaydet } from "../../actions";
import { PanelForm, girdiSinifi } from "../../panel-form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function Alanlar({ h }: { h?: PanelHizmet }) {
  const m = metin.panel.hizmet;
  return (
    <>
      <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm">
        {m.ad}
        <input name="ad" defaultValue={h?.name} required minLength={2} maxLength={80} className={girdiSinifi} />
      </label>
      <label className="flex w-24 flex-col gap-1 text-sm">
        {m.sure}
        <input
          name="sure"
          type="number"
          min={5}
          max={480}
          step={5}
          defaultValue={h?.duration_minutes ?? 30}
          required
          className={girdiSinifi}
        />
      </label>
      <label className="flex w-28 flex-col gap-1 text-sm">
        {m.fiyat}
        <input
          name="fiyat"
          type="number"
          min={0}
          step="0.01"
          defaultValue={h?.price}
          required
          className={girdiSinifi}
        />
      </label>
    </>
  );
}

async function Liste() {
  const hizmetler = await hizmetleriGetir();
  const m = metin.panel;
  return (
    <>
      <ul className="divide-y rounded-xl border">
        {hizmetler.map((h) => (
          <li key={h.id} className={cn("flex flex-wrap items-end gap-2 p-3", !h.active && "bg-muted/50")}>
            <PanelForm action={hizmetKaydet} className="flex flex-1 flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={h.id} />
              <Alanlar h={h} />
              <Button type="submit" variant="outline" size="sm">
                {m.kaydet}
              </Button>
            </PanelForm>
            <PanelForm action={hizmetAktiflik} mesajGizle className="flex items-center gap-2">
              <input type="hidden" name="id" value={h.id} />
              <input type="hidden" name="aktif" value={h.active ? "0" : "1"} />
              <span className="text-xs text-muted-foreground">{h.active ? m.aktif : m.pasif}</span>
              <Button type="submit" variant="ghost" size="sm">
                {h.active ? m.pasifeAl : m.aktifEt}
              </Button>
            </PanelForm>
          </li>
        ))}
      </ul>
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{m.hizmet.yeni}</h2>
        <PanelForm action={hizmetKaydet} sifirla className="flex flex-wrap items-end gap-2">
          <Alanlar />
          <Button type="submit">{m.ekle}</Button>
        </PanelForm>
      </section>
    </>
  );
}

export default function HizmetlerSayfasi() {
  return (
    <>
      <h1 className="text-xl font-semibold">{metin.panel.menu.hizmetler}</h1>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <Liste />
      </Suspense>
    </>
  );
}
