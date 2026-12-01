import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import { panelOturumu } from "@/lib/panel";
import { sifreDegistir } from "../../actions";
import { PanelForm } from "../../panel-form";
import { girdiSinifi } from "@/lib/stiller";
import { Button } from "@/components/ui/button";

async function Form() {
  const { eposta, rol, sifreDegismeli } = await panelOturumu();
  const m = metin.panel.hesap;
  return (
    <PanelForm action={sifreDegistir} sifirla className="flex max-w-xl flex-col gap-4">
      {sifreDegismeli && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
          {m.geciciUyari}
        </p>
      )}
      <p className="text-sm text-muted-foreground">{eposta}</p>
      {rol === "berber" && (
        <details className="rounded-xl border p-3 text-sm" open={sifreDegismeli}>
          <summary className="cursor-pointer font-medium">{m.berberAydinlatmaBaslik}</summary>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
            {m.berberAydinlatma.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </details>
      )}
      <h2 className="font-medium">{m.sifreBaslik}</h2>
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
      <Button type="submit" className="self-start">
        {m.degistir}
      </Button>
    </PanelForm>
  );
}

export default function HesapSayfasi() {
  return (
    <>
      <h1 className="text-xl font-semibold">{metin.panel.hesap.baslik}</h1>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <Form />
      </Suspense>
    </>
  );
}
