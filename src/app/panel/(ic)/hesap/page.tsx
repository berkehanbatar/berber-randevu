import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import { panelOturumu } from "@/lib/panel";
import { gorunenKimlik } from "@/lib/kullanici-adi";
import { sifreDegistir } from "../../actions";
import { GonderDugmesi, PanelForm } from "../../panel-form";
import { girdiSinifi } from "@/lib/stiller";
import { KartOnayim } from "./kart-onayim";
import { BildirimAyari } from "./bildirim-ayari";

// Yönetici destek erişiminde bildirim ayarı gösterilmez (DB de abone olmaya izin vermez).
async function Bildirim() {
  const { yoneticiBitis } = await panelOturumu();
  return yoneticiBitis ? null : <BildirimAyari />;
}

async function Form() {
  const { eposta, rol, sifreDegismeli } = await panelOturumu();
  const m = metin.panel.hesap;
  return (
    <PanelForm action={sifreDegistir} sifirla className="flex max-w-xl flex-col gap-4">
      {sifreDegismeli && (
        <p role="status" className="rounded-xl border border-warning bg-warning-muted px-4 py-3 text-sm text-foreground">
          {m.geciciUyari}
        </p>
      )}
      <p className="text-sm text-muted-foreground">{gorunenKimlik(eposta)}</p>
      {/* Rolüne göre kendi verisi için aydınlatma: berber ya da salon sahibi */}
      <details className="group rounded-xl border bg-card p-3 text-sm" open={sifreDegismeli}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden font-medium">
          <span aria-hidden className="transition-transform group-open:rotate-90">▸</span>
          {rol === "berber" ? m.berberAydinlatmaBaslik : m.sahipAydinlatmaBaslik}
        </summary>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
          {(rol === "berber" ? m.berberAydinlatma : m.sahipAydinlatma).map((s, n) =>
            typeof s === "string" ? (
              <li key={s}>{s}</li>
            ) : (
              // İç dizi: kural ihlali maddeleri, alt liste olarak.
              <li key={n} className="list-none">
                <ul className="flex list-[circle] flex-col gap-1 pl-5">
                  {s.map((k) => (
                    <li key={k}>{k}</li>
                  ))}
                </ul>
              </li>
            ),
          )}
        </ul>
      </details>
      <h2>{m.sifreBaslik}</h2>
      <label className="flex flex-col gap-1 text-sm">
        {m.yeniSifre}
        <input
          type="password"
          name="sifre"
          required
          minLength={8}
          maxLength={72}
          autoComplete="new-password"
          className={girdiSinifi}
        />
        <span className="text-xs text-muted-foreground">{m.sifreIpucu}</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {m.tekrar}
        <input
          type="password"
          name="tekrar"
          required
          minLength={8}
          maxLength={72}
          autoComplete="new-password"
          className={girdiSinifi}
        />
      </label>
      <GonderDugmesi className="self-start">{m.degistir}</GonderDugmesi>
    </PanelForm>
  );
}

export default function HesapSayfasi() {
  return (
    <>
      <h1>{metin.panel.hesap.baslik}</h1>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <Form />
      </Suspense>
      <Suspense fallback={null}>
        <Bildirim />
      </Suspense>
      <Suspense fallback={null}>
        <KartOnayim />
      </Suspense>
    </>
  );
}
