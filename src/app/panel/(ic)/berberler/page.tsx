import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import { berberleriGetir } from "@/lib/panel";
import { berberAktiflik, berberKaydet } from "../../actions";
import { PanelForm } from "../../panel-form";
import { girdiSinifi } from "@/lib/stiller";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

async function Liste() {
  const berberler = await berberleriGetir();
  const m = metin.panel;
  return (
    <>
      <ul className="divide-y rounded-xl border">
        {berberler.map((b) => (
          <li key={b.id} className={cn("flex flex-wrap items-start gap-2 p-3", !b.active && "bg-muted/50")}>
            <PanelForm action={berberKaydet} className="flex min-w-0 basis-full flex-wrap items-center gap-2 sm:flex-1 sm:basis-auto">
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
