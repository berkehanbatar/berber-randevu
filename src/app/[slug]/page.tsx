import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { metin } from "@/lib/metinler";
import { salonGetir } from "@/lib/veri";
import { fiyatEtiketi } from "@/lib/zaman";
import { aralik } from "@/lib/fiyat";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BerberAvatar } from "@/components/berber-avatar";
import { GuvenSatiri } from "@/components/guven-satiri";
import { Randevularim } from "@/components/randevularim";
import { PaylasDugmesi } from "./paylas-dugmesi";
import { SalonSaatleri } from "./salon-saatleri";
import { TekrarAl } from "./tekrar-al";
import { whatsappAdresi, whatsappNumarasi } from "@/lib/paylasim";

async function SalonIcerik({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const veri = await salonGetir(slug);
  if (!veri) notFound();
  const { salon, kategoriler, hizmetler, berberler, fiyatlar, saatler, cakismalar } = veri;
  // Yalnız bağlantı: harita gömülmez (ziyaretçi IP'si üçüncü tarafa gitmesin), tıklayan kendisi açar.
  const waNumara = whatsappNumarasi(salon.phone);
  const yolTarifi = salon.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${salon.name}, ${salon.address}, ${salon.city}`)}`
    : null;
  const fiyatMetni = (id: string) => {
    const a = aralik(fiyatlar.filter((f) => f.service_id === id).map((f) => f.price));
    if (!a) return "";
    return a.en === a.enCok ? fiyatEtiketi(a.en) : `${fiyatEtiketi(a.en)}–${fiyatEtiketi(a.enCok)}`;
  };
  const randevuYolu = `/${salon.slug}/randevu`;
  // Randevu verebilen berberler (en az bir hizmete fiyat girmiş olan)
  const randevuVeren = new Set(fiyatlar.map((f) => f.barber_id));
  const doluKategoriler = kategoriler.filter((k) => hizmetler.some((h) => h.category_id === k.id));

  return (
    <>
      {/* Tabela: sayfanın tek gösterişli öğesi. Koyu pano, dar harfli salon adı, pirinç düğme. */}
      <header className="flex flex-col gap-5 rounded-2xl bg-primary p-6 text-primary-foreground dark:border dark:bg-card dark:text-card-foreground">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-4xl leading-[1.05] [font-stretch:75%] sm:text-5xl">{salon.name}</h1>
          {salon.address && <p className="opacity-80">{salon.address}</p>}
          {salon.phone && (
            <a
              href={`tel:${salon.phone.replace(/\s/g, "")}`}
              className="self-start py-1 tabular-nums underline decoration-current/40 underline-offset-4 hover:decoration-current"
            >
              {salon.phone}
            </a>
          )}
        </div>
        <Link
          href={randevuYolu}
          className={cn(
            buttonVariants({ size: "lg" }),
            "w-full bg-vurgu-parlak text-vurgu-parlak-foreground hover:bg-vurgu-parlak/90 sm:w-auto sm:self-start",
          )}
        >
          {metin.salon.randevuAl}
        </Link>
      </header>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2 sm:flex [&>*:last-child:nth-child(odd)]:col-span-2">
          <PaylasDugmesi baslik={salon.name} className="w-full sm:w-auto" />
          {yolTarifi && (
            <a
              href={yolTarifi}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "lg", className: "w-full sm:w-auto" })}
            >
              {metin.salon.yolTarifi}
            </a>
          )}
          {waNumara && (
            <a
              href={whatsappAdresi(waNumara, metin.salon.whatsappMesaji)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "lg", className: "w-full sm:w-auto" })}
            >
              {metin.salon.whatsapp}
            </a>
          )}
        </div>
        <GuvenSatiri />
      </div>

      <Randevularim salonSlug={salon.slug} />
      <TekrarAl
        salonSlug={salon.slug}
        berberler={berberler}
        hizmetler={hizmetler}
        fiyatlar={fiyatlar}
        cakismalar={cakismalar}
      />

      {salon.notice && (
        <aside className="rounded-xl border-l-4 border-warning bg-warning-muted px-4 py-3">
          <p className="text-sm font-semibold text-warning">{metin.salon.salondanNot}</p>
          <p className="mt-0.5">{salon.notice}</p>
        </aside>
      )}

      <section className="flex flex-col gap-3">
        <h2>{metin.salon.hizmetler}</h2>
        {doluKategoriler.length === 0 && <p className="text-muted-foreground">{metin.salon.hizmetYok}</p>}
        {doluKategoriler.map((k) => (
          <div key={k.id} className="flex flex-col gap-1.5">
            <h3 className="text-sm text-muted-foreground">{k.name}</h3>
            <ul className="divide-y rounded-xl border bg-card">
              {hizmetler
                .filter((h) => h.category_id === k.id)
                .map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span>{h.name}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{fiyatMetni(h.id)}</span>
                  </li>
                ))}
            </ul>
          </div>
        ))}
        <p className="text-sm text-muted-foreground">{metin.salon.sureNotu}</p>
      </section>

      <section className="flex flex-col gap-3">
        <h2>{metin.salon.berberler}</h2>
        {berberler.length === 0 && <p className="text-muted-foreground">{metin.salon.berberYok}</p>}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {berberler.map((b) => {
            const icerik = (
              <>
                <BerberAvatar ad={b.name} yol={b.photo_path} boyut={80} />
                <span className="font-semibold">{b.name}</span>
                {b.title && <span className="text-sm text-muted-foreground">{b.title}</span>}
              </>
            );
            const kart = "flex h-full flex-col items-center gap-1.5 rounded-xl border bg-card p-4 text-center";
            return (
              <li key={b.id}>
                {/* Karta dokunmak o berberle randevu akışını açar (hizmet adımından başlar). */}
                {randevuVeren.has(b.id) ? (
                  <Link
                    href={`${randevuYolu}?berber=${b.id}`}
                    aria-label={metin.salon.berberleRandevu(b.name)}
                    className={cn(kart, "transition-colors hover:border-foreground/30 hover:bg-muted")}
                  >
                    {icerik}
                  </Link>
                ) : (
                  <div className={kart}>{icerik}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {salon.about && (
        <section className="flex flex-col gap-2">
          <h2>{metin.salon.hakkinda}</h2>
          <p className="max-w-prose whitespace-pre-line">{salon.about}</p>
        </section>
      )}
      {saatler.length > 0 && <SalonSaatleri saatler={saatler} tz={salon.timezone} />}

      {/* Uzun sayfanın sonunda ikinci çağrı: yukarı kaydırmak gerekmesin. */}
      <Link href={randevuYolu} className={buttonVariants({ size: "lg", className: "w-full" })}>
        {metin.salon.randevuAl}
      </Link>
    </>
  );
}

export default function SalonSayfasi({ params }: PageProps<"/[slug]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6 pt-4">
      <Link
        href="/"
        className="-ml-1 inline-flex min-h-11 items-center self-start px-1 text-sm text-muted-foreground hover:text-foreground"
      >
        ← {metin.genel.anaSayfa}
      </Link>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <SalonIcerik params={params} />
      </Suspense>
    </main>
  );
}
