import Link from "next/link";
import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import { berberleriGetir, gunDurumu, panelSalonu, saatleriGetir, type Izin } from "@/lib/panel";
import {
  araligiCoz,
  gecerliGun,
  gunAnahtari,
  gunBaslangici,
  gunEkle,
  gunEtiketi,
  saatEtiketi,
  simdiMs,
} from "@/lib/zaman";
import { BALONCUK_DK, araliklariBaloncuga, baloncukSaati } from "@/lib/saatler";
import { baloncukKapat, izinEkle, izinSil } from "../../actions";
import { PanelForm } from "../../panel-form";
import { girdiSinifi } from "@/lib/stiller";
import { HaftalikDuzen } from "./haftalik-duzen";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Arama = { b?: string; g?: string };
const YARIM = BALONCUK_DK * 60_000;
const GUN_MS = 24 * 3600_000;

function gunMetni(gun: string) {
  const e = gunEtiketi(gun);
  return `${e.tarih} ${e.gun}`;
}
const isoGun = (gun: string) => {
  const [y, a, g] = gun.split("-").map(Number);
  return new Date(Date.UTC(y, a - 1, g)).getUTCDay() || 7;
};
const adres = (b: string, g: string) => `/panel/saatler?${new URLSearchParams({ b, g })}`;

async function Icerik({ searchParams }: { searchParams: Promise<Arama> }) {
  const sp = await searchParams;
  const { salon } = await panelSalonu();
  const tz = salon.timezone;
  const m = metin.panel.saatler;
  const berberler = (await berberleriGetir()).filter((b) => b.active);
  if (berberler.length === 0) return <p className="text-muted-foreground">{m.berberYok}</p>;

  const berber = berberler.find((b) => b.id === sp.b) ?? berberler[0];
  const simdi = simdiMs();
  const bugun = gunAnahtari(new Date(simdi), tz);
  const gun = gecerliGun(sp.g) && sp.g >= bugun ? sp.g : bugun;

  const gunBas = Date.parse(gunBaslangici(gun, tz));
  const gunSon = Date.parse(gunBaslangici(gunEkle(gun, 1), tz));
  const [{ saatler, izinler }, durum] = await Promise.all([
    saatleriGetir([berber.id]),
    gunDurumu(berber.id, new Date(gunBas).toISOString(), new Date(gunSon).toISOString()),
  ]);

  const kayitli = Object.fromEntries(
    [1, 2, 3, 4, 5, 6, 7].map((g) => [g, araliklariBaloncuga(saatler.filter((s) => s.weekday === g))]),
  );

  const cozulmus = (liste: Izin[]) =>
    liste.flatMap((i) => {
      const a = araligiCoz(i.period);
      return a ? [{ id: i.id, bas: a[0], son: a[1] }] : [];
    });
  const gunIzinleri = cozulmus(durum.izinler);
  const randevular = durum.randevular.map((r) => [Date.parse(r.starts_at), Date.parse(r.ends_at)]);
  const sablon = kayitli[isoGun(gun)] as number[];
  const tumGunIzinli = gunIzinleri.some((i) => i.bas <= gunBas && i.son >= gunSon);
  // Çok günlük izin listesinde tek tek kapatılan yarım saatler gösterilmez.
  const uzunIzinler = cozulmus(izinler).filter((i) => i.son - i.bas > YARIM);

  return (
    <>
      <nav className={cn("flex flex-wrap gap-1", berberler.length < 2 && "hidden")} aria-label={metin.panel.menu.berberler}>
        {berberler.map((b) => (
          <Link
            key={b.id}
            href={adres(b.id, gun)}
            className={cn(buttonVariants({ variant: b.id === berber.id ? "default" : "outline", size: "sm" }), "h-auto min-h-8 whitespace-normal")}
          >
            {b.name}
          </Link>
        ))}
      </nav>

      <section className="flex flex-col gap-3 rounded-xl border p-4">
        <h2 className="text-lg font-medium">
          {m.haftalik} · {berber.name}
        </h2>
        <p className="text-sm text-muted-foreground">{m.aciklama}</p>
        <HaftalikDuzen key={berber.id} berberId={berber.id} kayitli={kayitli} />
      </section>

      <section className="flex flex-col gap-3 rounded-xl border p-4">
        <h2 className="text-lg font-medium">{m.ozelBaslik}</h2>
        <p className="text-sm text-muted-foreground">{m.ozelAciklama}</p>
        <div className="flex flex-wrap items-center gap-2">
          {gun > bugun && (
            <Link href={adres(berber.id, gunEkle(gun, -1))} className={buttonVariants({ variant: "outline", size: "sm" })}>
              {metin.panel.takvim.onceki}
            </Link>
          )}
          <span className="font-medium">{gunMetni(gun)}</span>
          <Link href={adres(berber.id, gunEkle(gun, 1))} className={buttonVariants({ variant: "outline", size: "sm" })}>
            {metin.panel.takvim.sonraki}
          </Link>
          <form action="/panel/saatler" className="flex w-full items-end gap-2 sm:ml-auto sm:w-auto">
            <input type="hidden" name="b" value={berber.id} />
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
              <span className="sr-only">{m.tarih}</span>
              <input type="date" name="g" min={bugun} defaultValue={gun} className={girdiSinifi} />
            </label>
            <Button type="submit" variant="outline" size="sm">
              {m.goster}
            </Button>
          </form>
        </div>

        {tumGunIzinli ? (
          <p className="text-sm">{m.gunIzinli}</p>
        ) : sablon.length === 0 ? (
          <p className="text-sm text-muted-foreground">{m.sablondaKapali}</p>
        ) : (
          <>
            <div className="grid grid-cols-4 gap-1 sm:grid-cols-8">
              {sablon.map((i) => {
                const a = gunBas + i * YARIM;
                const b = a + YARIM;
                const tekKapatma = gunIzinleri.find((x) => x.bas === a && x.son === b);
                const izinde = !tekKapatma && gunIzinleri.some((x) => x.bas < b && x.son > a);
                const dolu = randevular.some(([rb, rs]) => rb < b && rs > a);
                const gecti = a <= simdi;
                const temel = "flex min-h-11 w-full items-center justify-center rounded-full border text-sm tabular-nums sm:min-h-8 sm:text-xs";
                const saat = baloncukSaati(i);

                if (gecti || dolu || izinde) {
                  const d = gecti ? m.durum.gecmis : dolu ? m.durum.dolu : m.durum.izin;
                  return (
                    <span
                      key={i}
                      title={d}
                      className={cn(
                        temel,
                        dolu ? "border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100" : "text-muted-foreground opacity-50",
                      )}
                    >
                      {saat}
                      <span className="sr-only"> {d}</span>
                    </span>
                  );
                }
                if (tekKapatma) {
                  return (
                    <PanelForm key={i} action={izinSil} mesajGizle>
                      <input type="hidden" name="id" value={tekKapatma.id} />
                      <button
                        type="submit"
                        aria-pressed={false}
                        title={m.durum.kapali}
                        className={cn(temel, "border-dashed text-muted-foreground line-through hover:bg-muted")}
                      >
                        {saat}
                      </button>
                    </PanelForm>
                  );
                }
                return (
                  <PanelForm key={i} action={baloncukKapat} mesajGizle>
                    <input type="hidden" name="berber" value={berber.id} />
                    <input type="hidden" name="gun" value={gun} />
                    <input type="hidden" name="i" value={i} />
                    <button
                      type="submit"
                      aria-pressed={true}
                      title={m.durum.acik}
                      className={cn(temel, "border-primary bg-primary text-primary-foreground hover:opacity-80")}
                    >
                      {saat}
                    </button>
                  </PanelForm>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">{m.lejant}</p>
            <PanelForm action={izinEkle} onayMetni={`${m.gunuKapat}?`}>
              <input type="hidden" name="berber" value={berber.id} />
              <input type="hidden" name="ilk" value={gun} />
              <Button type="submit" variant="outline" size="sm">
                {m.gunuKapat}
              </Button>
            </PanelForm>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-xl border p-4">
        <h2 className="text-lg font-medium">{m.izinler}</h2>
        <p className="text-sm text-muted-foreground">{m.izinAciklama}</p>
        {uzunIzinler.length === 0 ? (
          <p className="text-sm text-muted-foreground">{m.izinYok}</p>
        ) : (
          <ul className="flex flex-wrap gap-2 text-sm">
            {uzunIzinler.map((i) => {
              const ilk = gunAnahtari(new Date(i.bas), tz);
              const son = gunAnahtari(new Date(i.son - 1), tz);
              const tamGun = i.son - i.bas >= GUN_MS;
              const metni = tamGun
                ? ilk === son
                  ? gunMetni(ilk)
                  : `${gunMetni(ilk)} – ${gunMetni(son)}`
                : `${gunMetni(ilk)} ${saatEtiketi(new Date(i.bas).toISOString(), tz)}–${saatEtiketi(new Date(i.son).toISOString(), tz)}`;
              return (
                <li key={i.id}>
                  <PanelForm action={izinSil} mesajGizle className="flex items-center gap-1 rounded border pl-2">
                    <input type="hidden" name="id" value={i.id} />
                    <span>{metni}</span>
                    <Button type="submit" variant="ghost" size="sm" aria-label={`${metin.panel.sil}: ${metni}`}>
                      ✕
                    </Button>
                  </PanelForm>
                </li>
              );
            })}
          </ul>
        )}
        <PanelForm action={izinEkle} sifirla className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="berber" value={berber.id} />
          <label className="flex w-full flex-col gap-1 text-sm sm:w-auto">
            {m.izinBas}
            <input type="date" name="ilk" min={bugun} required className={girdiSinifi} />
          </label>
          <label className="flex w-full flex-col gap-1 text-sm sm:w-auto">
            {m.izinSon}
            <input type="date" name="son" min={bugun} className={girdiSinifi} />
          </label>
          <Button type="submit">{metin.panel.ekle}</Button>
        </PanelForm>
      </section>
    </>
  );
}

export default function SaatlerSayfasi({ searchParams }: PageProps<"/panel/saatler">) {
  return (
    <>
      <h1 className="text-xl font-semibold">{metin.panel.sayfa.saatler}</h1>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <Icerik searchParams={searchParams as Promise<Arama>} />
      </Suspense>
    </>
  );
}
