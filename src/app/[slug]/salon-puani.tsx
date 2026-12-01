import { connection } from "next/server";
import { metin } from "@/lib/metinler";
import { gecenAyAnahtari, podyumGetir, salonKartlariGetir } from "@/lib/veri";
import { PuanOzeti } from "@/components/marka/yildiz";

// Tabela altında puan özeti (plan 5.4): yalnız en az 10 tekil puan varsa (salon_cards eşiği), ve
// salon geçen ayın il podyumundaysa "Kasım 2026 · 1." rozeti. İkisi de yoksa hiçbir şey çizilmez.
// Ay anahtarı tarihe bağlı: connection() sonrası hesaplanır (prerender'a girmez); Suspense içinde.
export async function SalonPuani({ salonId, sehir }: { salonId: string; sehir: string }) {
  await connection();
  const ay = gecenAyAnahtari(new Date());
  const [kartlar, podyum] = await Promise.all([
    salonKartlariGetir().catch(() => []),
    podyumGetir(sehir, ay).catch(() => []),
  ]);
  const kart = kartlar.find((k) => k.id === salonId);
  const sira = podyum.find((p) => p.id === salonId)?.sira;
  const puanVar = kart?.puanOrt != null && kart.puanSayisi != null;
  if (!puanVar && !sira) return null;
  return (
    <div className="mk-tabela-puan">
      {puanVar ? (
        <PuanOzeti
          puan={metin.anasayfa.salonlar.puan(kart.puanOrt!)}
          ek={metin.salon.puanSayisi(kart.puanSayisi!)}
          etiket={metin.salon.puanEtiket(kart.puanOrt!, kart.puanSayisi!)}
        />
      ) : null}
      {sira ? (
        <p className="mk-tabela-podyum">
          <span aria-hidden="true">{metin.salon.podyumRozet(ay, sira)}</span>
          <span className="sr-only">{metin.salon.podyumRozetEtiket(ay, sira, sehir)}</span>
        </p>
      ) : null}
    </div>
  );
}
