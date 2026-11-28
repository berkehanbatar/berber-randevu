import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import { berberleriGetir, panelSalonu, saatleriGetir } from "@/lib/panel";
import { araligiCoz, gunAnahtari, gunEtiketi } from "@/lib/zaman";
import { izinEkle, izinSil, saatEkle, saatSil } from "../../actions";
import { PanelForm, girdiSinifi } from "../../panel-form";
import { Button } from "@/components/ui/button";

const kisa = (t: string) => t.slice(0, 5); // "09:00:00" -> "09:00"

function gunMetni(gun: string) {
  const e = gunEtiketi(gun);
  return `${e.tarih} ${e.gun}`;
}

async function Icerik() {
  const { salon } = await panelSalonu();
  const berberler = (await berberleriGetir()).filter((b) => b.active);
  const m = metin.panel.saatler;
  if (berberler.length === 0) return <p className="text-muted-foreground">{m.berberYok}</p>;
  const { saatler, izinler } = await saatleriGetir(berberler.map((b) => b.id));

  return berberler.map((b) => {
    const bSaatler = saatler.filter((s) => s.barber_id === b.id);
    const bIzinler = izinler.filter((i) => i.barber_id === b.id);
    return (
      <section key={b.id} className="flex flex-col gap-4 rounded-xl border p-4">
        <h2 className="text-lg font-medium">{b.name}</h2>

        <div className="flex flex-col gap-2">
          <h3 className="font-medium">{m.haftalik}</h3>
          <p className="text-sm text-muted-foreground">{m.aciklama}</p>
          <ul className="divide-y rounded-lg border text-sm">
            {metin.panel.gunler.map((ad, i) => {
              const araliklar = bSaatler.filter((s) => s.weekday === i + 1);
              return (
                <li key={ad} className="flex flex-wrap items-center gap-2 px-3 py-2">
                  <span className="w-24 font-medium">{ad}</span>
                  {araliklar.length === 0 && <span className="text-muted-foreground">{m.kapali}</span>}
                  {araliklar.map((s) => (
                    <PanelForm key={s.id} action={saatSil} mesajGizle className="flex items-center gap-1">
                      <input type="hidden" name="id" value={s.id} />
                      <span className="rounded border px-2 py-0.5 tabular-nums">
                        {kisa(s.start_time)}–{kisa(s.end_time)}
                      </span>
                      <Button type="submit" variant="ghost" size="sm" aria-label={`${metin.panel.sil} ${ad} ${kisa(s.start_time)}`}>
                        ✕
                      </Button>
                    </PanelForm>
                  ))}
                </li>
              );
            })}
          </ul>
          <PanelForm action={saatEkle} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="berber" value={b.id} />
            <label className="flex flex-col gap-1 text-sm">
              {metin.panel.takvim.gun}
              <select name="gun" className={girdiSinifi}>
                {metin.panel.gunler.map((ad, i) => (
                  <option key={ad} value={i + 1}>
                    {ad}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              {m.baslangic}
              <input type="time" name="bas" required defaultValue="09:00" step={300} className={girdiSinifi} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              {m.bitis}
              <input type="time" name="son" required defaultValue="19:00" step={300} className={girdiSinifi} />
            </label>
            <Button type="submit">{metin.panel.ekle}</Button>
          </PanelForm>
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="font-medium">{m.izinler}</h3>
          <p className="text-sm text-muted-foreground">{m.izinAciklama}</p>
          {bIzinler.length === 0 ? (
            <p className="text-sm text-muted-foreground">{m.izinYok}</p>
          ) : (
            <ul className="flex flex-wrap gap-2 text-sm">
              {bIzinler.map((i) => {
                const a = araligiCoz(i.period);
                if (!a) return null;
                const ilk = gunAnahtari(new Date(a[0]), salon.timezone);
                const son = gunAnahtari(new Date(a[1] - 1), salon.timezone);
                return (
                  <li key={i.id}>
                    <PanelForm action={izinSil} mesajGizle className="flex items-center gap-1 rounded border pl-2">
                      <input type="hidden" name="id" value={i.id} />
                      <span>{ilk === son ? gunMetni(ilk) : `${gunMetni(ilk)} – ${gunMetni(son)}`}</span>
                      <Button type="submit" variant="ghost" size="sm" aria-label={metin.panel.sil}>
                        ✕
                      </Button>
                    </PanelForm>
                  </li>
                );
              })}
            </ul>
          )}
          <PanelForm action={izinEkle} sifirla className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="berber" value={b.id} />
            <label className="flex flex-col gap-1 text-sm">
              {m.izinBas}
              <input type="date" name="ilk" required className={girdiSinifi} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              {m.izinSon}
              <input type="date" name="son" className={girdiSinifi} />
            </label>
            <Button type="submit">{metin.panel.ekle}</Button>
          </PanelForm>
        </div>
      </section>
    );
  });
}

export default function SaatlerSayfasi() {
  return (
    <>
      <h1 className="text-xl font-semibold">{metin.panel.menu.saatler}</h1>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <Icerik />
      </Suspense>
    </>
  );
}
