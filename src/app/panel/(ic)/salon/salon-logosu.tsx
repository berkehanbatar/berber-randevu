import { metin } from "@/lib/metinler";
import { salonLogosuGetir } from "@/lib/panel";
import { salonFotoAdresi } from "@/lib/foto";
import { SalonLogoIstemci } from "./salon-logo-istemci";

// Salon logosu (migration 37): ana sayfa kartının yuvarlak alanında görünür.
export async function SalonLogosu() {
  const yol = await salonLogosuGetir();
  const m = metin.salonLogo;
  return (
    <section className="flex max-w-xl flex-col gap-3">
      <h2>{m.baslik}</h2>
      <p className="text-sm text-muted-foreground">{m.aciklama}</p>
      <SalonLogoIstemci adres={yol ? salonFotoAdresi(yol) : null} />
    </section>
  );
}
