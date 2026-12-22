import { useRouter } from "expo-router";
import { useState } from "react";
import { HizmetSecimi, KuaforSecimi } from "@/bilesen/randevu";
import { Bolum, Dugme, Ekran, Sorgu, Yazi } from "@/bilesen/ui";
import { seritGoster } from "@/lib/serit";
import { usePanel } from "@/oturum";
import { berberToplami, fiyatEtiketi, metin } from "@/site";
import { useBenimKuaforler, useEylem, useHizmetler } from "@/veri/kancalar";

export default function Kapidan() {
  const { kaynak } = usePanel();
  const router = useRouter();
  const { liste } = useBenimKuaforler();
  const h = useHizmetler();
  const [hizmetler, setHizmetler] = useState<string[]>([]);
  const [sec, setSec] = useState<string | null>(null);
  const kuafor = sec ?? (liste.length === 1 ? liste[0].id : null);
  const toplam = h.data && kuafor && hizmetler.length ? berberToplami(h.data.fiyatlar, kuafor, hizmetler) : null;
  const ekle = useEylem(() => kaynak.kapidanGeldi(hizmetler, kuafor!), { tazele: ["randevular"], bitince: () => { router.back(); seritGoster("Kapıdan gelen müşteri kaydedildi"); } });
  return (
    <Ekran>
      <Sorgu s={h}>
        <Bolum ad="Hizmet" />
        {h.data ? <HizmetSecimi veri={h.data} kuaforIdleri={liste.map((k) => k.id)} secili={hizmetler} degis={setHizmetler} /> : null}
        {liste.length > 1 ? (<><Bolum ad="Kuaför" /><KuaforSecimi veri={h.data} hizmetler={hizmetler} secili={kuafor} sec={setSec} /></>) : null}
        <Dugme ad={toplam !== null ? `Kaydet · ${fiyatEtiketi(toplam)}` : !hizmetler.length ? "Önce hizmet seç" : "Kuaför seç"} pasif={toplam === null} bas={() => ekle.mutate(undefined)} bekliyor={ekle.isPending} />
        <Yazi boy="kucuk" renk="soluk">{metin.panel.takvim.kapidanAciklama}</Yazi>
      </Sorgu>
    </Ekran>
  );
}
