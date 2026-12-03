import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import { berberHesaplariGetir, berberleriGetir, fiyatlariGetir, hizmetleriGetir, kategorileriGetir, sahipAdiGetir } from "@/lib/panel";
import { BerberFiyatlari } from "./berber-fiyatlari";
import { BerberFoto } from "./berber-foto";
import { BerberAvatar } from "@/components/berber-avatar";
import { berberAktiflik, berberHesapAc, berberHesapKapat, berberKaydet } from "../../actions";
import { GonderDugmesi, PanelForm } from "../../panel-form";
import { OnayPenceresi } from "../../onay-penceresi";
import { girdiSinifi } from "@/lib/stiller";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

async function Liste() {
  const [berberler, hizmetler, kategoriler, fiyatlar, hesaplar, sahipAdi] = await Promise.all([
    berberleriGetir(),
    hizmetleriGetir(),
    kategorileriGetir(),
    fiyatlariGetir(),
    berberHesaplariGetir(),
    sahipAdiGetir(),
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
      {/* Çoğu salonda sahip aynı zamanda berber: liste boşken tek dokunuşla kendini ekler. */}
      {berberler.length === 0 && sahipAdi && sahipAdi.length >= 2 && sahipAdi.length <= 60 && (
        <PanelForm action={berberKaydet} className="flex flex-col gap-2 rounded-xl border bg-card p-4">
          <h2 className="text-base font-semibold">{m.berber.kendiniEkleBaslik}</h2>
          <p className="text-sm text-muted-foreground">{m.berber.kendiniEkleAciklama}</p>
          <input type="hidden" name="ad" value={sahipAdi} />
          <input type="hidden" name="sira" value={0} />
          <div>
            <GonderDugmesi>{m.berber.kendiniEkle(sahipAdi)}</GonderDugmesi>
          </div>
        </PanelForm>
      )}
      {berberler.length > 0 && <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {berberler.map((b) => (
          <li key={b.id} className={cn(!b.active && "bg-muted/60")}>
            {/* Kapalıyken yalnız foto, ad, unvan; düzenleme satıra dokununca açılır. */}
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
                <BerberAvatar ad={b.name} yol={b.photo_path} boyut={40} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{b.name}</span>
                  {b.title && <span className="truncate text-sm text-muted-foreground">{b.title}</span>}
                </span>
                {!b.active && <span className="rounded-full border border-foreground/30 px-2 text-xs font-medium text-foreground/70">{m.pasif}</span>}
                <span className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <span className="group-open:hidden">{m.berber.duzenle}</span>
                  <span className="hidden group-open:inline">{m.berber.kapat}</span>
                </span>
              </summary>
              <div className="flex flex-col gap-5 border-t p-3">
                <PanelForm action={berberKaydet} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={b.id} />
                  <label className="flex min-w-0 flex-1 basis-48 flex-col gap-1 text-sm">
                    {m.berber.ad}
                    <input name="ad" defaultValue={b.name} required minLength={2} maxLength={60} className={girdiSinifi} />
                  </label>
                  <label className="flex min-w-0 flex-1 basis-36 flex-col gap-1 text-sm">
                    {m.berber.unvan}
                    <input
                      name="unvan"
                      defaultValue={b.title ?? ""}
                      maxLength={40}
                      placeholder={m.berber.unvanIpucu}
                      className={girdiSinifi}
                    />
                  </label>
                  <input type="hidden" name="sira" value={b.sort_order} />
                  <GonderDugmesi>{m.kaydet}</GonderDugmesi>
                </PanelForm>
                {b.active && (
                  <section className="flex flex-col gap-2">
                    <h3>{m.berber.foto}</h3>
                    <BerberFoto berberId={b.id} ad={b.name} yol={b.photo_path} />
                  </section>
                )}
                {b.active && (
                  <section className="flex flex-col gap-2">
                    <h3>{m.berber.fiyatlar}</h3>
                    {gruplar.length ? (
                      <BerberFiyatlari berberId={b.id} gruplar={gruplar} fiyatlar={berberFiyati(b.id)} />
                    ) : (
                      <p className="text-sm text-muted-foreground">{m.berber.hizmetYok}</p>
                    )}
                  </section>
                )}
                {(b.active || hesaplar[b.id]) && (
                  <section className="flex flex-col gap-2">
                    <h3>{m.hesap.bolum}</h3>
                    <p className="text-sm text-muted-foreground">{m.hesap.aciklama}</p>
                    {hesaplar[b.id] ? (
                      <PanelForm action={berberHesapKapat} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="id" value={b.id} />
                        <span className="text-sm">{m.hesap.var(hesaplar[b.id])}</span>
                        <OnayPenceresi etiket={m.hesap.kapat} metni={m.hesap.kapatOnay} onayEtiketi={m.hesap.kapat} />
                      </PanelForm>
                    ) : (
                      b.active && <PanelForm action={berberHesapAc} sifirla className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="id" value={b.id} />
                        <label className="flex min-w-0 flex-1 basis-48 flex-col gap-1 text-sm">
                          {m.hesap.eposta}
                          <input
                            type="email"
                            name="eposta"
                            required
                            maxLength={254}
                            autoComplete="off"
                            className={girdiSinifi}
                          />
                        </label>
                        <label className="flex min-w-0 flex-1 basis-40 flex-col gap-1 text-sm">
                          {m.hesap.geciciSifre}
                          <input
                            type="text"
                            name="sifre"
                            required
                            minLength={8}
                            maxLength={72}
                            autoComplete="off"
                            className={girdiSinifi}
                          />
                        </label>
                        <GonderDugmesi>{m.hesap.ac}</GonderDugmesi>
                        <p className="basis-full text-xs text-muted-foreground">
                          {m.hesap.geciciIpucu} {m.hesap.aydinlatma}
                        </p>
                      </PanelForm>
                    )}
                    <p className="text-xs text-muted-foreground">{m.hesap.pasifNot} {m.hesap.berbereGoster}</p>
                  </section>
                )}
                <PanelForm action={berberAktiflik} mesajGizle className="border-t pt-3">                  <input type="hidden" name="id" value={b.id} />
                  <input type="hidden" name="aktif" value={b.active ? "0" : "1"} />
                  <GonderDugmesi variant={b.active ? "destructive-outline" : "outline"} size="sm">
                    {b.active ? m.pasifeAl : m.aktifEt}
                  </GonderDugmesi>
                </PanelForm>
              </div>
            </details>
          </li>
        ))}
      </ul>}
      <PanelForm action={berberKaydet} sifirla className="flex flex-wrap items-end gap-2">
        <label className="flex w-full flex-col gap-1 text-sm sm:w-auto">
          {m.berber.yeni}
          <input name="ad" required minLength={2} maxLength={60} className={girdiSinifi} />
        </label>
        <input type="hidden" name="sira" value={berberler.length} />
        <GonderDugmesi>{m.ekle}</GonderDugmesi>
      </PanelForm>
    </>
  );
}

export default function BerberlerSayfasi() {
  return (
    <>
      <h1>{metin.panel.menu.berberler}</h1>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <Liste />
      </Suspense>
    </>
  );
}
