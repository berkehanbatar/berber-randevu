import { metin } from "@/lib/metinler";
import { salonFotolariGetir, salonGorselleriGetir } from "@/lib/panel";
import { salonFotoAdresi, SALON_FOTO_EN_COK } from "@/lib/foto";
import { SalonFotoYukle, SalonFotoSatiri } from "./salon-foto-istemci";

// Salon fotoğraf galerisi (migration 30): en çok 8 fotoğraf, sıra öne/geri alınır.
export async function SalonFotograflari() {
  const [fotolar, { kapak }] = await Promise.all([salonFotolariGetir(), salonGorselleriGetir()]);
  const m = metin.salonFoto;
  return (
    <section className="flex max-w-xl flex-col gap-3">
      <h2 className="flex items-baseline justify-between gap-3">
        {m.baslik}
        <span className="text-sm font-normal text-muted-foreground">{m.sayac(fotolar.length)}</span>
      </h2>
      <p className="text-sm text-muted-foreground">{m.aciklama}</p>
      {fotolar.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">{m.bos}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {fotolar.map((f, i) => (
            <li key={f.id}>
              <SalonFotoSatiri
                id={f.id}
                adres={salonFotoAdresi(f.path)}
                sira={i + 1}
                ilk={i === 0}
                kapakVar={kapak !== null}
                son={i === fotolar.length - 1}
              />
            </li>
          ))}
        </ul>
      )}
      {fotolar.length < SALON_FOTO_EN_COK && <SalonFotoYukle />}
    </section>
  );
}
