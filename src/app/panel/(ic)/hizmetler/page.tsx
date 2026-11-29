import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import { fiyatlariGetir, hizmetleriGetir, kategorileriGetir, type Kategori, type PanelHizmet } from "@/lib/panel";
import { hizmetAktiflik, hizmetKaydet } from "../../actions";
import { PanelForm } from "../../panel-form";
import { girdiSinifi } from "@/lib/stiller";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function KategoriSecimi({ kategoriler, secili }: { kategoriler: Kategori[]; secili?: number }) {
  return (
    <label className="flex w-full flex-col gap-1 text-sm sm:w-40">
      {metin.panel.hizmet.kategori}
      <select name="kategori" defaultValue={secili ?? kategoriler[0]?.id} className={girdiSinifi}>
        {kategoriler.map((k) => (
          <option key={k.id} value={k.id}>
            {k.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Satir({ h, kategoriler, fiyatsiz }: { h: PanelHizmet; kategoriler: Kategori[]; fiyatsiz: boolean }) {
  const m = metin.panel;
  return (
    <li className={cn("flex flex-wrap items-end gap-2 p-3", !h.active && "bg-muted/50")}>
      <PanelForm action={hizmetKaydet} className="flex min-w-0 basis-full flex-wrap items-end gap-2 sm:flex-1 sm:basis-auto">
        <input type="hidden" name="id" value={h.id} />
        <label className="flex basis-full flex-col gap-1 text-sm sm:min-w-40 sm:flex-1 sm:basis-auto">
          {m.hizmet.ad}
          <input name="ad" defaultValue={h.name} required minLength={2} maxLength={80} className={girdiSinifi} />
        </label>
        <KategoriSecimi kategoriler={kategoriler} secili={h.category_id} />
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
      {fiyatsiz && h.active && <p className="basis-full text-xs text-amber-700">{m.hizmet.fiyatsiz}</p>}
    </li>
  );
}

async function Liste() {
  const [hizmetler, kategoriler, fiyatlar] = await Promise.all([
    hizmetleriGetir(),
    kategorileriGetir(),
    fiyatlariGetir(),
  ]);
  const m = metin.panel;
  const fiyatli = new Set(fiyatlar.map((f) => f.service_id));
  const mevcut = new Set(hizmetler.map((h) => h.name.toLocaleLowerCase("tr")));

  return (
    <>
      {kategoriler.map((k) => {
        const liste = hizmetler.filter((h) => h.category_id === k.id);
        const oneriler = (m.hizmet.oneriler[k.id] ?? []).filter((o) => !mevcut.has(o.toLocaleLowerCase("tr")));
        if (!liste.length && !oneriler.length) return null;
        return (
          <section key={k.id} className="flex flex-col gap-2">
            <h2 className="font-medium">{k.name}</h2>
            {liste.length > 0 && (
              <ul className="divide-y rounded-xl border">
                {liste.map((h) => (
                  <Satir key={h.id} h={h} kategoriler={kategoriler} fiyatsiz={!fiyatli.has(h.id)} />
                ))}
              </ul>
            )}
            {oneriler.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-xs text-muted-foreground">{m.hizmet.oneriBaslik}:</span>
                {oneriler.map((o) => (
                  <PanelForm key={o} action={hizmetKaydet} mesajGizle>
                    <input type="hidden" name="ad" value={o} />
                    <input type="hidden" name="kategori" value={k.id} />
                    <Button type="submit" variant="outline" size="sm" className="h-auto min-h-8 whitespace-normal">
                      + {o}
                    </Button>
                  </PanelForm>
                ))}
              </div>
            )}
          </section>
        );
      })}

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{m.hizmet.yeni}</h2>
        <PanelForm action={hizmetKaydet} sifirla className="flex flex-wrap items-end gap-2">
          <label className="flex basis-full flex-col gap-1 text-sm sm:min-w-40 sm:flex-1 sm:basis-auto">
            {m.hizmet.ad}
            <input name="ad" required minLength={2} maxLength={80} className={girdiSinifi} />
          </label>
          <KategoriSecimi kategoriler={kategoriler} />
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
      <p className="text-sm text-muted-foreground">{metin.panel.hizmet.sureNotu}</p>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <Liste />
      </Suspense>
    </>
  );
}
