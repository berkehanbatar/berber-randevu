import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import {
  cakismalariGetir,
  fiyatlariGetir,
  hizmetleriGetir,
  kategorileriGetir,
  type Kategori,
  type PanelHizmet,
} from "@/lib/panel";
import { cakismaHaritasi } from "@/lib/cakisma";
import { hizmetAktiflik, hizmetCakismaKaydet, hizmetKaydet } from "../../actions";
import { GonderDugmesi, PanelForm } from "../../panel-form";
import { girdiSinifi } from "@/lib/stiller";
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

function Cakismalar({ h, digerleri, cakisanlar }: { h: PanelHizmet; digerleri: PanelHizmet[]; cakisanlar: Set<string> }) {
  const m = metin.panel.hizmet;
  const adlar = digerleri.filter((d) => cakisanlar.has(d.id)).map((d) => d.name);
  return (
    <details className="group basis-full text-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden text-muted-foreground">
        <span aria-hidden className="transition-transform group-open:rotate-90">▸</span>
        <span>
          {m.cakisma}: {adlar.length ? adlar.join(", ") : m.cakismaYok}
        </span>
      </summary>
      <PanelForm action={hizmetCakismaKaydet} className="mt-2 flex flex-col gap-2">
        <input type="hidden" name="id" value={h.id} />
        <p className="text-xs text-muted-foreground">{m.cakismaAciklama}</p>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {digerleri.map((d) => (
            <label key={d.id} className="flex min-h-11 items-center gap-2 rounded-md border bg-card px-3 py-2">
              <input type="checkbox" name="cakisan" value={d.id} defaultChecked={cakisanlar.has(d.id)} className="size-5 shrink-0 accent-[var(--vurgu)]" />
              <span className={cn(!d.active && "text-muted-foreground")}>{d.name}</span>
            </label>
          ))}
        </div>
        <GonderDugmesi variant="outline" size="sm" className="self-start">
          {metin.panel.kaydet}
        </GonderDugmesi>
      </PanelForm>
    </details>
  );
}

function Satir({
  h,
  kategoriler,
  fiyatsiz,
  digerleri,
  cakisanlar,
}: {
  h: PanelHizmet;
  kategoriler: Kategori[];
  fiyatsiz: boolean;
  digerleri: PanelHizmet[];
  cakisanlar: Set<string>;
}) {
  const m = metin.panel;
  return (
    <li className={cn("flex flex-wrap items-end gap-2 p-3", h.active ? "bg-card" : "bg-muted/50")}>
      <PanelForm action={hizmetKaydet} className="contents">
        <input type="hidden" name="id" value={h.id} />
        <label className="flex basis-full flex-col gap-1 text-sm sm:min-w-40 sm:flex-1 sm:basis-auto">
          {m.hizmet.ad}
          <input name="ad" defaultValue={h.name} required minLength={2} maxLength={80} className={girdiSinifi} />
        </label>
        <KategoriSecimi kategoriler={kategoriler} secili={h.category_id} />
        <span
          className={cn(
            "mr-auto self-center rounded-full px-2 text-xs font-medium",
            h.active ? "bg-success-muted text-success" : "bg-muted text-muted-foreground",
          )}
        >
          {h.active ? m.aktif : m.pasif}
        </span>
        <GonderDugmesi size="sm">{m.kaydet}</GonderDugmesi>
      </PanelForm>
      <PanelForm action={hizmetAktiflik} mesajGizle className="contents">
        <input type="hidden" name="id" value={h.id} />
        <input type="hidden" name="aktif" value={h.active ? "0" : "1"} />
        <GonderDugmesi variant={h.active ? "destructive-outline" : "outline"} size="sm">
          {h.active ? m.pasifeAl : m.aktifEt}
        </GonderDugmesi>
      </PanelForm>
      {fiyatsiz && h.active && <p className="basis-full text-xs text-warning">{m.hizmet.fiyatsiz}</p>}
      {digerleri.length > 0 && <Cakismalar h={h} digerleri={digerleri} cakisanlar={cakisanlar} />}
    </li>
  );
}

async function Liste() {
  const [hizmetler, kategoriler, fiyatlar, cakismalar] = await Promise.all([
    hizmetleriGetir(),
    kategorileriGetir(),
    fiyatlariGetir(),
    cakismalariGetir(),
  ]);
  const m = metin.panel;
  const harita = cakismaHaritasi(cakismalar);
  const bos = new Set<string>();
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
            <h2>{k.name}</h2>
            {liste.length > 0 && (
              <ul className="divide-y overflow-hidden rounded-xl border">
                {liste.map((h) => (
                  <Satir
                    key={h.id}
                    h={h}
                    kategoriler={kategoriler}
                    fiyatsiz={!fiyatli.has(h.id)}
                    digerleri={hizmetler.filter((d) => d.id !== h.id)}
                    cakisanlar={harita.get(h.id) ?? bos}
                  />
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
                    <GonderDugmesi variant="outline" size="sm" className="h-auto min-h-10 whitespace-normal">
                      + {o}
                    </GonderDugmesi>
                  </PanelForm>
                ))}
              </div>
            )}
          </section>
        );
      })}

      <section className="flex flex-col gap-2">
        <h2>{m.hizmet.yeni}</h2>
        <PanelForm action={hizmetKaydet} sifirla className="flex flex-wrap items-end gap-2">
          <label className="flex basis-full flex-col gap-1 text-sm sm:min-w-40 sm:flex-1 sm:basis-auto">
            {m.hizmet.ad}
            <input name="ad" required minLength={2} maxLength={80} className={girdiSinifi} />
          </label>
          <KategoriSecimi kategoriler={kategoriler} />
          <GonderDugmesi>{m.ekle}</GonderDugmesi>
        </PanelForm>
      </section>
    </>
  );
}

export default function HizmetlerSayfasi() {
  return (
    <>
      <h1>{metin.panel.menu.hizmetler}</h1>
      <p className="text-sm text-muted-foreground">{metin.panel.hizmet.sureNotu}</p>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <Liste />
      </Suspense>
    </>
  );
}
