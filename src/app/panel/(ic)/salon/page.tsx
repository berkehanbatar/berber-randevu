import { Suspense } from "react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { metin } from "@/lib/metinler";
import { sahipSalonu, salonBilgisiGetir } from "@/lib/panel";
import { salonBilgiKaydet } from "../../actions";
import { GonderDugmesi, PanelForm } from "../../panel-form";
import { girdiSinifi } from "@/lib/stiller";
import { cn } from "@/lib/utils";
import { telefonGoster } from "@/lib/zaman";
import { KartFotografi } from "./kart-fotografi";
import { SalonFotograflari } from "./salon-fotograflari";
import { SalonGorselleri } from "./salon-gorselleri";
import { SalonKonumu } from "./salon-konumu";
import { SalonSil } from "../../salon-sil";

async function Form() {
  const bilgi = await salonBilgisiGetir();
  const m = metin.panel.salonBilgi;
  return (
    <PanelForm action={salonBilgiKaydet} className="flex max-w-xl flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {m.aciklama} {m.kisisel}
      </p>
      <label className="flex flex-col gap-1 text-sm">
        {m.ad}
        <input name="ad" defaultValue={bilgi.name} required minLength={2} maxLength={100} className={girdiSinifi} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {m.telefon}
        <input
          name="telefon"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          defaultValue={bilgi.phone ? telefonGoster(bilgi.phone) : ""}
          maxLength={20}
          placeholder={m.telefonIpucu}
          className={girdiSinifi}
        />
        <span className="text-xs text-muted-foreground">{m.telefonAciklama}</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {m.ufuk}
        <select name="ufuk" defaultValue={bilgi.booking_horizon_days} className={girdiSinifi}>
          {[...new Set([7, 14, 21, 30, 45, 60, 90, bilgi.booking_horizon_days])]
            .sort((x, y) => x - y)
            .map((g) => (
              <option key={g} value={g}>
                {m.ufukGun(g)}
              </option>
            ))}
        </select>
        <span className="text-xs text-muted-foreground">{m.ufukAciklama}</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {m.onSure}
        <select name="on_sure" defaultValue={bilgi.min_notice_minutes} className={girdiSinifi}>
          {[...new Set([0, 15, 30, 60, 120, 180, 1440, bilgi.min_notice_minutes])]
            .sort((x, y) => x - y)
            .map((d) => (
              <option key={d} value={d}>
                {m.sure(d)}
              </option>
            ))}
        </select>
        <span className="text-xs text-muted-foreground">{m.onSureAciklama}</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {m.iptalKesim}
        <select name="iptal_kesim" defaultValue={bilgi.cancel_cutoff_minutes} className={girdiSinifi}>
          {[...new Set([0, 30, 60, 120, 180, 360, 720, 1440, bilgi.cancel_cutoff_minutes])]
            .sort((x, y) => x - y)
            .map((d) => (
              <option key={d} value={d}>
                {m.sure(d)}
              </option>
            ))}
        </select>
        <span className="text-xs text-muted-foreground">{m.iptalKesimAciklama}</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {m.not}
        <input
          name="not"
          defaultValue={bilgi.notice ?? ""}
          maxLength={200}
          placeholder={m.notIpucu}
          className={girdiSinifi}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {m.hakkinda}
        <textarea
          name="hakkinda"
          defaultValue={bilgi.about ?? ""}
          maxLength={1000}
          rows={5}
          placeholder={m.hakkindaIpucu}
          className={cn(girdiSinifi, "h-auto py-2")}
        />
      </label>
      <GonderDugmesi className="self-start">{metin.panel.kaydet}</GonderDugmesi>
    </PanelForm>
  );
}

export default function SalonBilgiSayfasi() {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>{metin.panel.sayfa.salon}</h1>
        {/* Müşterinin göreceği sayfa; yayında olmayan salonda da açılır. */}
        <Link href="/panel/onizleme" className={buttonVariants({ variant: "outline" })}>
          {metin.panel.onizleme.baglanti}
        </Link>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <Form />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <SalonKonumu />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <SalonGorselleri />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <SalonFotograflari />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <KartFotografi />
      </Suspense>
      <Suspense fallback={null}>
        <SalonSilBolumu />
      </Suspense>
    </>
  );
}

// Salonu sil: yönetici destek erişiminde gösterilmez.
async function SalonSilBolumu() {
  const { salon, yoneticiBitis } = await sahipSalonu();
  if (yoneticiBitis) return null;
  return <SalonSil tz={salon.timezone} />;
}
