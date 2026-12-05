import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { metin } from "@/lib/metinler";
import {
  berberleriGetir,
  cakismalariGetir,
  hizmetleriGetir,
  isaretsizRandevular,
  kesimSayaci,
  panelSalonu,
  randevulariGetir,
  saatleriGetir,
  ekSaatleriGetir,
  randevuAra,
  type PanelBerber,
  type PanelHizmet,
  type PanelRandevu,
} from "@/lib/panel";
import {
  ayBasi,
  oncekiAyBasi,
  fiyatEtiketi,
  gecerliGun,
  gunAnahtari,
  gunBaslangici,
  gunEkle,
  gunEtiketi,
  haftaBasi,
  saatEtiketi,
  simdiMs,
  telefonGoster,
} from "@/lib/zaman";
import { gunHucreleri, takvimAdresi } from "@/lib/takvim";
import { cn } from "@/lib/utils";
import { gelmeIsaretle, kapidanGeldi, randevuDegistir, randevuEkle, randevuIptal } from "../takvim-actions";
import { GonderDugmesi, PanelForm } from "../panel-form";
import { OnayPenceresi } from "../onay-penceresi";
import { girdiSinifi } from "@/lib/stiller";
import { buttonVariants } from "@/components/ui/button";
import { SaatIzgarasi, type Sutun } from "./saat-izgarasi";
import { TakvimSecici } from "./takvim-secici";
import { HizmetSecimi } from "./hizmet-secimi";
import type { Cakisma } from "@/lib/cakisma";

type Arama = { g?: string; v?: string; b?: string; yb?: string; yg?: string; ys?: string; ara?: string };

async function Takvim({ searchParams }: { searchParams: Promise<Arama> }) {
  await connection(); // "bugün" ve "şimdi" istek anına göre hesaplanır
  const sp = await searchParams;
  const { salon, rol, berberId } = await panelSalonu();
  const tz = salon.timezone;
  const bugun = gunAnahtari(new Date(simdiMs()), tz);
  const v = sp.v === "hafta" ? "hafta" : "gun";
  const g = gecerliGun(sp.g) ? sp.g : bugun;
  const [berberler, hizmetler, cakismalar] = await Promise.all([berberleriGetir(), hizmetleriGetir(), cakismalariGetir()]);
  // Berber yalnız kendi takvimini görür (berberleriGetir de yalnız onu döndürür).
  const b = berberId ?? (berberler.some((x) => x.id === sp.b) ? sp.b! : null);

  const bas = v === "hafta" ? haftaBasi(g) : g;
  const gunSayisi = v === "hafta" ? 7 : 1;
  const gunler = Array.from({ length: gunSayisi }, (_, i) => gunEkle(bas, i));
  const simdi = simdiMs();
  const m = metin.panel.takvim;
  const aktifBerberler = berberler.filter((x) => x.active);

  // Kesim sayacı: dönemler salon saatine göre, bugüne (gerçek "şimdi") göre hesaplanır.
  const bugunGercek = gunAnahtari(new Date(simdi), tz);
  const buHaftaBasi = haftaBasi(bugunGercek);
  const buAyBasi = ayBasi(bugunGercek);
  // Izgara: gün görünümünde sütunlar berberler, tek berberin haftasında sütunlar günler.
  // Tüm berberlerin haftası ızgaraya sığmaz; o zaman yalnız liste gösterilir.
  const izgaraBerberleri = b ? berberler.filter((x) => x.id === b) : v === "gun" ? aktifBerberler : [];
  // Birbirinden bağımsız dört sorgu aynı anda (sırayla beklemek sayfayı her sorgu kadar uzatıyordu).
  const araSorgu = typeof sp.ara === "string" ? sp.ara.trim().slice(0, 50) : "";
  const [randevular, isaretsiz, tumKesimler, { saatler, izinler }, ekSaatler, aramaSonucu] = await Promise.all([
    randevulariGetir(gunBaslangici(bas, tz), gunBaslangici(gunEkle(bas, gunSayisi), tz), b),
    isaretsizRandevular(berberId),
    kesimSayaci(
      berberler.map((x) => x.id),
      {
        haftaBasi: gunBaslangici(buHaftaBasi, tz),
        oncekiHaftaBasi: gunBaslangici(gunEkle(buHaftaBasi, -7), tz),
        ayBasi: gunBaslangici(buAyBasi, tz),
        oncekiAyBasi: gunBaslangici(oncekiAyBasi(bugunGercek), tz),
        simdi: gunBaslangici(gunEkle(bugunGercek, 1), tz),
      },
    ),
    saatleriGetir(izgaraBerberleri.map((x) => x.id)),
    ekSaatleriGetir(izgaraBerberleri.map((x) => x.id), bas, gunEkle(bas, gunSayisi - 1)),
    araSorgu ? randevuAra(araSorgu, gunBaslangici(bugun, tz), berberId) : Promise.resolve(null),
  ]);
  const kesimler = tumKesimler.filter((k) => {
    const x = berberler.find((b) => b.id === k.berberId);
    return x?.active || k.hafta + k.oncekiHafta + k.ay + k.oncekiAy > 0;
  });
  const hucreler = (berberId: string, gun: string) =>
    gunHucreleri({
      gun,
      tz,
      simdi,
      saatler: saatler.filter((s) => s.barber_id === berberId),
      ekSaatler: ekSaatler.filter((e) => e.barber_id === berberId),
      izinler: izinler.filter((i) => i.barber_id === berberId),
      randevular: randevular.filter((r) => r.barber_id === berberId),
    });
  const yeniAdres = (berber: string, gun: string) => (saat: string) =>
    `${takvimAdresi({ g, v, b, yeni: { berber, gun, saat } })}#yeni`;
  const etiket = (gun: string) => {
    const e = gunEtiketi(gun);
    return `${e.gun} ${e.tarih}`;
  };
  const sutunlar: Sutun[] =
    v === "gun"
      ? izgaraBerberleri.map((x) => ({
          anahtar: x.id,
          baslik: x.name,
          hucreler: hucreler(x.id, g),
          yeniAdres: yeniAdres(x.id, g),
        }))
      : izgaraBerberleri.flatMap((x) =>
          gunler.map((gun) => ({
            anahtar: gun,
            baslik: etiket(gun),
            vurgu: gun === bugun,
            hucreler: hucreler(x.id, gun),
            yeniAdres: yeniAdres(x.id, gun),
          })),
        );

  // Boş hücreden gelindiyse yeni randevu formu açık ve dolu gelir.
  const yeni =
    aktifBerberler.some((x) => x.id === sp.yb) && gecerliGun(sp.yg) && /^\d{2}:\d{2}$/.test(sp.ys ?? "")
      ? { berber: sp.yb!, gun: sp.yg!, saat: sp.ys! }
      : null;

  const sekme = (aktif: boolean) => buttonVariants({ variant: aktif ? "default" : "outline", size: "sm" });

  return (
    <>
      <h1>{metin.panel.menu.takvim}</h1>
      {kesimler.length > 0 && (
        <section aria-label={m.kesimBaslik} className="flex flex-col gap-2 rounded-xl border bg-card p-3 text-sm">
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{m.kesimBaslik}</span> · {m.kesimAciklama}
          </p>
          <ul className="divide-y">
            {kesimler.map((k) => (
              <li key={k.berberId} className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-4">
                {berberId ? null : (
                  <span className="font-medium sm:w-40 sm:shrink-0">
                    {berberler.find((x) => x.id === k.berberId)?.name}
                  </span>
                )}
                <span className="flex flex-wrap gap-x-6 gap-y-1 tabular-nums">
                  <span>
                    {m.kesimHafta} <b>{k.hafta}</b>{" "}
                    <span className="text-muted-foreground">· {m.kesimGecenHafta(k.oncekiHafta)}</span>
                  </span>
                  <span>
                    {m.kesimAy} <b>{k.ay}</b>{" "}
                    <span className="text-muted-foreground">· {m.kesimGecenAy(k.oncekiAy)}</span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {isaretsiz.sayi > 0 && isaretsiz.ilk && (
        <div role="status" className="flex flex-col gap-2 rounded-xl border border-warning/40 bg-warning-muted p-3 text-sm">
          <p className="font-medium">{m.isaretsizBaslik(isaretsiz.sayi)}</p>
          <p>{m.isaretsizMetin}</p>
          <Link
            href={`${takvimAdresi({ g: gunAnahtari(new Date(isaretsiz.ilk.starts_at), tz), v: "gun", b })}#r-${isaretsiz.ilk.id}`}
            className={cn(buttonVariants({ variant: "outline" }), "min-h-11 self-start")}
          >
            {m.isaretsizGit}
          </Link>
        </div>
      )}
      <section aria-label={m.ara} className="flex flex-col gap-2">
        <form action="/panel" className="flex items-end gap-2" role="search">
          <input type="hidden" name="g" value={g} />
          <input type="hidden" name="v" value={v} />
          {b && <input type="hidden" name="b" value={b} />}
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
            <span className="sr-only">{m.ara}</span>
            <input
              type="search"
              name="ara"
              defaultValue={araSorgu}
              maxLength={50}
              autoComplete="off"
              placeholder={m.araIpucu}
              className={girdiSinifi}
            />
          </label>
          <button type="submit" className={cn(buttonVariants({ variant: "outline" }), "min-h-11")}>
            {m.araDugme}
          </button>
        </form>
        {araSorgu && (
          <div role="status" className="flex flex-col gap-2 rounded-xl border bg-card p-3 text-sm">
            {aramaSonucu === null ? (
              <p className="text-muted-foreground">{m.araKisa}</p>
            ) : aramaSonucu.length === 0 ? (
              <p className="text-muted-foreground">{m.araYok}</p>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">{m.araSonuc(aramaSonucu.length)}</p>
                <ul className="divide-y">
                  {aramaSonucu.map((r) => {
                    const gun = gunAnahtari(new Date(r.starts_at), tz);
                    return (
                      <li key={r.id}>
                        <Link
                          href={`${takvimAdresi({ g: gun, v: "gun", b: berberId ? b : r.barber_id })}#r-${r.id}`}
                          className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 py-1.5 hover:underline"
                        >
                          <span className="tabular-nums">
                            {etiket(gun)} {saatEtiketi(r.starts_at, tz)}
                          </span>
                          <span className="font-medium">{r.customer_name}</span>
                          {r.customer_phone && (
                            <span className="tabular-nums text-muted-foreground">{telefonGoster(r.customer_phone)}</span>
                          )}
                          {!berberId && <span className="text-muted-foreground">· {r.berber}</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            <Link href={takvimAdresi({ g, v, b })} className="self-start text-xs underline">
              {m.araTemizle}
            </Link>
          </div>
        )}
      </section>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={takvimAdresi({ g: gunEkle(bas, -gunSayisi), v, b })}
          aria-label={v === "hafta" ? m.oncekiHafta : m.onceki}
          className={sekme(false)}
        >
          ‹
        </Link>
        <Link href={takvimAdresi({ g: bugun, v, b })} className={sekme(false)}>
          {m.bugun}
        </Link>
        <Link
          href={takvimAdresi({ g: gunEkle(bas, gunSayisi), v, b })}
          aria-label={v === "hafta" ? m.sonrakiHafta : m.sonraki}
          className={sekme(false)}
        >
          ›
        </Link>
        <span className="mx-1 font-medium">
          {v === "hafta" ? `${etiket(gunler[0])} – ${etiket(gunler[6])}` : etiket(g)}
        </span>
        <div className="ml-auto flex gap-1">
          <Link href={takvimAdresi({ g, v: "gun", b })} className={sekme(v === "gun")}>
            {m.gun}
          </Link>
          <Link href={takvimAdresi({ g, v: "hafta", b })} className={sekme(v === "hafta")}>
            {m.hafta}
          </Link>
        </div>
      </div>

      <TakvimSecici g={g} v={v} b={b} berberler={berberler} berberSecimi={rol === "sahip"} />

      {izgaraBerberleri.length > 0 ? (
        <SaatIzgarasi sutunlar={sutunlar} />
      ) : (
        <p className="text-sm text-muted-foreground">{m.haftaBerberSec}</p>
      )}

      <details
        key={yeni ? `${yeni.berber}${yeni.gun}${yeni.saat}` : "kapali"}
        id="yeni"
        open={!!yeni}
        className="group scroll-mt-4 rounded-xl border bg-card p-4"
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
          <span aria-hidden className="transition-transform group-open:rotate-90">▸</span>
          {m.yeniBaslik}
        </summary>
        <YeniRandevu
          hizmetler={hizmetler.filter((h) => h.active)}
          cakismalar={cakismalar}
          berberler={aktifBerberler}
          gun={yeni?.gun ?? (g < bugun ? bugun : g)}
          saat={yeni?.saat}
          seciliBerber={yeni?.berber ?? b}
        />
      </details>

      {aktifBerberler.length > 0 && hizmetler.some((h) => h.active) && (
        <details className="group rounded-xl border bg-card p-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
            <span aria-hidden className="transition-transform group-open:rotate-90">▸</span>
            {m.kapidanBaslik}
          </summary>
          <PanelForm action={kapidanGeldi} sifirla className="mt-3 flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">{m.kapidanAciklama}</p>
            <fieldset className="flex flex-col gap-1 text-sm">
              <legend className="mb-1">{metin.akis.hizmet}</legend>
              <HizmetSecimi hizmetler={hizmetler.filter((h) => h.active)} cakismalar={cakismalar} />
            </fieldset>
            <label className="flex flex-col gap-1 text-sm sm:max-w-xs">
              {metin.akis.berber}
              <select name="berber" required defaultValue={b ?? undefined} className={girdiSinifi}>
                {aktifBerberler.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <GonderDugmesi className="self-start">{m.kapidanDugme}</GonderDugmesi>
          </PanelForm>
        </details>
      )}

      <h2>{m.randevular}</h2>
      {gunler.map((gun) => {
        const liste = randevular.filter((r) => gunAnahtari(new Date(r.starts_at), tz) === gun);
        return (
          <section key={gun} className="flex flex-col gap-2">
            {v === "hafta" && (
              <h3 className={cn(gun === bugun && "text-primary")}>{etiket(gun)}</h3>
            )}
            {liste.length === 0 ? (
              <p className="text-sm text-muted-foreground">{m.bos}</p>
            ) : (
              <ul className="divide-y rounded-xl border bg-card">
                {liste.map((r) => (
                  <RandevuSatiri
                    key={r.id}
                    r={r}
                    tz={tz}
                    berberler={aktifBerberler}
                    degistirilebilir={r.status === "confirmed" && Date.parse(r.starts_at) > simdi}
                    isaretlenebilir={
                      r.status !== "cancelled" &&
                      Date.parse(r.starts_at) <= simdi &&
                      Date.parse(r.ends_at) > simdi - 7 * 86_400_000
                    }
                    bitti={Date.parse(r.ends_at) <= simdi}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}

function RandevuSatiri({
  r,
  tz,
  berberler,
  degistirilebilir,
  isaretlenebilir,
  bitti,
}: {
  r: PanelRandevu;
  tz: string;
  berberler: PanelBerber[];
  degistirilebilir: boolean;
  isaretlenebilir: boolean;
  bitti: boolean; // "geldi" yalnız bitişten sonra; "gelmedi" başlayınca (DB'de de aynı kural)
}) {
  const m = metin.panel.takvim;
  const iptal = r.status === "cancelled";
  return (
    <li id={`r-${r.id}`} className={cn("flex scroll-mt-4 flex-col gap-2 p-3 target:bg-vurgu-muted", iptal && "opacity-60")}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className={cn("font-medium tabular-nums", iptal && "line-through")}>
          {saatEtiketi(r.starts_at, tz)}–{saatEtiketi(r.ends_at, tz)}
        </span>
        <span>{r.customer_name ?? (r.source === "walk_in" ? m.kapidanAd : "—")}</span>
        {r.customer_phone && (
          <a href={`tel:${r.customer_phone}`} className="text-sm tabular-nums hover:underline">
            {telefonGoster(r.customer_phone)}
          </a>
        )}
        <span className="text-sm text-muted-foreground">
          {r.hizmet} · {r.berber}
          {r.price !== null && ` · ${fiyatEtiketi(r.price)}`}
        </span>
        <span className="ml-auto flex gap-1 text-xs">
          <span className="rounded border px-1.5 py-0.5">
            {r.source === "phone" ? m.kaynakTelefon : r.source === "walk_in" ? m.kaynakKapidan : m.kaynakOnline}
          </span>
          {r.status === "completed" || r.status === "no_show" ? (
            <span className="rounded border px-1.5 py-0.5 font-medium">
              {r.status === "completed" ? m.geldi : m.gelmedi}
            </span>
          ) : (
            r.status !== "confirmed" && (
              <span className="rounded border px-1.5 py-0.5">{metin.yonet.durum[r.status]}</span>
            )
          )}
        </span>
      </div>
      {isaretlenebilir && (
        <div className="flex flex-wrap gap-2">
          {r.status !== "completed" && bitti && (
            <PanelForm action={gelmeIsaretle} mesajGizle>
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="sonuc" value="geldi" />
              <GonderDugmesi variant="outline" className="min-h-11 min-w-24">
                {r.status === "no_show" ? m.geldiDuzelt : m.geldi}
              </GonderDugmesi>
            </PanelForm>
          )}
          {r.status !== "no_show" && (
            <PanelForm action={gelmeIsaretle} mesajGizle>
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="sonuc" value="gelmedi" />
              <GonderDugmesi variant="outline" className="min-h-11 min-w-24">
                {r.status === "completed" ? m.gelmediDuzelt : m.gelmedi}
              </GonderDugmesi>
            </PanelForm>
          )}
        </div>
      )}
      {degistirilebilir && (
        <div className="flex flex-wrap items-start gap-2">
          <PanelForm action={randevuIptal} className="flex flex-wrap gap-2">
            <input type="hidden" name="id" value={r.id} />
            <OnayPenceresi etiket={m.iptalEt} metni={m.iptalOnay} onayEtiketi={metin.yonet.evetIptal} />
          </PanelForm>
          <details className="flex-1">
            <summary className={cn(buttonVariants({ variant: "outline", size: "sm" }), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
              {m.degistir}
            </summary>
            <PanelForm action={randevuDegistir} className="mt-2 flex flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={r.id} />
              <label className="flex flex-col gap-1 text-sm">
                {m.tarih}
                <input
                  type="date"
                  name="tarih"
                  required
                  defaultValue={gunAnahtari(new Date(r.starts_at), tz)}
                  className={girdiSinifi}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                {m.saat}
                <input
                  type="time"
                  name="saat"
                  required
                  step={300}
                  defaultValue={saatEtiketi(r.starts_at, tz)}
                  className={girdiSinifi}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                {metin.akis.berber}
                <select name="berber" defaultValue={r.barber_id} className={girdiSinifi}>
                  {berberler.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              <GonderDugmesi size="sm">{metin.panel.kaydet}</GonderDugmesi>
            </PanelForm>
          </details>
        </div>
      )}
    </li>
  );
}

function YeniRandevu({
  hizmetler,
  cakismalar,
  berberler,
  gun,
  saat,
  seciliBerber,
}: {
  hizmetler: PanelHizmet[];
  cakismalar: Cakisma[];
  berberler: PanelBerber[];
  gun: string;
  saat?: string;
  seciliBerber: string | null;
}) {
  const m = metin.panel.takvim;
  if (hizmetler.length === 0 || berberler.length === 0) {
    return <p className="mt-3 text-sm text-muted-foreground">{metin.panel.saatler.berberYok}</p>;
  }
  return (
    <PanelForm action={randevuEkle} sifirla className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 [&>*]:min-w-0">
      <fieldset className="flex flex-col gap-1 text-sm sm:col-span-2">
        <legend className="mb-1">{metin.akis.hizmet}</legend>
        <HizmetSecimi hizmetler={hizmetler} cakismalar={cakismalar} />
        <span className="text-xs text-muted-foreground">{m.hizmetIpucu}</span>
      </fieldset>
      <label className="flex flex-col gap-1 text-sm">
        {metin.akis.berber}
        <select name="berber" required defaultValue={seciliBerber ?? undefined} className={girdiSinifi}>
          {berberler.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {m.tarih}
        <input type="date" name="tarih" required defaultValue={gun} className={girdiSinifi} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {m.saat}
        <input type="time" name="saat" required step={300} defaultValue={saat} className={girdiSinifi} />
      </label>
      <label className="flex flex-col gap-1 text-sm sm:col-span-2">
        {metin.akis.ad}
        <input name="ad" required minLength={2} maxLength={100} autoComplete="off" className={girdiSinifi} />
      </label>
      <div className="rounded-md bg-muted p-3 text-sm sm:col-span-2">
        <p className="font-medium">{m.sozluMetinBaslik}</p>
        <p className="mt-1">{m.sozluMetin}</p>
      </div>
      <label className="flex items-start gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="onay" required className="mt-0.5 size-5 shrink-0 accent-[var(--vurgu)]" />
        <span>{m.sozluOnay}</span>
      </label>
      <GonderDugmesi className="sm:col-span-2 sm:justify-self-start">{metin.panel.ekle}</GonderDugmesi>
    </PanelForm>
  );
}

export default function TakvimSayfasi({ searchParams }: PageProps<"/panel">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
      <Takvim searchParams={searchParams as Promise<Arama>} />
    </Suspense>
  );
}
