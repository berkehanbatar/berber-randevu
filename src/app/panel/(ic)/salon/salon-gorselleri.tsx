import { metin } from "@/lib/metinler";
import { salonGorselleriGetir } from "@/lib/panel";
import { salonFotoAdresi } from "@/lib/foto";
import { SalonGorselIstemci } from "./salon-gorsel-istemci";

// Kapak fotoğrafı ve logo (migration 37): kapak salon sayfasının üstünde ve ana sayfa kartının
// arka planında, logo kartın yuvarlak alanında görünür.
export async function SalonGorselleri() {
  const { kapak, logo } = await salonGorselleriGetir();
  return (
    <>
      {(
        [
          ["kapak", kapak, metin.salonKapak],
          ["logo", logo, metin.salonLogo],
        ] as const
      ).map(([cesit, yol, m]) => (
        <section key={cesit} className="flex max-w-xl flex-col gap-3">
          <h2>{m.baslik}</h2>
          <p className="text-sm text-muted-foreground">{m.aciklama}</p>
          <SalonGorselIstemci cesit={cesit} adres={yol ? salonFotoAdresi(yol) : null} />
        </section>
      ))}
    </>
  );
}
