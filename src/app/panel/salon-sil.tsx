import { oturumIstemcisi } from "@/lib/supabase/oturum";
import { silinecekRandevular } from "@/lib/panel";
import { tamTarih, telefonGoster } from "@/lib/zaman";
import { SalonSilIstemci } from "./salon-sil-istemci";

// Salonu sil bölümü (migration 38/39): salon sayfası ve üyeliği dolan salonun sayfası.
// Yönetici destek erişiminde çağıran gizler; silmeyi yalnız sahip kendi hesabıyla isteyebilir.
export async function SalonSil({ tz = "Europe/Istanbul" }: { tz?: string }) {
  const liste = await silinecekRandevular(await oturumIstemcisi());
  return (
    <SalonSilIstemci
      randevular={liste.map((r) => ({
        id: r.id,
        zaman: tamTarih(r.starts_at, tz),
        ad: r.customer_name,
        telefon: telefonGoster(r.customer_phone),
        berber: r.barber_name ?? "",
      }))}
    />
  );
}
