import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ayarOku, cihazAnahtari, cihaziKaydet, demoHatirlat, dokunmaDinle, type AyarKaydi } from "@/lib/bildirim";
import { canliDinle, canliEsitle, istenenCanli, widgetGuncelle, type CanliBildirici } from "@/lib/canli";
import { canliDurum } from "@/lib/hesap";
import { usePanel } from "@/oturum";
import { useBenimKuaforler, useRandevular } from "@/veri/kancalar";
import { useSimdi } from "./ui";

// "Şimdi göster" en çok bu kadar önceden açar (iOS etkinliği 8 saatte kapatır).
export const EN_ERKEN_DK = 480;

// Ayar değişince eşitleyici haberdar olur (ayar/bildirimler.tsx).
const dinleyen = new Set<(a: AyarKaydi) => void>();
export const ayarDuyur = (a: AyarKaydi) => dinleyen.forEach((d) => d(a));

// Görünmez bileşen: panel açıkken geri sayımı (Canlı Etkinlik), widget'ı ve cihaz kaydını güncel tutar.
export function Esitleyici() {
  const { kaynak, salon, ben } = usePanel();
  const router = useRouter();
  const r = useRandevular();
  const { liste } = useBenimKuaforler();
  const dakika = Math.floor(useSimdi(15_000) / 60_000);
  const [ayar, setAyar] = useState<AyarKaydi | null>(null);

  const bildir = useMemo<CanliBildirici>(
    () => (tur, jeton, durum) => {
      if (!kaynak.demo) void cihazAnahtari().then((a) => kaynak.canliBildir(a, tur, jeton?.toLowerCase() ?? null, durum)).catch(() => {});
    },
    [kaynak],
  );

  useEffect(() => {
    dinleyen.add(setAyar);
    void ayarOku(ben.kullaniciId).then(setAyar);
    return () => void dinleyen.delete(setAyar);
  }, [ben.kullaniciId]);
  useEffect(() => dokunmaDinle((id) => router.push(`/randevu/${id}`)), [router]);

  const acik = ayar?.acik === true;
  // Apple cihaz adresi zamanla değişebilir: her açılışta tazelenir. Sonra canlı anahtarlar dinlenir
  // (sunucu bilinmeyen cihazın anahtarını kaydetmez, sıra önemli).
  useEffect(() => {
    if (!acik || !ayar) return;
    let birak = () => {};
    let iptal = false;
    void cihaziKaydet(kaynak, salon.id, ayar.ayar)
      .catch(() => {})
      .then(() => {
        if (!iptal && ayar.ayar.canli) birak = canliDinle(bildir);
      });
    return () => {
      iptal = true;
      birak();
    };
  }, [acik, ayar, kaynak, salon.id, bildir]);

  const randevular = r.data;
  const kapsam = useMemo(() => liste.map((k) => k.id), [liste]);
  const adlar = useMemo(() => new Map(liste.map((k) => [k.id, k.name])), [liste]);
  useEffect(() => {
    if (!randevular || !ayar || !kapsam.length) return;
    const secili = ayar.ayar.kuafor && kapsam.includes(ayar.ayar.kuafor) ? [ayar.ayar.kuafor] : kapsam;
    const ad = (id: string) => adlar.get(id) ?? "";
    const canli = acik && ayar.ayar.canli;
    const durum = (once: number) => canliDurum(randevular, Date.now(), salon.timezone, once, ad, secili);
    const istek = istenenCanli();
    const gosterilen = istek ? durum(EN_ERKEN_DK) : null;
    void canliEsitle(!canli ? null : (durum(ayar.ayar.canliOnce) ?? (gosterilen?.id === istek ? gosterilen : null)), bildir);
    widgetGuncelle({ randevular, tz: salon.timezone, kuaforAdi: ad, kapsam: secili });
    if (kaynak.demo && acik) void demoHatirlat(randevular.filter((x) => secili.includes(x.barber_id)), ayar.ayar.hatirlat, salon.timezone).catch(() => {});
  }, [randevular, ayar, acik, kapsam, adlar, salon.timezone, bildir, dakika, kaynak.demo]);
  return null;
}
