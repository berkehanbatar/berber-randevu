import { sahipSalonu, silinecekRandevular } from "@/lib/panel";
import { tamTarih, telefonGoster } from "@/lib/zaman";
import { SalonSilIstemci } from "./salon-sil-istemci";

// Salonu sil bölümü (migration 38). Yönetici destek erişiminde gösterilmez: silmeyi yalnız
// salonun sahibi kendi hesabıyla isteyebilir.
export async function SalonSil() {
  const { salon, yoneticiBitis } = await sahipSalonu();
  if (yoneticiBitis) return null;
  const liste = await silinecekRandevular();
  return (
    <SalonSilIstemci
      randevular={liste.map((r) => ({
        id: r.id,
        zaman: tamTarih(r.starts_at, salon.timezone),
        ad: r.customer_name,
        telefon: telefonGoster(r.customer_phone),
        berber: r.berber,
      }))}
    />
  );
}
