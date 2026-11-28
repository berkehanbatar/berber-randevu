import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { metin } from "@/lib/metinler";
import {
  berberleriGetir,
  hizmetleriGetir,
  panelSalonu,
  randevulariGetir,
  type PanelBerber,
  type PanelHizmet,
  type PanelRandevu,
} from "@/lib/panel";
import {
  fiyatEtiketi,
  gecerliGun,
  gunAnahtari,
  gunBaslangici,
  gunEkle,
  gunEtiketi,
  haftaBasi,
  saatEtiketi,
  simdiMs,
} from "@/lib/zaman";
import { cn } from "@/lib/utils";
import { randevuDegistir, randevuEkle, randevuIptal } from "../actions";
import { PanelForm } from "../panel-form";
import { girdiSinifi } from "@/lib/stiller";
import { Button, buttonVariants } from "@/components/ui/button";

type Arama = { g?: string; v?: string; b?: string };

function adres(a: { g: string; v: string; b: string | null }) {
  const p = new URLSearchParams({ g: a.g, v: a.v });
  if (a.b) p.set("b", a.b);
  return `/panel?${p}`;
}

async function Takvim({ searchParams }: { searchParams: Promise<Arama> }) {
  await connection(); // "bugün" ve "şimdi" istek anına göre hesaplanır
  const sp = await searchParams;
  const { salon } = await panelSalonu();
  const tz = salon.timezone;
  const bugun = gunAnahtari(new Date(simdiMs()), tz);
  const v = sp.v === "hafta" ? "hafta" : "gun";
  const g = gecerliGun(sp.g) ? sp.g : bugun;
  const [berberler, hizmetler] = await Promise.all([berberleriGetir(), hizmetleriGetir()]);
  const b = berberler.some((x) => x.id === sp.b) ? sp.b! : null;

  const bas = v === "hafta" ? haftaBasi(g) : g;
  const gunSayisi = v === "hafta" ? 7 : 1;
  const gunler = Array.from({ length: gunSayisi }, (_, i) => gunEkle(bas, i));
  const randevular = await randevulariGetir(
    gunBaslangici(bas, tz),
    gunBaslangici(gunEkle(bas, gunSayisi), tz),
    b,
  );
  const simdi = simdiMs();
  const m = metin.panel.takvim;
  const aktifBerberler = berberler.filter((x) => x.active);

  const etiket = (gun: string) => {
    const e = gunEtiketi(gun);
    return `${e.gun} ${e.tarih}`;
  };
  // Büyük yazıda uzun adlar satıra sarılsın (taşmasın).
  const sekme = (aktif: boolean) =>
    cn(buttonVariants({ variant: aktif ? "default" : "outline", size: "sm" }), "h-auto min-h-8 max-w-full shrink whitespace-normal");

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={adres({ g: gunEkle(bas, -gunSayisi), v, b })} className={sekme(false)}>
          {m.onceki}
        </Link>
        <Link href={adres({ g: bugun, v, b })} className={sekme(false)}>
          {m.bugun}
        </Link>
        <Link href={adres({ g: gunEkle(bas, gunSayisi), v, b })} className={sekme(false)}>
          {m.sonraki}
        </Link>
        <span className="mx-2 font-medium">
          {v === "hafta" ? `${etiket(gunler[0])} – ${etiket(gunler[6])}` : etiket(g)}
        </span>
        <div className="ml-auto flex gap-1">
          <Link href={adres({ g, v: "gun", b })} className={sekme(v === "gun")}>
            {m.gun}
          </Link>
          <Link href={adres({ g, v: "hafta", b })} className={sekme(v === "hafta")}>
            {m.hafta}
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 text-sm">
        <Link href={adres({ g, v, b: null })} className={sekme(b === null)}>
          {metin.panel.hepsi}
        </Link>
        {berberler.map((x) => (
          <Link key={x.id} href={adres({ g, v, b: x.id })} className={sekme(b === x.id)}>
            {x.name}
            {!x.active && ` (${metin.panel.pasif})`}
          </Link>
        ))}
      </div>

      <details className="rounded-xl border p-4">
        <summary className="cursor-pointer font-medium">{m.yeniBaslik}</summary>
        <YeniRandevu
          hizmetler={hizmetler.filter((h) => h.active)}
          berberler={aktifBerberler}
          gun={g < bugun ? bugun : g}
          seciliBerber={b}
        />
      </details>

      {gunler.map((gun) => {
        const liste = randevular.filter((r) => gunAnahtari(new Date(r.starts_at), tz) === gun);
        return (
          <section key={gun} className="flex flex-col gap-2">
            {v === "hafta" && (
              <h2 className={cn("font-medium", gun === bugun && "text-primary")}>{etiket(gun)}</h2>
            )}
            {liste.length === 0 ? (
              <p className="text-sm text-muted-foreground">{m.bos}</p>
            ) : (
              <ul className="divide-y rounded-xl border">
                {liste.map((r) => (
                  <RandevuSatiri
                    key={r.id}
                    r={r}
                    tz={tz}
                    berberler={aktifBerberler}
                    degistirilebilir={r.status === "confirmed" && Date.parse(r.starts_at) > simdi}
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
}: {
  r: PanelRandevu;
  tz: string;
  berberler: PanelBerber[];
  degistirilebilir: boolean;
}) {
  const m = metin.panel.takvim;
  const iptal = r.status === "cancelled";
  return (
    <li className={cn("flex flex-col gap-2 p-3", iptal && "opacity-60")}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className={cn("font-medium tabular-nums", iptal && "line-through")}>
          {saatEtiketi(r.starts_at, tz)}–{saatEtiketi(r.ends_at, tz)}
        </span>
        <span>{r.customer_name ?? "—"}</span>
        {r.customer_phone && (
          <a href={`tel:${r.customer_phone}`} className="text-sm tabular-nums hover:underline">
            {r.customer_phone}
          </a>
        )}
        <span className="text-sm text-muted-foreground">
          {r.hizmet} · {r.berber}
          {r.price !== null && ` · ${fiyatEtiketi(r.price)}`}
        </span>
        <span className="ml-auto flex gap-1 text-xs">
          <span className="rounded border px-1.5 py-0.5">
            {r.source === "phone" ? m.kaynakTelefon : m.kaynakOnline}
          </span>
          {r.status !== "confirmed" && (
            <span className="rounded border px-1.5 py-0.5">{metin.yonet.durum[r.status]}</span>
          )}
        </span>
      </div>
      {degistirilebilir && (
        <div className="flex flex-wrap items-start gap-2">
          <PanelForm action={randevuIptal} onayMetni={m.iptalOnay} className="flex flex-wrap gap-2">
            <input type="hidden" name="id" value={r.id} />
            <Button type="submit" variant="outline" size="sm">
              {m.iptalEt}
            </Button>
          </PanelForm>
          <details className="flex-1">
            <summary className={cn(buttonVariants({ variant: "outline", size: "sm" }), "cursor-pointer list-none")}>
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
              <Button type="submit" size="sm">
                {metin.panel.kaydet}
              </Button>
            </PanelForm>
          </details>
        </div>
      )}
    </li>
  );
}

function YeniRandevu({
  hizmetler,
  berberler,
  gun,
  seciliBerber,
}: {
  hizmetler: PanelHizmet[];
  berberler: PanelBerber[];
  gun: string;
  seciliBerber: string | null;
}) {
  const m = metin.panel.takvim;
  if (hizmetler.length === 0 || berberler.length === 0) {
    return <p className="mt-3 text-sm text-muted-foreground">{metin.panel.saatler.berberYok}</p>;
  }
  return (
    <PanelForm action={randevuEkle} sifirla className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 [&>*]:min-w-0">
      <label className="flex flex-col gap-1 text-sm">
        {metin.akis.hizmet}
        <select name="hizmet" required className={girdiSinifi}>
          {hizmetler.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name} · {metin.salon.dakika(h.duration_minutes)}
            </option>
          ))}
        </select>
      </label>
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
        <input type="time" name="saat" required step={300} className={girdiSinifi} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {metin.akis.ad}
        <input name="ad" required minLength={2} maxLength={100} autoComplete="off" className={girdiSinifi} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {metin.akis.telefon}
        <input
          name="telefon"
          type="tel"
          required
          placeholder={metin.akis.telefonIpucu}
          autoComplete="off"
          className={girdiSinifi}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm sm:col-span-2">
        {m.eposta}
        <input name="eposta" type="email" maxLength={254} autoComplete="off" className={girdiSinifi} />
      </label>
      <div className="rounded-md bg-muted p-3 text-sm sm:col-span-2">
        <p className="font-medium">{m.sozluMetinBaslik}</p>
        <p className="mt-1">{m.sozluMetin}</p>
      </div>
      <label className="flex items-start gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="onay" required className="mt-1" />
        <span>{m.sozluOnay}</span>
      </label>
      <Button type="submit" className="sm:col-span-2 sm:justify-self-start">
        {metin.panel.ekle}
      </Button>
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
