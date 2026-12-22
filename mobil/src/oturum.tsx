import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";
import { bilgiVer } from "@/bilesen/ui";
import { ayarOku, ayarYaz, cihaziKapat, cihaziYereldeKapat } from "@/lib/bildirim";
import { canliEsitle, widgetGuncelle } from "@/lib/canli";
import { demoKaynagi } from "@/veri/demo";
import type { Kaynak } from "@/veri/kaynak";
import { supabaseKaynagi } from "@/veri/supabase";
import type { Ben, Rol, Salon } from "@/veri/tipler";

type Oturum = {
  kaynak: Kaynak;
  ben: Ben | null | undefined; // undefined = henüz bilinmiyor
  hata: unknown;
  yenile: () => Promise<unknown>;
  demoAc: (rol: Rol) => void;
  cikis: () => Promise<void>;
};
const Baglam = createContext<Oturum | null>(null);
let gercek: Kaynak | null = null;
const gercekKaynak = () => (gercek ??= supabaseKaynagi());

export function OturumSaglayici({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [demo, setDemo] = useState<Kaynak | null>(() => (process.env.EXPO_PUBLIC_DEMO === "1" ? demoKaynagi() : null));
  const kaynak = demo ?? gercekKaynak();
  const s = useQuery({ queryKey: ["ben", kaynak.demo], queryFn: () => kaynak.ben(), staleTime: 5 * 60_000 });
  const { refetch } = s;
  const kisi = s.data?.kullaniciId ?? "";

  const cikis = useCallback(async () => {
    // Önce cihaz kaydı silinir (oturum gerekir). Bağlantı yoksa çıkış engellenmez: adres yerelde
    // iptal edilir, sunucu da ölü adresi ilk denemede siler.
    const acikti = (await ayarOku(kisi)).acik;
    await cihaziKapat(kaynak).catch(async () => {
      await cihaziYereldeKapat().catch(() => {});
      if (acikti) bilgiVer("Bağlantı yok", "Çıkış yapıldı ama bildirim kaydı sunucudan silinemedi. Bildirim gelmeye devam ederse iPhone Ayarlar → Kuaför Paneli → Bildirimler'den kapat.");
    });
    await canliEsitle(null, () => {});
    widgetGuncelle(null);
    await ayarYaz(false, (await ayarOku(kisi)).ayar, kisi);
    await AsyncStorage.removeItem("kilit");
    await kaynak.cikis();
    setDemo(null);
    qc.clear();
  }, [kaynak, qc, kisi]);

  const deger = useMemo<Oturum>(
    () => ({ kaynak, ben: s.data, hata: s.error, yenile: refetch, demoAc: (rol) => { qc.clear(); setDemo(demoKaynagi(rol)); }, cikis }),
    [kaynak, s.data, s.error, refetch, cikis, qc],
  );
  return <Baglam value={deger}>{children}</Baglam>;
}
export function useOturum(): Oturum {
  const o = use(Baglam);
  if (!o) throw new Error("OturumSaglayici yok");
  return o;
}
// Panel ekranlarında: kapı (app/_layout) salonsuz geçirmez.
export function usePanel(): { kaynak: Kaynak; ben: Ben; salon: Salon; sahip: boolean } {
  const { kaynak, ben } = useOturum();
  if (!ben?.salon) throw new Error("Salon yok");
  return { kaynak, ben, salon: ben.salon, sahip: ben.rol === "sahip" };
}
