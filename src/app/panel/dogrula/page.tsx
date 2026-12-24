import type { Metadata } from "next";
import { metin } from "@/lib/metinler";
import { Button } from "@/components/ui/button";
import { cikisYap } from "../actions";
import { koduDogrula } from "../iki-adim-actions";
import { KodGirdisi } from "../kod-girdisi";
import { GonderDugmesi, PanelForm } from "../panel-form";

const m = metin.yonetim.ikiAdim;
export const metadata: Metadata = { title: m.girisBaslik, robots: { index: false } };

// Kod uygulaması kurulu yönetici, şifreden sonra buraya yönlenir (lib/panel.ts, migration 63).
export default function DogrulaSayfasi() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-5 p-6">
      <header className="flex flex-col gap-1">
        <h1>{m.girisBaslik}</h1>
        <p className="text-sm text-muted-foreground">{m.girisAciklama}</p>
      </header>
      <PanelForm action={koduDogrula} className="flex flex-col gap-4">
        <KodGirdisi odakla />
        <GonderDugmesi>{m.dogrula}</GonderDugmesi>
      </PanelForm>
      <form action={cikisYap}>
        <Button type="submit" variant="outline" size="sm">{metin.panel.cikis}</Button>
      </form>
    </main>
  );
}
